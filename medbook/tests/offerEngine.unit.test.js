// Unit test T06 `src/services/offerEngine.js` — mock DB/repositories/env, không cần PostgreSQL.
const test = require("node:test");
const assert = require("node:assert/strict");

const envPath = require.resolve("../src/config/env");
const poolPath = require.resolve("../src/db/pool");
const slotRepoPath = require.resolve("../src/repositories/slotRepository");
const wlRepoPath = require.resolve("../src/repositories/waitingListRepository");
const offerRepoPath = require.resolve("../src/repositories/offerRepository");
const notifRepoPath = require.resolve("../src/repositories/notificationRepository");
const userRepoPath = require.resolve("../src/repositories/userRepository");
const enginePath = require.resolve("../src/services/offerEngine");

const state = {
  getClientCalls: 0,
  txQueries: [],
  released: 0,
  lockedSlot: { id: 10, status: "available" },
  pendingOffer: null,
  slotContext: {
    id: 10,
    date: "2026-12-10",
    startTime: "09:00",
    endTime: "09:30",
    doctorName: "BS. An",
    specialization: "Tim mạch",
    hasEnoughLeadTime: true,
  },
  candidate: { id: 5, patientId: 100, preferredType: "in_person" },
  hasTried: false,
  staffIds: [2, 3],
  updatedEntry: { id: 5, status: "offered" },
  createdOffer: { id: 77, slotId: 10, waitingEntryId: 5, expiresAt: "2026-12-10T02:15:00.000Z" },
  offerCreateError: null,
  patientUser: { id: 50, patientId: 100 },
  findBestCalls: [],
  notifCreateCalls: [],
  notifManyCalls: [],
  offerCreateCalls: [],
};

function stubModule(resolvedPath, exportsObj) {
  require.cache[resolvedPath] = {
    id: resolvedPath,
    filename: resolvedPath,
    loaded: true,
    exports: exportsObj,
  };
}

stubModule(envPath, {
  OFFER_TTL_MINUTES: 15,
  OFFER_MIN_LEAD_MINUTES: 30,
  OFFER_SWEEP_INTERVAL_MS: 15000,
  APP_TIMEZONE: "Asia/Ho_Chi_Minh",
});

stubModule(poolPath, {
  getClient: async () => {
    state.getClientCalls += 1;
    return {
      query: async (sql) => {
        state.txQueries.push(sql);
        return { rows: [] };
      },
      release: () => {
        state.released += 1;
      },
    };
  },
});

stubModule(slotRepoPath, {
  findForUpdate: async () => state.lockedSlot,
});

stubModule(wlRepoPath, {
  findBestCandidateForSlot: async (slotId, leadMinutes, opts) => {
    state.findBestCalls.push({ slotId, leadMinutes, opts });
    return state.candidate;
  },
  updateStatusConditional: async () => state.updatedEntry,
});

stubModule(offerRepoPath, {
  findPendingBySlotForUpdate: async () => state.pendingOffer,
  findSlotDispatchContext: async () => state.slotContext,
  hasTriedOffersForSlot: async () => state.hasTried,
  create: async (_client, payload) => {
    state.offerCreateCalls.push(payload);
    if (state.offerCreateError) throw state.offerCreateError;
    return state.createdOffer;
  },
});

stubModule(notifRepoPath, {
  create: async (_client, payload) => {
    state.notifCreateCalls.push(payload);
    return { id: 1, ...payload };
  },
  createManyForUsers: async (_client, userIds, payload) => {
    state.notifManyCalls.push({ userIds, payload });
    return [];
  },
});

stubModule(userRepoPath, {
  listStaffIds: async () => state.staffIds,
  findByPatientId: async () => state.patientUser,
});

delete require.cache[enginePath];
const offerEngine = require(enginePath);

test.beforeEach(() => {
  state.getClientCalls = 0;
  state.txQueries.length = 0;
  state.released = 0;
  state.lockedSlot = { id: 10, status: "available" };
  state.pendingOffer = null;
  state.slotContext = {
    id: 10,
    date: "2026-12-10",
    startTime: "09:00",
    endTime: "09:30",
    doctorName: "BS. An",
    specialization: "Tim mạch",
    hasEnoughLeadTime: true,
  };
  state.candidate = { id: 5, patientId: 100, preferredType: "in_person" };
  state.hasTried = false;
  state.staffIds = [2, 3];
  state.updatedEntry = { id: 5, status: "offered" };
  state.createdOffer = {
    id: 77,
    slotId: 10,
    waitingEntryId: 5,
    expiresAt: "2026-12-10T02:15:00.000Z",
  };
  state.offerCreateError = null;
  state.patientUser = { id: 50, patientId: 100 };
  state.findBestCalls.length = 0;
  state.notifCreateCalls.length = 0;
  state.notifManyCalls.length = 0;
  state.offerCreateCalls.length = 0;
});

test("UT-O1 T06: bỏ qua khi slotId không hợp lệ mà không mở DB connection", async () => {
  const res = await offerEngine.onSlotBecameAvailable("abc");
  assert.deepEqual(res, { status: "skipped", reason: "invalid_slot_id" });
  assert.equal(state.getClientCalls, 0);
});

test("UT-O2 T06: bỏ qua và rollback khi slot không tồn tại hoặc không ở trạng thái available", async () => {
  state.lockedSlot = null;
  const r1 = await offerEngine.onSlotBecameAvailable(10);
  assert.deepEqual(r1, { status: "skipped", reason: "slot_not_found" });

  state.lockedSlot = { id: 10, status: "booked" };
  const r2 = await offerEngine.onSlotBecameAvailable(10);
  assert.deepEqual(r2, { status: "skipped", reason: "slot_not_available" });
  assert.equal(state.released, 2);
});

