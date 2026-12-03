// Unit test T07 + T08: slotRepository, appointmentService.bookAppointment, slotService.updateSlot*, offerEngine.onSlotBlocked.
const test = require("node:test");
const assert = require("node:assert/strict");

const envPath = require.resolve("../src/config/env");
const poolPath = require.resolve("../src/db/pool");
const slotRepoPath = require.resolve("../src/repositories/slotRepository");
const apptRepoPath = require.resolve("../src/repositories/appointmentRepository");
const wlRepoPath = require.resolve("../src/repositories/waitingListRepository");
const offerRepoPath = require.resolve("../src/repositories/offerRepository");
const notifRepoPath = require.resolve("../src/repositories/notificationRepository");
const userRepoPath = require.resolve("../src/repositories/userRepository");

function stubModule(resolvedPath, exportsObj) {
  require.cache[resolvedPath] = {
    id: resolvedPath,
    filename: resolvedPath,
    loaded: true,
    exports: exportsObj,
  };
}

// --- T07: slotRepository.listAvailable / listAvailableByDoctor ---
const repoState = {
  queryCalls: [],
  rows: [],
};

stubModule(poolPath, {
  query: async (sql, params = []) => {
    repoState.queryCalls.push({ sql, params });
    return repoState.rows;
  },
  getClient: async () => {
    throw new Error("getClient not expected in repository test");
  },
});

const slotRepositoryReal = require("../src/repositories/slotRepository");

