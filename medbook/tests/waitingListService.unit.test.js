// Unit test T04 `src/services/waitingListService.js` — mock DB/repositories, không cần PostgreSQL.
const test = require("node:test");
const assert = require("node:assert/strict");

const poolPath = require.resolve("../src/db/pool");
const wlRepoPath = require.resolve("../src/repositories/waitingListRepository");
const offerRepoPath = require.resolve("../src/repositories/offerRepository");
const notifRepoPath = require.resolve("../src/repositories/notificationRepository");
const doctorRepoPath = require.resolve("../src/repositories/doctorRepository");
const userRepoPath = require.resolve("../src/repositories/userRepository");
const servicePath = require.resolve("../src/services/waitingListService");

const state = {
  txQueries: [],
  released: 0,
  createError: null,
  createdEntry: null,
  specialization: { id: 1, name: "Tim mạch" },
  doctor: { id: 2, specializationId: 1 },
  patientExists: true,
  entryById: null,
  entryForUpdate: null,
  updatedPriority: null,
  updatedStatus: { id: 1, status: "cancelled" },
  revokedOffer: null,
  patientUser: { id: 50, patientId: 10 },
  createCalls: [],
  listForStaffCalls: [],
  updatePriorityCalls: [],
  revokeCalls: [],
  offerLockCalls: [],
  notifCreateCalls: [],
};

function stubModule(resolvedPath, exportsObj) {
  require.cache[resolvedPath] = {
    id: resolvedPath,
    filename: resolvedPath,
    loaded: true,
    exports: exportsObj,
  };
}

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

stubModule(wlRepoPath, {
  create: async (payload) => {
    state.createCalls.push(payload);
    if (state.createError) throw state.createError;
    return state.createdEntry || { id: 101, ...payload, status: "waiting" };
  },
  listByPatient: async (patientId) => [{ id: 1, patientId }],
  listForStaff: async (filters) => {
    state.listForStaffCalls.push(filters);
    return [];
  },
  findById: async () => state.entryById,
  findByIdForUpdate: async () => {
    state.offerLockCalls.push("entry_for_update");
    return state.entryForUpdate;
  },
  updatePriority: async (id, payload) => {
    state.updatePriorityCalls.push({ id, payload });
    return state.updatedPriority;
  },
  updateStatusConditional: async () => state.updatedStatus,
});

stubModule(offerRepoPath, {
  findPendingByWaitingEntryIdForUpdate: async (_client, waitingEntryId) => {
    state.offerLockCalls.push(`offer_for_update:${waitingEntryId}`);
    return null;
  },
  revokePendingByWaitingEntryId: async (_client, waitingEntryId) => {
    state.revokeCalls.push(waitingEntryId);
    return state.revokedOffer;
  },
});

stubModule(notifRepoPath, {
  create: async (_client, payload) => {
    state.notifCreateCalls.push(payload);
    return { id: 201, ...payload };
  },
});

stubModule(doctorRepoPath, {
  findSpecializationById: async () => state.specialization,
  findDoctorById: async () => state.doctor,
});

stubModule(userRepoPath, {
  patientExists: async () => state.patientExists,
  findByPatientId: async () => state.patientUser,
});

delete require.cache[servicePath];
const waitingListService = require(servicePath);

test.beforeEach(() => {
  state.txQueries.length = 0;
  state.released = 0;
  state.createError = null;
  state.createdEntry = null;
  state.specialization = { id: 1, name: "Tim mạch" };
  state.doctor = { id: 2, specializationId: 1 };
  state.patientExists = true;
  state.entryById = null;
  state.entryForUpdate = null;
  state.updatedPriority = null;
  state.updatedStatus = { id: 1, status: "cancelled" };
  state.revokedOffer = null;
  state.patientUser = { id: 50, patientId: 10 };
  state.createCalls.length = 0;
  state.listForStaffCalls.length = 0;
  state.updatePriorityCalls.length = 0;
  state.revokeCalls.length = 0;
  state.offerLockCalls.length = 0;
  state.notifCreateCalls.length = 0;
});

