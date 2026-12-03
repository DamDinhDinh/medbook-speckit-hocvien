// Unit test T08 + T09 + T10 + T12: Route wiring, requireRole, post-commit hooks & cancelEntryWithResult.
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const poolPath = require.resolve("../src/db/pool");
const authSvcPath = require.resolve("../src/services/authService");
const offerSvcPath = require.resolve("../src/services/offerService");
const offerEnginePath = require.resolve("../src/services/offerEngine");
const apptSvcPath = require.resolve("../src/services/appointmentService");
const slotSvcPath = require.resolve("../src/services/slotService");
const doctorRepoPath = require.resolve("../src/repositories/doctorRepository");
const wlSvcPath = require.resolve("../src/services/waitingListService");
const wlRepoPath = require.resolve("../src/repositories/waitingListRepository");
const offerRepoPath = require.resolve("../src/repositories/offerRepository");
const notifRepoPath = require.resolve("../src/repositories/notificationRepository");
const userRepoPath = require.resolve("../src/repositories/userRepository");
const { httpError } = require("../src/errors");

function stubModule(resolvedPath, exportsObj) {
  require.cache[resolvedPath] = {
    id: resolvedPath,
    filename: resolvedPath,
    loaded: true,
    exports: exportsObj,
  };
}

// --- Phần 1: waitingListService.cancelEntryWithResult (T10) ---
const wlState = {
  txQueries: [],
  entry: { id: 5, patientId: 100, status: "offered" },
  revokedOffer: { id: 77, slotId: 10 },
  afterEntry: { id: 5, patientId: 100, status: "cancelled" },
};

stubModule(poolPath, {
  getClient: async () => ({
    query: async (sql) => {
      wlState.txQueries.push(sql);
      return { rows: [] };
    },
    release: () => {},
  }),
});
stubModule(doctorRepoPath, {});
stubModule(wlRepoPath, {
  findByIdForUpdate: async () => wlState.entry,
  updateStatusConditional: async () => ({ id: 5, status: "cancelled" }),
  findById: async () => wlState.afterEntry,
});
stubModule(offerRepoPath, {
  findPendingByWaitingEntryIdForUpdate: async () => wlState.revokedOffer,
  revokePendingByWaitingEntryId: async () => wlState.revokedOffer,
});
stubModule(userRepoPath, {
  findByPatientId: async () => ({ id: 50, patientId: 100 }),
});
stubModule(notifRepoPath, {
  create: async () => ({ id: 1 }),
});

const waitingListServiceReal = require("../src/services/waitingListService");

test("UT-RH7 T10: cancelEntryWithResult trả revokedSlotId khi entry đang offered và null khi waiting", async () => {
  wlState.entry = { id: 5, patientId: 100, status: "offered" };
  wlState.revokedOffer = { id: 77, slotId: 10 };
  const offeredRes = await waitingListServiceReal.cancelEntryWithResult({
    entryId: 5,
    user: { role: "patient", patientId: 100 },
  });
  assert.equal(offeredRes.revokedSlotId, 10);
  assert.equal(offeredRes.entry.status, "cancelled");

  wlState.entry = { id: 5, patientId: 100, status: "waiting" };
  const waitingRes = await waitingListServiceReal.cancelEntryWithResult({
    entryId: 5,
    user: { role: "patient", patientId: 100 },
  });
  assert.equal(waitingRes.revokedSlotId, null);
});

// --- Phần 2: Express Routes + Post-commit Hooks (T08, T09, T10, T12) ---
const routeState = {
  currentUser: { id: 50, role: "patient", patientId: 100 },
  engineAvailableCalls: [],
  engineBlockedCalls: [],
  engineThrow: false,
  listMyOffersArgs: null,
  listOffersForStaffArgs: null,
  acceptResult: { offer: { id: 77, status: "accepted" }, appointment: { id: 90 } },
  acceptError: null,
  declineResult: { offer: { id: 77, status: "declined" }, slotId: 10 },
  cancelApptResult: { id: 33, slotId: 15, status: "cancelled" },
  updateSlotResult: { slot: { id: 10, status: "available" }, previousStatus: "booked" },
  cancelWlResult: { entry: { id: 5, status: "cancelled" }, revokedSlotId: 10 },
};

stubModule(authSvcPath, {
  authenticateByHeader: async () => routeState.currentUser,
});

