// Unit test T09 + T10 + T12 `src/services/offerService.js` — mock DB/repositories/env.
const test = require("node:test");
const assert = require("node:assert/strict");

const envPath = require.resolve("../src/config/env");
const poolPath = require.resolve("../src/db/pool");
const offerRepoPath = require.resolve("../src/repositories/offerRepository");
const slotRepoPath = require.resolve("../src/repositories/slotRepository");
const wlRepoPath = require.resolve("../src/repositories/waitingListRepository");
const apptRepoPath = require.resolve("../src/repositories/appointmentRepository");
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
  txQueries: [],
  released: 0,
  offer: null,
  slot: null,
  hasConflict: false,
  entry: null,
  createdAppt: null,
  declinedOffer: null,
  slotContext: null,
  patientUser: null,
  staffIds: [],
  listByPatientCalls: [],
  listForStaffCalls: [],
  markDeclinedByIdCalls: [],
  markAcceptedCalls: [],
  slotUpdateCalls: [],
  wlUpdateCalls: [],
  apptCreateCalls: [],
  notifCreateCalls: [],
  notifManyCalls: [],
  dbError: null,
};

function resetState() {
  state.txQueries = [];
  state.released = 0;
  state.offer = {
    id: 77,
    slotId: 10,
    waitingEntryId: 5,
    patientId: 100,
    appointmentId: null,
    status: "pending",
    isNotExpired: true,
  };
  state.slot = { id: 10, status: "available" };
  state.hasConflict = false;
  state.entry = { id: 5, patientId: 100, preferredType: "online", status: "offered" };
  state.createdAppt = { id: 90, slotId: 10, status: "booked", type: "online" };
  state.declinedOffer = { id: 77, slotId: 10, waitingEntryId: 5, patientId: 100, status: "declined" };
  state.slotContext = {
    id: 10,
    date: "2026-12-10",
    startTime: "09:00",
    endTime: "09:30",
    doctorName: "BS. An",
    specialization: "Tim mạch",
  };
  state.patientUser = { id: 50, patientId: 100, name: "Nguyễn Văn A" };
  state.staffIds = [2, 3];
  state.listByPatientCalls = [];
  state.listForStaffCalls = [];
  state.markDeclinedByIdCalls = [];
  state.markAcceptedCalls = [];
  state.slotUpdateCalls = [];
  state.wlUpdateCalls = [];
  state.apptCreateCalls = [];
  state.notifCreateCalls = [];
  state.notifManyCalls = [];
  state.dbError = null;
}

stubModule(envPath, {
  OFFER_TTL_MINUTES: 15,
  OFFER_MIN_LEAD_MINUTES: 30,
  OFFER_SWEEP_INTERVAL_MS: 15000,
  APP_TIMEZONE: "Asia/Ho_Chi_Minh",
});

stubModule(poolPath, {
  getClient: async () => ({
    query: async (sql) => {
      state.txQueries.push(sql);
      return { rows: [] };
    },
    release: () => {
      state.released += 1;
    },
  }),
});

stubModule(offerRepoPath, {
  listByPatient: async (args) => {
    state.listByPatientCalls.push(args);
    return [{ id: 77, status: args.status || "pending" }];
  },
  listForStaff: async (args) => {
    state.listForStaffCalls.push(args);
    return [{ id: 77, slotId: args.slotId || 10 }];
  },
  findByIdForUpdate: async () => {
    if (state.dbError) throw state.dbError;
    return state.offer;
  },
  hasPatientScheduleConflict: async () => state.hasConflict,
  markDeclinedById: async (_client, id) => {
    state.markDeclinedByIdCalls.push(id);
    return { id, status: "declined" };
  },
  markAccepted: async (_client, offerId, appointmentId) => {
    state.markAcceptedCalls.push({ offerId, appointmentId });
    return { id: offerId, status: "accepted", appointmentId };
  },
  markDeclinedConditional: async () => state.declinedOffer,
  findSlotDispatchContext: async () => state.slotContext,
});