test("UT-S1 T07/WL-BR-06/AC-03.1: listAvailable và listAvailableByDoctor lọc bỏ slot có offer pending còn hạn", async () => {
  repoState.queryCalls = [];
  repoState.rows = [{ id: 1, status: "available" }];

  const all = await slotRepositoryReal.listAvailable();
  assert.equal(all.length, 1);
  assert.match(repoState.queryCalls[0].sql, /not exists\s*\(/i);
  assert.match(repoState.queryCalls[0].sql, /appointment_offers/i);
  assert.match(repoState.queryCalls[0].sql, /status\s*=\s*'pending'/i);
  assert.match(repoState.queryCalls[0].sql, /expires_at\s*>\s*now\(\)/i);

  await slotRepositoryReal.listAvailableByDoctor(7, "2026-12-20");
  const byDocCall = repoState.queryCalls[1];
  assert.deepEqual(byDocCall.params, [7, "2026-12-20"]);
  assert.match(byDocCall.sql, /appointment_offers/i);
  assert.match(byDocCall.sql, /expires_at\s*>\s*now\(\)/i);
});

// --- T07 + T08: Services (appointmentService, slotService, offerEngine.onSlotBlocked) ---
const svcState = {
  txQueries: [],
  released: 0,
  lockedSlot: { id: 10, status: "available" },
  detailedSlot: { id: 10, status: "available", doctorName: "BS. An" },
  hasPendingOffer: false,
  activeApptCount: 0,
  createdAppt: { id: 55, slotId: 10, status: "booked", type: "in_person" },
  detailedAppt: { id: 55, slotId: 10, status: "booked", type: "in_person" },
  pendingOffer: { id: 77, slotId: 10, waitingEntryId: 5, patientId: 100, status: "pending" },
  revokedOffer: { id: 77, slotId: 10, waitingEntryId: 5, patientId: 100, status: "revoked" },
  slotContext: {
    id: 10,
    date: "2026-12-10",
    startTime: "09:00",
    endTime: "09:30",
    doctorName: "BS. An",
    specialization: "Tim mạch",
  },
  patientUser: { id: 50, patientId: 100 },
  updateStatusCalls: [],
  updateSlotCalls: [],
  apptCreateCalls: [],
  wlUpdateCalls: [],
  notifCreateCalls: [],
  markRevokedCalls: [],
  hasPendingCalls: 0,
  dbErrorOnRevoke: null,
};

function resetSvcState() {
  svcState.txQueries = [];
  svcState.released = 0;
  svcState.lockedSlot = { id: 10, status: "available" };
  svcState.detailedSlot = { id: 10, status: "available", doctorName: "BS. An" };
  svcState.hasPendingOffer = false;
  svcState.activeApptCount = 0;
  svcState.createdAppt = { id: 55, slotId: 10, status: "booked", type: "in_person" };
  svcState.detailedAppt = { id: 55, slotId: 10, status: "booked", type: "in_person" };
  svcState.pendingOffer = { id: 77, slotId: 10, waitingEntryId: 5, patientId: 100, status: "pending" };
  svcState.revokedOffer = { id: 77, slotId: 10, waitingEntryId: 5, patientId: 100, status: "revoked" };
  svcState.patientUser = { id: 50, patientId: 100 };
  svcState.updateStatusCalls = [];
  svcState.updateSlotCalls = [];
  svcState.apptCreateCalls = [];
  svcState.wlUpdateCalls = [];
  svcState.notifCreateCalls = [];
  svcState.markRevokedCalls = [];
  svcState.hasPendingCalls = 0;
  svcState.dbErrorOnRevoke = null;
}

stubModule(envPath, {
  OFFER_TTL_MINUTES: 15,
  OFFER_MIN_LEAD_MINUTES: 30,
  OFFER_SWEEP_INTERVAL_MS: 15000,
  APP_TIMEZONE: "Asia/Ho_Chi_Minh",
});

stubModule(poolPath, {
  query: async () => [],
  getClient: async () => ({
    query: async (sql) => {
      svcState.txQueries.push(sql);
      return { rows: [] };
    },
    release: () => {
      svcState.released += 1;
    },
  }),
});

stubModule(slotRepoPath, {
  findForUpdate: async () => svcState.lockedSlot,
  updateStatus: async (_client, slotId, status) => {
    svcState.updateStatusCalls.push({ slotId, status });
  },
  updateSlotWithClient: async (_client, payload) => {
    svcState.updateSlotCalls.push(payload);
    return { id: payload.id };
  },
  findDetailedById: async () => svcState.detailedSlot,
});

stubModule(apptRepoPath, {
  create: async (_client, payload) => {
    svcState.apptCreateCalls.push(payload);
    return svcState.createdAppt;
  },
  findDetailedById: async () => svcState.detailedAppt,
  countActiveBySlot: async () => svcState.activeApptCount,
});

stubModule(offerRepoPath, {
  hasPendingBySlot: async () => {
    svcState.hasPendingCalls += 1;
    return svcState.hasPendingOffer;
  },
  findPendingBySlotForUpdate: async () => svcState.pendingOffer,
  markRevoked: async (_client, offerId) => {
    svcState.markRevokedCalls.push(offerId);
    if (svcState.dbErrorOnRevoke) throw svcState.dbErrorOnRevoke;
    return svcState.revokedOffer;
  },
  findSlotDispatchContext: async () => svcState.slotContext,
});

stubModule(wlRepoPath, {
  updateStatusConditional: async (_client, id, expected, next) => {
    svcState.wlUpdateCalls.push({ id, expected, next });
    return { id, status: next };
  },
});

stubModule(userRepoPath, {
  findByPatientId: async () => svcState.patientUser,
  listStaffIds: async () => [2],
});

stubModule(notifRepoPath, {
  create: async (_client, payload) => {
    svcState.notifCreateCalls.push(payload);
    return { id: 1, ...payload };
  },
  createManyForUsers: async () => [],
});

const appointmentService = require("../src/services/appointmentService");
const slotService = require("../src/services/slotService");
const offerEngine = require("../src/services/offerEngine");

test("UT-A1 T07/WL-BR-06/AC-02.5: bookAppointment từ chối 409 và rollback khi slot đang có offer pending", async () => {
  resetSvcState();
  svcState.hasPendingOffer = true;

  await assert.rejects(
    () => appointmentService.bookAppointment({ slotId: 10, patientId: 200, type: "online" }),
    (err) => err.statusCode === 409 && /tạm giữ/i.test(err.message),
  );

  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
  assert.equal(svcState.released, 1);
  assert.equal(svcState.updateStatusCalls.length, 0);
  assert.equal(svcState.apptCreateCalls.length, 0);
});

test("UT-A2 T07/WL-BR-14: bookAppointment thành công khi slot available và không có offer pending", async () => {
  resetSvcState();
  svcState.hasPendingOffer = false;

  const res = await appointmentService.bookAppointment({ slotId: "10", patientId: 200, type: "online" });
  assert.equal(res.id, 55);
  assert.deepEqual(svcState.txQueries, ["begin", "commit"]);
  assert.equal(svcState.released, 1);
  assert.deepEqual(svcState.updateStatusCalls, [{ slotId: 10, status: "booked" }]);
  assert.deepEqual(svcState.apptCreateCalls, [{ patientId: 200, slotId: 10, type: "online" }]);
});

test("UT-A3 T07/WL-BR-14/AC-02.5: bookAppointment trả 404/409 khi slot không tồn tại hoặc đã booked mà không kiểm tra offer", async () => {
  resetSvcState();
  svcState.lockedSlot = null;
  await assert.rejects(
    () => appointmentService.bookAppointment({ slotId: 10, patientId: 200 }),
    (err) => err.statusCode === 404,
  );
  assert.equal(svcState.hasPendingCalls, 0);
  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);

  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "booked" };
  await assert.rejects(
    () => appointmentService.bookAppointment({ slotId: 10, patientId: 200 }),
    (err) => err.statusCode === 409,
  );
  assert.equal(svcState.hasPendingCalls, 0);
  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
});