stubModule(offerEnginePath, {
  onSlotBecameAvailable: async (slotId) => {
    routeState.engineAvailableCalls.push(slotId);
    if (routeState.engineThrow) throw new Error("engine_down");
    return { status: "offered" };
  },
  onSlotBlocked: async (slotId) => {
    routeState.engineBlockedCalls.push(slotId);
    if (routeState.engineThrow) throw new Error("engine_down");
    return { status: "revoked" };
  },
});

stubModule(offerSvcPath, {
  listMyOffers: async (args) => {
    routeState.listMyOffersArgs = args;
    return [{ id: 77 }];
  },
  listOffersForStaff: async (args) => {
    routeState.listOffersForStaffArgs = args;
    return [{ id: 77 }];
  },
  acceptOffer: async () => {
    if (routeState.acceptError) throw routeState.acceptError;
    return routeState.acceptResult;
  },
  declineOffer: async () => routeState.declineResult,
});

stubModule(apptSvcPath, {
  cancelAppointment: async () => routeState.cancelApptResult,
});

stubModule(slotSvcPath, {
  updateSlotWithTransition: async () => routeState.updateSlotResult,
});

stubModule(wlSvcPath, {
  cancelEntryWithResult: async () => routeState.cancelWlResult,
});

const offersRoutes = require("../src/routes/offers.routes");
const appointmentsRoutes = require("../src/routes/appointments.routes");
const doctorsRoutes = require("../src/routes/doctors.routes");
const waitingListRoutes = require("../src/routes/waitingList.routes");

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", offersRoutes);
  app.use("/api", appointmentsRoutes);
  app.use("/api", doctorsRoutes);
  app.use("/api", waitingListRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ error: err.message });
  });
  return app;
}

async function withServer(fn) {
  const app = createTestApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function resetRouteState() {
  routeState.currentUser = { id: 50, role: "patient", patientId: 100 };
  routeState.engineAvailableCalls = [];
  routeState.engineBlockedCalls = [];
  routeState.engineThrow = false;
  routeState.listMyOffersArgs = null;
  routeState.listOffersForStaffArgs = null;
  routeState.acceptError = null;
  routeState.declineResult = { offer: { id: 77, status: "declined" }, slotId: 10 };
  routeState.cancelApptResult = { id: 33, slotId: 15, status: "cancelled" };
  routeState.updateSlotResult = { slot: { id: 10, status: "available" }, previousStatus: "booked" };
  routeState.cancelWlResult = { entry: { id: 5, status: "cancelled" }, revokedSlotId: 10 };
}

test("UT-RH1 T12/FR-012: GET /api/my-offers và GET /api/offers kiểm tra role và truyền filter", async () => {
  await withServer(async (baseUrl) => {
    resetRouteState();
    const res1 = await fetch(`${baseUrl}/api/my-offers?status=pending`);
    assert.equal(res1.status, 200);
    assert.deepEqual(routeState.listMyOffersArgs, { patientId: 100, status: "pending" });

    const forbiddenStaff = await fetch(`${baseUrl}/api/offers`);
    assert.equal(forbiddenStaff.status, 403);

    routeState.currentUser = { id: 2, role: "staff", patientId: null };
    const forbiddenPatient = await fetch(`${baseUrl}/api/my-offers`);
    assert.equal(forbiddenPatient.status, 403);

    const res2 = await fetch(`${baseUrl}/api/offers?status=accepted&slotId=10`);
    assert.equal(res2.status, 200);
    assert.deepEqual(routeState.listOffersForStaffArgs, { status: "accepted", slotId: "10" });
  });
});

test("UT-RH2 T09/AC-02.4: POST /api/offers/:id/accept gọi engine khi xung đột và vẫn trả 409 kể cả khi engine lỗi", async () => {
  await withServer(async (baseUrl) => {
    resetRouteState();
    const okRes = await fetch(`${baseUrl}/api/offers/77/accept`, { method: "POST" });
    assert.equal(okRes.status, 200);
    assert.deepEqual(routeState.engineAvailableCalls, []);

    const conflictErr = httpError(409, "Bạn đã có lịch hẹn khác trùng khung giờ này");
    conflictErr.dispatchSlotId = 10;
    routeState.acceptError = conflictErr;
    routeState.engineThrow = true;

    const origError = console.error;
    console.error = () => {};
    try {
      const errRes = await fetch(`${baseUrl}/api/offers/77/accept`, { method: "POST" });
      assert.equal(errRes.status, 409);
      assert.deepEqual(routeState.engineAvailableCalls, [10]);
    } finally {
      console.error = origError;
    }

    // 409 thông thường (không có dispatchSlotId) không gọi engine
    resetRouteState();
    routeState.acceptError = httpError(409, "Đề xuất đã hết hạn hoặc không còn hiệu lực");
    const plain409 = await fetch(`${baseUrl}/api/offers/77/accept`, { method: "POST" });
    assert.equal(plain409.status, 409);
    assert.deepEqual(routeState.engineAvailableCalls, []);
  });
});

test("UT-RH3 T10/AC-02.2: POST /api/offers/:id/decline gọi engine sau commit và không làm hỏng 200 nếu engine lỗi", async () => {
  await withServer(async (baseUrl) => {
    resetRouteState();
    routeState.engineThrow = true;

    const origError = console.error;
    console.error = () => {};
    try {
      const res = await fetch(`${baseUrl}/api/offers/77/decline`, { method: "POST" });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.deepEqual(body, { data: { id: 77, status: "declined" } });
      assert.deepEqual(routeState.engineAvailableCalls, [10]);
    } finally {
      console.error = origError;
    }
  });
});

test("UT-RH4 T08/WL-BR-03/WL-BR-14: POST /api/appointments/:id/cancel gọi onSlotBecameAvailable sau commit và giữ nguyên 200 nếu engine lỗi", async () => {
  await withServer(async (baseUrl) => {
    resetRouteState();
    routeState.engineThrow = true;

    const origError = console.error;
    console.error = () => {};
    try {
      const res = await fetch(`${baseUrl}/api/appointments/33/cancel`, { method: "POST" });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.id, 33);
      assert.deepEqual(routeState.engineAvailableCalls, [15]);
    } finally {
      console.error = origError;
    }
  });
});