test("UT-W1 T04/WL-BR-01: patient tạo entry tự lấy patientId từ user, mặc định in_person và normal", async () => {
  const res = await waitingListService.createEntry({
    user: { id: 5, role: "patient", patientId: 10 },
    body: { specializationId: "1" },
  });

  assert.equal(res.id, 101);
  assert.deepEqual(state.createCalls[0], {
    patientId: 10,
    specializationId: 1,
    doctorId: null,
    preferredType: "in_person",
    desiredDateFrom: null,
    desiredDateTo: null,
    priority: "normal",
    priorityReason: null,
    priorityUpdatedBy: null,
    createdByUserId: 5,
  });
});

test("UT-W2 T04/WL-BR-02/AC-01.3: patient gửi priority khác normal bị chặn 403", async () => {
  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: { id: 5, role: "patient", patientId: 10 },
        body: { specializationId: 1, priority: "urgent" },
      }),
    (err) => err.statusCode === 403,
  );
  assert.equal(state.createCalls.length, 0);
});

test("UT-W3 T04/WL-BR-01/WL-BR-02: staff tạo hộ bệnh nhân và gán priority; thiếu/không tồn tại patient bị từ chối", async () => {
  await waitingListService.createEntry({
    user: { id: 2, role: "staff" },
    body: {
      patientId: 10,
      specializationId: 1,
      doctorId: 2,
      preferredType: "online",
      priority: "urgent",
      priorityReason: "  Hậu phẫu  ",
      desiredDateFrom: "2026-12-10",
      desiredDateTo: "2026-12-15",
    },
  });

  assert.equal(state.createCalls[0].priority, "urgent");
  assert.equal(state.createCalls[0].priorityReason, "Hậu phẫu");
  assert.equal(state.createCalls[0].priorityUpdatedBy, 2);

  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: { id: 2, role: "staff" },
        body: { specializationId: 1 },
      }),
    (err) => err.statusCode === 400,
  );

  state.patientExists = false;
  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: { id: 2, role: "staff" },
        body: { specializationId: 1, patientId: 999 },
      }),
    (err) => err.statusCode === 404,
  );
});

test("UT-W4 T04/WL-BR-01: validate ngày YYYY-MM-DD có thật, khoảng ngày, bác sĩ và chuyên khoa", async () => {
  const patient = { id: 5, role: "patient", patientId: 10 };

  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: patient,
        body: { specializationId: 1, desiredDateFrom: "2026-02-30" },
      }),
    (err) => err.statusCode === 400,
  );

  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: patient,
        body: { specializationId: 1, desiredDateFrom: "2026-12-20", desiredDateTo: "2026-12-10" },
      }),
    (err) => err.statusCode === 400,
  );

  state.doctor = { id: 2, specializationId: 99 };
  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: patient,
        body: { specializationId: 1, doctorId: 2 },
      }),
    (err) => err.statusCode === 400,
  );

  state.doctor = null;
  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: patient,
        body: { specializationId: 1, doctorId: 2 },
      }),
    (err) => err.statusCode === 404,
  );

  state.specialization = null;
  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: patient,
        body: { specializationId: 1 },
      }),
    (err) => err.statusCode === 404,
  );
});

test("UT-W5 T04/AC-01.1: dịch lỗi unique 23505 khi trùng entry đang hoạt động sang HTTP 409", async () => {
  state.createError = Object.assign(new Error("duplicate key"), { code: "23505" });
  await assert.rejects(
    () =>
      waitingListService.createEntry({
        user: { id: 5, role: "patient", patientId: 10 },
        body: { specializationId: 1 },
      }),
    (err) => err.statusCode === 409,
  );
});

test("UT-W6 T04/WL-BR-04: listEntriesForStaff validate query và truyền filter hợp lệ xuống repository", async () => {
  await assert.rejects(
    () => waitingListService.listEntriesForStaff({ priority: "vip" }),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () => waitingListService.listEntriesForStaff({ status: "expired" }),
    (err) => err.statusCode === 400,
  );

  await waitingListService.listEntriesForStaff({
    specializationId: "3",
    priority: "high",
    status: "waiting",
  });
  assert.deepEqual(state.listForStaffCalls[0], {
    specializationId: 3,
    doctorId: null,
    priority: "high",
    status: "waiting",
  });
});