stubModule(slotRepoPath, {
  findForUpdate: async () => state.slot,
  updateStatus: async (_client, slotId, status) => {
    state.slotUpdateCalls.push({ slotId, status });
  },
});

stubModule(wlRepoPath, {
  findByIdForUpdate: async () => state.entry,
  updateStatusConditional: async (_client, id, expected, next) => {
    state.wlUpdateCalls.push({ id, expected, next });
    return { id, status: next };
  },
});

stubModule(apptRepoPath, {
  create: async (_client, payload) => {
    state.apptCreateCalls.push(payload);
    return state.createdAppt;
  },
});

stubModule(userRepoPath, {
  findByPatientId: async () => state.patientUser,
  listStaffIds: async () => state.staffIds,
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

const offerService = require("../src/services/offerService");

test("UT-OF1 T12/WL-BR-12/US-05: listMyOffers lọc theo patientId, mặc định tất cả status và từ chối status sai (400)", async () => {
  resetState();
  await offerService.listMyOffers({ patientId: 100 });
  await offerService.listMyOffers({ patientId: 100, status: "pending" });
  assert.deepEqual(state.listByPatientCalls, [
    { patientId: 100, status: undefined },
    { patientId: 100, status: "pending" },
  ]);

  await assert.rejects(
    () => offerService.listMyOffers({ patientId: 100, status: "bogus" }),
    (err) => err.statusCode === 400,
  );
});

test("UT-OF2 T12/US-05: listOffersForStaff chuẩn hóa slotId và từ chối status/slotId không hợp lệ (400)", async () => {
  resetState();
  await offerService.listOffersForStaff({});
  await offerService.listOffersForStaff({ status: "accepted", slotId: "10" });
  assert.deepEqual(state.listForStaffCalls, [
    { status: undefined, slotId: undefined },
    { status: "accepted", slotId: 10 },
  ]);

  await assert.rejects(
    () => offerService.listOffersForStaff({ slotId: "abc" }),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () => offerService.listOffersForStaff({ slotId: "-1" }),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () => offerService.listOffersForStaff({ status: "invalid" }),
    (err) => err.statusCode === 400,
  );
});

test("UT-OF3 T09/FR-012/WL-BR-12: acceptOffer kiểm tra id (400), tồn tại (404) và quyền sở hữu (403)", async () => {
  resetState();
  await assert.rejects(
    () => offerService.acceptOffer({ offerId: "0", user: { patientId: 100 } }),
    (err) => err.statusCode === 400,
  );

  resetState();
  state.offer = null;
  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 404,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);

  resetState();
  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 999 } }),
    (err) => err.statusCode === 403,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.released, 1);
});

test("UT-OF4 T09/AC-02.3/WL-BR-07: acceptOffer từ chối 409 khi offer không pending hoặc đã hết hạn", async () => {
  resetState();
  state.offer.status = "expired";
  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);

  resetState();
  state.offer.isNotExpired = false;
  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
});

test("UT-OF5 T09/AC-02.5/WL-BR-11: acceptOffer từ chối 409 khi slot không còn available", async () => {
  resetState();
  state.slot = { id: 10, status: "booked" };

  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.apptCreateCalls.length, 0);
});

test("UT-OF6 T09/AC-02.4/WL-BR-10: acceptOffer gặp xung đột lịch cá nhân -> đóng declined, trả entry waiting, commit và ném 409 kèm dispatchSlotId", async () => {
  resetState();
  state.hasConflict = true;

  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409 && err.dispatchSlotId === 10,
  );

  assert.deepEqual(state.txQueries, ["begin", "commit"]);
  assert.equal(state.released, 1);
  assert.deepEqual(state.markDeclinedByIdCalls, [77]);
  assert.deepEqual(state.wlUpdateCalls, [{ id: 5, expected: "offered", next: "waiting" }]);
  assert.equal(state.apptCreateCalls.length, 0);
  assert.equal(state.notifCreateCalls.length, 0);
});