test("UT-SL1 T08/WL-BR-11/WL-BR-14: updateSlotWithTransition khóa FOR UPDATE và chặn 409 nếu mở lại slot đang có lịch hẹn", async () => {
  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "booked" };
  svcState.activeApptCount = 1;

  await assert.rejects(
    () => slotService.updateSlotWithTransition({ id: 10, status: "available" }),
    (err) => err.statusCode === 409,
  );

  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
  assert.equal(svcState.released, 1);
  assert.equal(svcState.updateSlotCalls.length, 0);
});

test("UT-SL2 T08: updateSlotWithTransition trả 400 nếu status sai và 404 nếu slot không tồn tại", async () => {
  resetSvcState();
  await assert.rejects(
    () => slotService.updateSlotWithTransition({ id: 10, status: "invalid" }),
    (err) => err.statusCode === 400,
  );
  assert.equal(svcState.txQueries.length, 0);

  resetSvcState();
  svcState.lockedSlot = null;
  await assert.rejects(
    () => slotService.updateSlotWithTransition({ id: 10, status: "booked" }),
    (err) => err.statusCode === 404,
  );
  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
  assert.equal(svcState.released, 1);
});

test("UT-SL3 T08/WL-BR-14: updateSlotWithTransition trả { slot, previousStatus } và updateSlot giữ nguyên contract trả slot", async () => {
  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "booked" };
  svcState.detailedSlot = { id: 10, status: "available" };

  const transitionRes = await slotService.updateSlotWithTransition({ id: 10, status: "available" });
  assert.deepEqual(transitionRes, {
    slot: { id: 10, status: "available" },
    previousStatus: "booked",
  });
  assert.deepEqual(svcState.txQueries, ["begin", "commit"]);

  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "available" };
  svcState.detailedSlot = { id: 10, status: "booked" };
  const legacyRes = await slotService.updateSlot({ id: 10, status: "booked" });
  assert.deepEqual(legacyRes, { id: 10, status: "booked" });
});

test("UT-OB1 T08: onSlotBlocked bỏ qua khi slotId không hợp lệ", async () => {
  resetSvcState();
  const res = await offerEngine.onSlotBlocked("abc");
  assert.deepEqual(res, { status: "skipped", reason: "invalid_slot_id" });
  assert.equal(svcState.txQueries.length, 0);
});

test("UT-OB2 T08: onSlotBlocked rollback và bỏ qua khi không có offer pending", async () => {
  resetSvcState();
  svcState.pendingOffer = null;

  const res = await offerEngine.onSlotBlocked(10);
  assert.deepEqual(res, { status: "skipped", reason: "no_pending_offer" });
  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
  assert.equal(svcState.released, 1);
});

test("UT-OB3 T08: onSlotBlocked rollback và bỏ qua khi slot vẫn available", async () => {
  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "available" };

  const res = await offerEngine.onSlotBlocked(10);
  assert.deepEqual(res, { status: "skipped", reason: "slot_still_available" });
  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
  assert.equal(svcState.released, 1);
});

test("UT-OB4 T08/AC-03.5/WL-BR-07/WL-BR-13: onSlotBlocked thu hồi offer pending -> revoked, trả entry -> waiting và gửi offer_revoked", async () => {
  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "booked" };

  const res = await offerEngine.onSlotBlocked(10);
  assert.deepEqual(res, { status: "revoked", offerId: 77 });
  assert.deepEqual(svcState.txQueries, ["begin", "commit"]);
  assert.equal(svcState.released, 1);
  assert.deepEqual(svcState.markRevokedCalls, [77]);
  assert.deepEqual(svcState.wlUpdateCalls, [{ id: 5, expected: "offered", next: "waiting" }]);
  assert.equal(svcState.notifCreateCalls.length, 1);
  assert.equal(svcState.notifCreateCalls[0].eventType, "offer_revoked");
  assert.equal(svcState.notifCreateCalls[0].userId, 50);
  assert.match(svcState.notifCreateCalls[0].message, /BS\. An/);
});

test("UT-OB5 T08: onSlotBlocked rollback, giải phóng client và ném lại lỗi khi DB lỗi", async () => {
  resetSvcState();
  svcState.lockedSlot = { id: 10, status: "booked" };
  svcState.dbErrorOnRevoke = new Error("db_fail");

  await assert.rejects(() => offerEngine.onSlotBlocked(10), /db_fail/);
  assert.deepEqual(svcState.txQueries, ["begin", "rollback"]);
  assert.equal(svcState.released, 1);
});