test("UT-W7 T04/WL-BR-02: updatePriority từ chối 404/409 khi không tồn tại hoặc đã kết thúc, cập nhật khi hợp lệ", async () => {
  state.entryById = null;
  await assert.rejects(
    () => waitingListService.updatePriority({ entryId: 1, user: { id: 2 }, body: { priority: "high" } }),
    (err) => err.statusCode === 404,
  );

  state.entryById = { id: 1, status: "fulfilled" };
  await assert.rejects(
    () => waitingListService.updatePriority({ entryId: 1, user: { id: 2 }, body: { priority: "high" } }),
    (err) => err.statusCode === 409,
  );

  state.entryById = { id: 1, status: "waiting" };
  state.updatedPriority = { id: 1, priority: "urgent" };
  const res = await waitingListService.updatePriority({
    entryId: "1",
    user: { id: 2 },
    body: { priority: "urgent", priorityReason: "  Cấp cứu  " },
  });
  assert.equal(res.priority, "urgent");
  assert.deepEqual(state.updatePriorityCalls[0], {
    id: 1,
    payload: { priority: "urgent", priorityReason: "Cấp cứu", updatedBy: 2 },
  });
});

test("UT-W8 T04/AC-01.4/WL-BR-12: cancelEntry chặn patient hủy của người khác (403), đã hủy (409), và hủy entry waiting", async () => {
  state.entryForUpdate = { id: 1, patientId: 99, status: "waiting" };
  await assert.rejects(
    () => waitingListService.cancelEntry({ entryId: 1, user: { role: "patient", patientId: 10 } }),
    (err) => err.statusCode === 403,
  );
  assert.deepEqual(state.txQueries, ["begin", "rollback"]);
  assert.equal(state.released, 1);

  state.txQueries.length = 0;
  state.entryForUpdate = { id: 1, patientId: 10, status: "cancelled" };
  await assert.rejects(
    () => waitingListService.cancelEntry({ entryId: 1, user: { role: "patient", patientId: 10 } }),
    (err) => err.statusCode === 409,
  );

  state.txQueries.length = 0;
  state.entryForUpdate = { id: 1, patientId: 10, status: "waiting" };
  state.entryById = { id: 1, patientId: 10, status: "cancelled" };
  const res = await waitingListService.cancelEntry({
    entryId: 1,
    user: { role: "patient", patientId: 10 },
  });
  assert.equal(res.status, "cancelled");
  assert.equal(state.revokeCalls.length, 0);
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
});

test("UT-W9 T04/AC-01.4: cancelEntry với entry đang offered thu hồi offer và gửi thông báo offer_revoked trong transaction", async () => {
  state.entryForUpdate = { id: 7, patientId: 10, status: "offered" };
  state.revokedOffer = { id: 33, status: "revoked" };
  state.entryById = { id: 7, patientId: 10, status: "cancelled" };

  const res = await waitingListService.cancelEntry({
    entryId: 7,
    user: { role: "staff", id: 2 },
  });

  assert.equal(res.status, "cancelled");
  assert.deepEqual(state.offerLockCalls, ["offer_for_update:7", "entry_for_update"]);
  assert.deepEqual(state.revokeCalls, [7]);
  assert.equal(state.notifCreateCalls.length, 1);
  assert.equal(state.notifCreateCalls[0].eventType, "offer_revoked");
  assert.equal(state.notifCreateCalls[0].relatedEntityId, 33);
  assert.equal(state.notifCreateCalls[0].userId, 50);
  assert.deepEqual(state.txQueries, ["begin", "commit"]);
  assert.equal(state.released, 1);
});

