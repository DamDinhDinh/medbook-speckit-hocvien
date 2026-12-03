// Unit test T11 `src/services/offerEngine.js` (sweepExpiredOffers, startSweeper, stopSweeper).
const test = require("node:test");
const assert = require("node:assert/strict");

const envPath = require.resolve("../src/config/env");
const poolPath = require.resolve("../src/db/pool");
const slotRepoPath = require.resolve("../src/repositories/slotRepository");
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

const state = {
  expiredIds: [],
  lockedOffersById: {},
  markExpiredErrorIds: new Set(),
  dispatchSlotErrorIds: new Set(),
  txLog: [],
  released: 0,
  wlUpdates: [],
  notifCreates: [],
  dispatchCalls: [],
};

function resetState() {
  state.expiredIds = [];
  state.lockedOffersById = {};
  state.markExpiredErrorIds = new Set();
  state.dispatchSlotErrorIds = new Set();
  state.txLog = [];
  state.released = 0;
  state.wlUpdates = [];
  state.notifCreates = [];
  state.dispatchCalls = [];
}

stubModule(envPath, {
  OFFER_TTL_MINUTES: 15,
  OFFER_MIN_LEAD_MINUTES: 30,
  OFFER_SWEEP_INTERVAL_MS: 15000,
  APP_TIMEZONE: "Asia/Ho_Chi_Minh",
});

stubModule(poolPath, {
  getClient: async () => {
    const tx = { queries: [] };
    state.txLog.push(tx);
    return {
      query: async (sql) => {
        tx.queries.push(sql);
        return { rows: [] };
      },
      release: () => {
        state.released += 1;
      },
    };
  },
});

stubModule(slotRepoPath, {
  // Được gọi trong onSlotBecameAvailable sau khi sweeper commit từng offer
  findForUpdate: async (_client, slotId) => {
    state.dispatchCalls.push(slotId);
    if (state.dispatchSlotErrorIds.has(slotId)) {
      throw new Error(`dispatch_err_${slotId}`);
    }
    return null; // dừng sớm ở slot_not_found để cô lập kiểm thử luồng sweeper
  },
});

stubModule(wlRepoPath, {
  updateStatusConditional: async (_client, id, expected, next) => {
    state.wlUpdates.push({ id, expected, next });
    return { id, status: next };
  },
});

stubModule(offerRepoPath, {
  findPendingBySlotForUpdate: async () => null,
  listExpiredPendingIds: async () => state.expiredIds,
  findExpiredPendingByIdForUpdateSkipLocked: async (_client, offerId) =>
    state.lockedOffersById[offerId] || null,
  markExpired: async (_client, offerId) => {
    if (state.markExpiredErrorIds.has(offerId)) {
      throw new Error(`expire_err_${offerId}`);
    }
    const o = state.lockedOffersById[offerId];
    return o ? { ...o, status: "expired" } : null;
  },
  findSlotDispatchContext: async (_client, slotId) => ({
    id: slotId,
    date: "2026-12-10",
    startTime: "09:00",
    endTime: "09:30",
    doctorName: "BS. An",
    specialization: "Tim mạch",
  }),
});

stubModule(userRepoPath, {
  findByPatientId: async (patientId) => ({ id: patientId + 1000, patientId }),
  listStaffIds: async () => [],
});

stubModule(notifRepoPath, {
  create: async (_client, payload) => {
    state.notifCreates.push(payload);
    return { id: 1, ...payload };
  },
  createManyForUsers: async () => [],
});

const offerEngine = require("../src/services/offerEngine");

test("UT-SW1 T11/WL-BR-08: sweepExpiredOffers trả 0 khi không có offer quá hạn", async () => {
  resetState();
  const res = await offerEngine.sweepExpiredOffers();
  assert.deepEqual(res, { expiredCount: 0, slotIds: [] });
  assert.equal(state.txLog.length, 0);
  assert.equal(state.dispatchCalls.length, 0);
});

