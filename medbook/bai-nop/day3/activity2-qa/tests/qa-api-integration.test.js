const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");

const MEDBOOK_DIR = path.resolve(__dirname, "../../../../");
const { app, migrateAndSeed } = require(path.join(MEDBOOK_DIR, "server"));
const { pool } = require(path.join(MEDBOOK_DIR, "src/db/pool"));

let server;
let baseUrl;

async function api(method, reqPath, { userId, body } = {}) {
  const headers = {};
  if (userId !== undefined) headers["X-Demo-User-Id"] = String(userId);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, text };
}

test.before(async () => {
  await migrateAndSeed({ reset: true });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.beforeEach(async () => {
  await migrateAndSeed({ reset: true });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.end();
});

test("QA-API-01: patient đăng ký chờ hợp lệ (201) và chặn trùng mục tiêu (409)", async () => {
  const res1 = await api("POST", "/api/waiting-list", {
    userId: 1,
    body: { specializationId: 1, preferredType: "online" },
  });
  assert.equal(res1.status, 201);
  assert.equal(res1.json.data.status, "waiting");
  assert.equal(res1.json.data.priority, "normal");

  const res2 = await api("POST", "/api/waiting-list", {
    userId: 1,
    body: { specializationId: 1, preferredType: "in_person" },
  });
  assert.equal(res2.status, 409);
  assert.match(res2.json.error, /đã có yêu cầu chờ/i);
});

test("QA-API-02: validate dữ liệu đầu vào POST /api/waiting-list không lộ SQL/stack", async () => {
  const cases = [
    { body: {}, expectedStatus: 400 },
    { body: { specializationId: 999 }, expectedStatus: 404 },
    { body: { specializationId: 1, doctorId: 2 }, expectedStatus: 400 },
    { body: { specializationId: 1, desiredDateFrom: "2026-12-10", desiredDateTo: "2026-12-01" }, expectedStatus: 400 },
    { body: { specializationId: 1, desiredDateFrom: "2026/12/01" }, expectedStatus: 400 },
  ];
  for (const c of cases) {
    const res = await api("POST", "/api/waiting-list", { userId: 1, body: c.body });
    assert.equal(res.status, c.expectedStatus);
    assert.equal(typeof res.json.error, "string");
    assert.doesNotMatch(res.text, /select |insert |update |syntax error|stack/i);
  }
});

test("QA-API-03: phân quyền sở hữu và thẩm quyền priority (403/404)", async () => {
  const createRes = await api("POST", "/api/waiting-list", {
    userId: 1,
    body: { specializationId: 1 },
  });
  const entryId = createRes.json.data.id;

  // Patient tự truyền priority != normal -> 403
  const prioSelf = await api("POST", "/api/waiting-list", {
    userId: 3,
    body: { specializationId: 2, priority: "urgent" },
  });
  assert.equal(prioSelf.status, 403);

  // Patient B hủy entry của Patient A -> 403
  const cancelOther = await api("POST", `/api/waiting-list/${entryId}/cancel`, { userId: 3 });
  assert.equal(cancelOther.status, 403);

  // Patient gọi endpoint staff -> 403
  assert.equal((await api("GET", "/api/waiting-list", { userId: 1 })).status, 403);
  assert.equal((await api("GET", "/api/offers", { userId: 1 })).status, 403);
});

test("QA-API-04: Backend phải bắt buộc priorityReason khi staff gán/đổi mức high/urgent", async () => {
  // 1. Tạo hộ với priority = 'urgent' không truyền priorityReason
  const createRes = await api("POST", "/api/waiting-list", {
    userId: 2,
    body: { patientId: 3, specializationId: 1, priority: "urgent" },
  });
  assert.equal(
    createRes.status,
    400,
    `Kỳ vọng 400 khi tạo urgent không có priorityReason nhưng nhận ${createRes.status}`,
  );

  // 2. Tạo normal rồi đổi sang high với priorityReason rỗng
  const normalRes = await api("POST", "/api/waiting-list", {
    userId: 2,
    body: { patientId: 4, specializationId: 1, priority: "normal" },
  });
  assert.equal(normalRes.status, 201);

  const patchRes = await api("PATCH", `/api/waiting-list/${normalRes.json.data.id}/priority`, {
    userId: 2,
    body: { priority: "high", priorityReason: "   " },
  });
  assert.equal(
    patchRes.status,
    400,
    `Kỳ vọng 400 khi đổi sang high với priorityReason rỗng nhưng nhận ${patchRes.status}`,
  );
});

test("QA-API-05: hợp đồng JSON /api/my-offers và /api/notifications", async () => {
  await api("POST", "/api/waiting-list", {
    userId: 3,
    body: { specializationId: 1, preferredType: "online" },
  });
  // Tạo slot future >= 60 phút để chắc chắn kích hoạt
  const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const slotRes = await api("POST", "/api/slots", {
    userId: 2,
    body: { doctorId: 1, date: futureDate, startTime: "10:00", endTime: "10:30" },
  });
  const slotId = slotRes.json.data.id;
  // Đặt rồi hủy lịch để phát hành offer
  const bookRes = await api("POST", "/api/appointments", {
    userId: 1,
    body: { slotId, type: "in_person" },
  });
  await api("POST", `/api/appointments/${bookRes.json.data.id}/cancel`, { userId: 1 });

  const myOffers = await api("GET", "/api/my-offers?status=pending", { userId: 3 });
  assert.equal(myOffers.status, 200);
  assert.equal(myOffers.json.data.length, 1);
  assert.match(myOffers.json.data[0].expiresAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

  const unread = await api("GET", "/api/notifications?unreadOnly=true", { userId: 3 });
  assert.equal(unread.status, 200);
  assert.ok(unread.json.data.length >= 1);
  const notifId = unread.json.data[0].id;
  assert.equal(unread.json.data[0].isRead, false);

  // Patient khác đọc notification của user 3 -> 403/404
  const readOther = await api("POST", `/api/notifications/${notifId}/read`, { userId: 1 });
  assert.ok([403, 404].includes(readOther.status));

  const readOwn = await api("POST", `/api/notifications/${notifId}/read`, { userId: 3 });
  assert.equal(readOwn.status, 200);
  assert.equal(readOwn.json.data.isRead, true);
});

test("QA-INT-07: Smoke test phục hồi sweeper sau khi restart server.js", async () => {
  // Chuẩn bị 2 ứng viên và 1 offer đang pending nhưng đã quá hạn expires_at
  const wl1 = await api("POST", "/api/waiting-list", { userId: 3, body: { specializationId: 1 } });
  const wl2 = await api("POST", "/api/waiting-list", { userId: 4, body: { specializationId: 1 } });
  const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const slotRes = await api("POST", "/api/slots", {
    userId: 2,
    body: { doctorId: 1, date: futureDate, startTime: "11:00", endTime: "11:30" },
  });
  const slotId = slotRes.json.data.id;
  const bookRes = await api("POST", "/api/appointments", {
    userId: 1,
    body: { slotId, type: "in_person" },
  });
  await api("POST", `/api/appointments/${bookRes.json.data.id}/cancel`, { userId: 1 });

  // Ép offer hiện tại quá hạn trong DB
  await pool.query(
    `update appointment_offers set expires_at = now() - interval '5 seconds' where slot_id = $1 and status = 'pending'`,
    [slotId],
  );

  // Khởi động process server.js riêng với OFFER_SWEEP_INTERVAL_MS=1000 (mô phỏng restart)
  const child = spawn(process.execPath, ["server.js"], {
    cwd: MEDBOOK_DIR,
    env: {
      ...process.env,
      PORT: "14399",
      OFFER_TTL_MINUTES: "1",
      OFFER_SWEEP_INTERVAL_MS: "1000",
    },
    stdio: "ignore",
  });

  try {
    await new Promise((r) => setTimeout(r, 2500));
    const { rows } = await pool.query(
      `select status, waiting_entry_id from appointment_offers where slot_id = $1 order by id asc`,
      [slotId],
    );
    assert.equal(rows[0].waiting_entry_id, wl1.json.data.id);
    assert.equal(rows[0].status, "expired");
    assert.equal(rows[1].waiting_entry_id, wl2.json.data.id);
    assert.equal(rows[1].status, "pending");
  } finally {
    child.kill("SIGTERM");
  }
});