test("UT-W10 DEF-01/WL-BR-02/US-04: createEntry (staff) từ chối 400 khi high/urgent thiếu hoặc toàn khoảng trắng priorityReason", async () => {
  for (const priority of ["high", "urgent"]) {
    for (const priorityReason of [undefined, null, "", "   \t\n  "]) {
      await assert.rejects(
        () =>
          waitingListService.createEntry({
            user: { id: 2, role: "staff" },
            body: {
              patientId: 10,
              specializationId: 1,
              priority,
              priorityReason,
            },
          }),
        (err) =>
          err.statusCode === 400 &&
          err.message === "Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp",
      );
    }
  }
  assert.equal(state.createCalls.length, 0);
});

test("UT-W11 DEF-01/WL-BR-02: createEntry (staff) với priority normal không cần priorityReason và chuẩn hóa khoảng trắng về null", async () => {
  await waitingListService.createEntry({
    user: { id: 2, role: "staff" },
    body: {
      patientId: 10,
      specializationId: 1,
      priority: "normal",
      priorityReason: "   ",
    },
  });

  assert.equal(state.createCalls.length, 1);
  assert.equal(state.createCalls[0].priority, "normal");
  assert.equal(state.createCalls[0].priorityReason, null);
  assert.equal(state.createCalls[0].priorityUpdatedBy, null);
});

test("UT-W12 DEF-01/WL-BR-02/US-04: updatePriority bắt buộc priorityReason cho high/urgent, giữ thứ tự 404/409 và cho phép normal không lý do", async () => {
  state.entryById = null;
  await assert.rejects(
    () => waitingListService.updatePriority({ entryId: 1, user: { id: 2 }, body: { priority: "urgent" } }),
    (err) => err.statusCode === 404,
  );

  state.entryById = { id: 1, status: "cancelled" };
  await assert.rejects(
    () => waitingListService.updatePriority({ entryId: 1, user: { id: 2 }, body: { priority: "high" } }),
    (err) => err.statusCode === 409,
  );

  state.entryById = { id: 1, status: "waiting" };
  for (const priority of ["high", "urgent"]) {
    for (const priorityReason of [undefined, null, "", "   "]) {
      await assert.rejects(
        () =>
          waitingListService.updatePriority({
            entryId: 1,
            user: { id: 2 },
            body: { priority, priorityReason },
          }),
        (err) =>
          err.statusCode === 400 &&
          err.message === "Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp",
      );
    }
  }
  assert.equal(state.updatePriorityCalls.length, 0);

  state.updatedPriority = { id: 1, priority: "normal", priorityReason: null };
  const res = await waitingListService.updatePriority({
    entryId: 1,
    user: { id: 2 },
    body: { priority: "normal" },
  });
  assert.equal(res.priority, "normal");
  assert.deepEqual(state.updatePriorityCalls[0], {
    id: 1,
    payload: { priority: "normal", priorityReason: null, updatedBy: 2 },
  });
});

test("UT-W13 WL-BR-02: từ chối priorityReason không phải chuỗi (400) và patient gửi kèm priorityReason vẫn bị bỏ qua", async () => {
  for (const invalidReason of [{}, true, 123, ["lý do"]]) {
    await assert.rejects(
      () =>
        waitingListService.createEntry({
          user: { id: 2, role: "staff" },
          body: {
            patientId: 10,
            specializationId: 1,
            priority: "urgent",
            priorityReason: invalidReason,
          },
        }),
      (err) => err.statusCode === 400 && err.message === "Lý do ưu tiên không hợp lệ",
    );
  }

  state.entryById = { id: 1, status: "waiting" };
  await assert.rejects(
    () =>
      waitingListService.updatePriority({
        entryId: 1,
        user: { id: 2 },
        body: { priority: "high", priorityReason: { text: "gấp" } },
      }),
    (err) => err.statusCode === 400 && err.message === "Lý do ưu tiên không hợp lệ",
  );

  await waitingListService.createEntry({
    user: { id: 5, role: "patient", patientId: 10 },
    body: { specializationId: 1, priority: "normal", priorityReason: "Tự ghi chú" },
  });
  assert.equal(state.createCalls.length, 1);
  assert.equal(state.createCalls[0].priorityReason, null);
  assert.equal(state.createCalls[0].priorityUpdatedBy, null);
});