test("UT-OF7 T09/AC-02.1/WL-BR-07/WL-BR-13: acceptOffer thành công tạo lịch theo preferredType, khóa slot, fulfilled entry, gửi thông báo 2 bên", async () => {
  resetState();
  const result = await offerService.acceptOffer({ offerId: "77", user: { patientId: 100 } });

  assert.deepEqual(result, {
    offer: { id: 77, status: "accepted", appointmentId: 90 },
    appointment: { id: 90, slotId: 10, status: "booked", type: "online" },
  });
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
  assert.equal(state.released, 1);
  assert.deepEqual(state.apptCreateCalls, [{ patientId: 100, slotId: 10, type: "online" }]);
  assert.deepEqual(state.slotUpdateCalls, [{ slotId: 10, status: "booked" }]);
  assert.deepEqual(state.markAcceptedCalls, [{ offerId: 77, appointmentId: 90 }]);
  assert.deepEqual(state.wlUpdateCalls, [{ id: 5, expected: "offered", next: "fulfilled" }]);
  assert.equal(state.notifCreateCalls.length, 1);
  assert.equal(state.notifCreateCalls[0].eventType, "offer_accepted");
  assert.equal(state.notifManyCalls.length, 1);
  assert.deepEqual(state.notifManyCalls[0].userIds, [2, 3]);
  assert.equal(state.notifManyCalls[0].payload.eventType, "waitlist_slot_filled");
  assert.match(state.notifManyCalls[0].payload.message, /Nguyễn Văn A/);

  // Trường hợp preferredType mặc định in_person và entry không còn ở trạng thái offered -> 409 rollback
  resetState();
  state.entry = { id: 5, patientId: 100, preferredType: "in_person", status: "offered" };
  state.createdAppt = { id: 91, slotId: 10, status: "booked", type: "in_person" };
  const inPersonResult = await offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } });
  assert.equal(inPersonResult.appointment.type, "in_person");

  resetState();
  state.entry = { id: 5, patientId: 100, preferredType: "online", status: "cancelled" };
  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
});

test("UT-OF8 T09: acceptOffer rollback và giải phóng client khi DB lỗi bất ngờ", async () => {
  resetState();
  state.dbError = new Error("tx_crash");

  await assert.rejects(
    () => offerService.acceptOffer({ offerId: 77, user: { patientId: 100 } }),
    /tx_crash/,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.released, 1);
});

test("UT-OF9 T10/AC-02.2/AC-02.3/WL-BR-12: declineOffer từ chối 400/404/403/409 khi không hợp lệ hoặc đã hết hạn", async () => {
  resetState();
  await assert.rejects(
    () => offerService.declineOffer({ offerId: "bad", user: { patientId: 100 } }),
    (err) => err.statusCode === 400,
  );

  resetState();
  state.offer = null;
  await assert.rejects(
    () => offerService.declineOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 404,
  );

  resetState();
  await assert.rejects(
    () => offerService.declineOffer({ offerId: 77, user: { patientId: 999 } }),
    (err) => err.statusCode === 403,
  );

  resetState();
  state.offer.isNotExpired = false;
  await assert.rejects(
    () => offerService.declineOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409,
  );

  resetState();
  state.declinedOffer = null;
  await assert.rejects(
    () => offerService.declineOffer({ offerId: 77, user: { patientId: 100 } }),
    (err) => err.statusCode === 409,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
});

test("UT-OF10 T10/AC-02.2/WL-BR-07: declineOffer cập nhật declined, trả entry về waiting, commit và trả { offer, slotId }", async () => {
  resetState();
  const result = await offerService.declineOffer({ offerId: 77, user: { patientId: 100 } });

  assert.deepEqual(result, {
    offer: { id: 77, status: "declined" },
    slotId: 10,
  });
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
  assert.equal(state.released, 1);
  assert.deepEqual(state.wlUpdateCalls, [{ id: 5, expected: "offered", next: "waiting" }]);
});