test("UT-SW2 T11/AC-02.3/WL-BR-08/WL-BR-13: sweepExpiredOffers dọn từng offer trong transaction riêng, gửi offer_expired và gọi lại engine sau commit", async () => {
  resetState();
  state.expiredIds = [11, 12];
  state.lockedOffersById = {
    11: { id: 11, slotId: 101, waitingEntryId: 201, patientId: 301 },
    12: { id: 12, slotId: 102, waitingEntryId: 202, patientId: 302 },
  };

  const res = await offerEngine.sweepExpiredOffers();
  assert.deepEqual(res, { expiredCount: 2, slotIds: [101, 102] });

  // 2 transaction cho 2 offer (commit) + 2 lần onSlotBecameAvailable gọi findForUpdate
  assert.deepEqual(state.txLog[0].queries, ["begin", "commit"]);
  assert.deepEqual(state.txLog[1].queries, ["begin", "commit"]);
  assert.deepEqual(state.wlUpdates, [
    { id: 201, expected: "offered", next: "waiting" },
    { id: 202, expected: "offered", next: "waiting" },
  ]);
  assert.equal(state.notifCreates.length, 2);
  assert.equal(state.notifCreates[0].eventType, "offer_expired");
  assert.equal(state.notifCreates[1].eventType, "offer_expired");
  assert.deepEqual(state.dispatchCalls, [101, 102]);
});

test("UT-SW3 T11/WL-BR-11: sweepExpiredOffers bỏ qua offer đang bị khóa bởi phiên khác (SKIP LOCKED)", async () => {
  resetState();
  state.expiredIds = [11, 12];
  state.lockedOffersById = {
    11: null,
    12: { id: 12, slotId: 102, waitingEntryId: 202, patientId: 302 },
  };

  const res = await offerEngine.sweepExpiredOffers();
  assert.deepEqual(res, { expiredCount: 1, slotIds: [102] });
  assert.deepEqual(state.txLog[0].queries, ["begin", "rollback"]);
  assert.deepEqual(state.txLog[1].queries, ["begin", "commit"]);
  assert.deepEqual(state.dispatchCalls, [102]);
});

test("UT-SW4 T11/WL-BR-08: lỗi ở 1 offer hoặc lỗi dispatch sau commit không làm gián đoạn các offer/slot khác", async () => {
  resetState();
  state.expiredIds = [11, 12];
  state.lockedOffersById = {
    11: { id: 11, slotId: 101, waitingEntryId: 201, patientId: 301 },
    12: { id: 12, slotId: 102, waitingEntryId: 202, patientId: 302 },
  };
  state.markExpiredErrorIds.add(11);
  state.dispatchSlotErrorIds.add(102);

  const origError = console.error;
  console.error = () => {};
  try {
    const res = await offerEngine.sweepExpiredOffers();
    assert.deepEqual(res, { expiredCount: 1, slotIds: [102] });
    assert.deepEqual(state.txLog[0].queries, ["begin", "rollback"]);
    assert.deepEqual(state.txLog[1].queries, ["begin", "commit"]);
    assert.deepEqual(state.dispatchCalls, [102]);
  } finally {
    console.error = origError;
  }
});

test("UT-SW5 T11: startSweeper idempotent, chạy tick định kỳ, chặn chồng lấn isSweeping và stopSweeper dừng sạch", async () => {
  resetState();
  let listCalls = 0;
  let releasePendingSweep;
  const origList = require.cache[offerRepoPath].exports.listExpiredPendingIds;
  require.cache[offerRepoPath].exports.listExpiredPendingIds = async () => {
    listCalls += 1;
    if (listCalls === 1) {
      await new Promise((resolve) => {
        releasePendingSweep = resolve;
      });
    }
    return [];
  };

  try {
    const t1 = offerEngine.startSweeper(15);
    const t2 = offerEngine.startSweeper(15);
    assert.equal(t1, t2);

    // Đợi ít nhất 2 chu kỳ để kiểm tra re-entrancy guard (isSweeping)
    await new Promise((resolve) => setTimeout(resolve, 45));
    assert.equal(listCalls, 1);

    releasePendingSweep();
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.ok(listCalls >= 2);
  } finally {
    offerEngine.stopSweeper();
    offerEngine.stopSweeper();
    require.cache[offerRepoPath].exports.listExpiredPendingIds = origList;
  }
});