test("UT-O3 T06/WL-BR-11: bỏ qua khi slot đã có offer pending", async () => {
  state.pendingOffer = { id: 88, status: "pending" };
  const res = await offerEngine.onSlotBecameAvailable(10);
  assert.deepEqual(res, { status: "skipped", reason: "pending_offer_exists" });
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.findBestCalls.length, 0);
});

test("UT-O4 T06/WL-BR-03/AC-03.4: bỏ qua khi slot sát giờ (< OFFER_MIN_LEAD_MINUTES) và không gửi waitlist_empty", async () => {
  state.slotContext.hasEnoughLeadTime = false;
  const res = await offerEngine.onSlotBecameAvailable(10);
  assert.deepEqual(res, { status: "skipped", reason: "insufficient_lead_time" });
  assert.equal(state.findBestCalls.length, 0);
  assert.equal(state.notifManyCalls.length, 0);
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
});

test("UT-O5 T06/WL-BR-09/AC-03.3: không có ứng viên và chưa từng thử offer -> gửi waitlist_empty cho staff", async () => {
  state.candidate = null;
  state.hasTried = false;
  const res = await offerEngine.onSlotBecameAvailable(10);

  assert.deepEqual(res, { status: "no_candidate", eventType: "waitlist_empty" });
  assert.equal(state.notifManyCalls.length, 1);
  assert.deepEqual(state.notifManyCalls[0].userIds, [2, 3]);
  assert.equal(state.notifManyCalls[0].payload.eventType, "waitlist_empty");
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
});

test("UT-O6 T06/WL-BR-09: không có ứng viên và đã có offer từng thử -> gửi waitlist_no_candidate cho staff", async () => {
  state.candidate = null;
  state.hasTried = true;
  const res = await offerEngine.onSlotBecameAvailable(10);

  assert.deepEqual(res, { status: "no_candidate", eventType: "waitlist_no_candidate" });
  assert.equal(state.notifManyCalls[0].payload.eventType, "waitlist_no_candidate");
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
});

test("UT-O7 T06: retry chọn ứng viên kế tiếp nếu ứng viên đầu bị tranh chấp; quá giới hạn mới rollback", async () => {
  state.updatedEntry = null;
  const res = await offerEngine.onSlotBecameAvailable(10);

  assert.deepEqual(res, { status: "skipped", reason: "candidate_unavailable" });
  assert.equal(state.findBestCalls.length, 5);
  assert.equal(state.offerCreateCalls.length, 0);
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
});

test("UT-O7b T06: ứng viên đầu vừa mất trạng thái waiting -> tự động chuyển sang ứng viên thứ 2 thành công", async () => {
  let attempt = 0;
  const originalUpdate = require(wlRepoPath).updateStatusConditional;
  const originalFind = require(wlRepoPath).findBestCandidateForSlot;
  require(wlRepoPath).findBestCandidateForSlot = async (slotId, leadMinutes, opts) => {
    attempt += 1;
    state.findBestCalls.push({ slotId, leadMinutes, opts });
    return attempt === 1
      ? { id: 5, patientId: 100, preferredType: "in_person" }
      : { id: 6, patientId: 101, preferredType: "online" };
  };
  require(wlRepoPath).updateStatusConditional = async (_client, id) =>
    id === 5 ? null : { id: 6, status: "offered" };

  try {
    const res = await offerEngine.onSlotBecameAvailable(10);
    assert.equal(res.status, "offered");
    assert.equal(state.findBestCalls.length, 2);
    assert.equal(state.offerCreateCalls[0].waitingEntryId, 6);
    assert.equal(state.offerCreateCalls[0].patientId, 101);
    assert.deepEqual(state.txQueries, ["begin", "commit"]);
  } finally {
    require(wlRepoPath).findBestCandidateForSlot = originalFind;
    require(wlRepoPath).updateStatusConditional = originalUpdate;
  }
});

test("UT-O8 T06/WL-BR-05/AC-03.1/AC-03.5: phát hành offer pending, chuyển entry -> offered và gửi offer_created theo Asia/Ho_Chi_Minh", async () => {
  const res = await offerEngine.onSlotBecameAvailable(10);

  assert.equal(res.status, "offered");
  assert.equal(res.offer.id, 77);
  assert.deepEqual(state.offerCreateCalls[0], {
    slotId: 10,
    waitingEntryId: 5,
    patientId: 100,
    ttlMinutes: 15,
  });
  assert.equal(state.notifCreateCalls.length, 1);
  assert.equal(state.notifCreateCalls[0].userId, 50);
  assert.equal(state.notifCreateCalls[0].eventType, "offer_created");
  assert.match(state.notifCreateCalls[0].message, /09:15/);
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
  assert.equal(state.released, 1);
});

test("UT-O9 T06/WL-BR-11: bắt lỗi 23505 (one_pending_offer_per_slot) -> rollback an toàn và trả skipped", async () => {
  state.offerCreateError = Object.assign(new Error("unique violation"), {
    code: "23505",
    constraint: "one_pending_offer_per_slot",
  });
  const res = await offerEngine.onSlotBecameAvailable(10);

  assert.deepEqual(res, { status: "skipped", reason: "concurrent_pending_offer" });
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.released, 1);
});

test("UT-O10 T06: lỗi DB bất ngờ -> rollback, giải phóng client và ném lại lỗi", async () => {
  state.offerCreateError = new Error("connection lost");
  await assert.rejects(() => offerEngine.onSlotBecameAvailable(10), /connection lost/);
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.released, 1);
});