test("UT-RH5 T08/AC-03.1/AC-03.5/WL-BR-03: PUT /api/slots/:id gọi onSlotBecameAvailable khi booked->available và onSlotBlocked khi available->booked", async () => {
  await withServer(async (baseUrl) => {
    resetRouteState();
    routeState.currentUser = { id: 2, role: "staff" };

    // booked -> available
    routeState.updateSlotResult = { slot: { id: 10, status: "available" }, previousStatus: "booked" };
    const r1 = await fetch(`${baseUrl}/api/slots/10`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "available" }),
    });
    assert.equal(r1.status, 200);
    assert.deepEqual(routeState.engineAvailableCalls, [10]);
    assert.deepEqual(routeState.engineBlockedCalls, []);

    // available -> booked (engine lỗi vẫn trả 200)
    resetRouteState();
    routeState.currentUser = { id: 2, role: "staff" };
    routeState.updateSlotResult = { slot: { id: 10, status: "booked" }, previousStatus: "available" };
    routeState.engineThrow = true;
    const origError = console.error;
    console.error = () => {};
    try {
      const r2 = await fetch(`${baseUrl}/api/slots/10`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "booked" }),
      });
      assert.equal(r2.status, 200);
      assert.deepEqual(routeState.engineBlockedCalls, [10]);
    } finally {
      console.error = origError;
    }

    // available -> available: không kích hoạt engine
    resetRouteState();
    routeState.currentUser = { id: 2, role: "staff" };
    routeState.updateSlotResult = { slot: { id: 10, status: "available" }, previousStatus: "available" };
    const r3 = await fetch(`${baseUrl}/api/slots/10`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ startTime: "09:15" }),
    });
    assert.equal(r3.status, 200);
    assert.deepEqual(routeState.engineAvailableCalls, []);
    assert.deepEqual(routeState.engineBlockedCalls, []);
  });
});

test("UT-RH6 T10: POST /api/waiting-list/:id/cancel gọi engine khi hủy entry đang offered và bỏ qua khi không có revokedSlotId", async () => {
  await withServer(async (baseUrl) => {
    resetRouteState();
    const r1 = await fetch(`${baseUrl}/api/waiting-list/5/cancel`, { method: "POST" });
    assert.equal(r1.status, 200);
    assert.deepEqual(routeState.engineAvailableCalls, [10]);

    resetRouteState();
    routeState.cancelWlResult = { entry: { id: 5, status: "cancelled" }, revokedSlotId: null };
    const r2 = await fetch(`${baseUrl}/api/waiting-list/5/cancel`, { method: "POST" });
    assert.equal(r2.status, 200);
    assert.deepEqual(routeState.engineAvailableCalls, []);
  });
});
