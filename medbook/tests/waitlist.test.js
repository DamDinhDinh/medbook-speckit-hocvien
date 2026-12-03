// Test tích hợp T01 + T05 trên PostgreSQL thật: chạy SQL matching và ràng buộc DB.
// Cần DB bài tập; `npm test` chạy tuần tự (--test-concurrency=1) vì file này và api.test.js cùng TRUNCATE.
const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../server");
const { migrate } = require("../src/db/migrate");
const { findBestCandidateForSlot } = require("../src/repositories/waitingListRepository");
const offerEngine = require("../src/services/offerEngine");

const TZ = "Asia/Ho_Chi_Minh";
const LEAD = 30;
const STAFF = 2; // users.id 2 = staff (seed)
// Seed: bác sĩ 1, 4 thuộc chuyên khoa 1; bác sĩ 2 thuộc chuyên khoa 2. Bệnh nhân 1..5.

async function addSlot({ doctorId = 1, day = 3, start = "09:00", end = "09:30" } = {}) {
  // Ngày tương lai theo giờ phòng khám -> không phụ thuộc giờ chạy test, không đụng slot seed.
  const { rows } = await pool.query(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values ($1, (now() at time zone $5)::date + $2::int, $3, $4, 'available') returning id`,
    [doctorId, day, start, end, TZ],
  );
  return rows[0].id;
}

// Slot bắt đầu sau `minutes` phút tính theo đồng hồ treo tường của múi giờ `tz`.
async function addSlotIn(minutes, { doctorId = 1, tz = TZ } = {}) {
  const { rows } = await pool.query(
    `with t as (select date_trunc('minute', now() at time zone $2) + $1 * interval '1 minute' as ts)
     insert into slots (doctor_id, date, start_time, end_time, status)
     select $3, t.ts::date, t.ts::time, (t.ts + interval '30 minutes')::time, 'available' from t
     returning id`,
    [minutes, tz, doctorId],
  );
  return rows[0].id;
}

async function addEntry({
  patientId,
  specializationId = 1,
  doctorId = null,
  priority = "normal",
  status = "waiting",
  preferredType = "in_person",
  from = null,
  to = null,
  createdAt = null,
}) {
  const { rows } = await pool.query(
    `insert into waiting_list_entries
       (patient_id, specialization_id, doctor_id, priority, status, preferred_type,
        desired_date_from, desired_date_to, created_by_user_id, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10::timestamptz, now()))
     returning id`,
    [patientId, specializationId, doctorId, priority, status, preferredType, from, to, STAFF, createdAt],
  );
  return rows[0].id;
}

async function addOffer({ slotId, entryId, patientId, status = "pending", expiresInMinutes = 15 }) {
  const { rows } = await pool.query(
    `insert into appointment_offers (slot_id, waiting_entry_id, patient_id, status, expires_at)
     values ($1, $2, $3, $4, now() + $5 * interval '1 minute') returning id`,
    [slotId, entryId, patientId, status, expiresInMinutes],
  );
  return rows[0].id;
}

async function addAppointment({ patientId, slotId, status = "booked" }) {
  await pool.query(
    `insert into appointments (patient_id, slot_id, status, type) values ($1, $2, $3, 'in_person')`,
    [patientId, slotId, status],
  );
}

const pick = async (slotId, lead = LEAD, opts) => (await findBestCandidateForSlot(slotId, lead, opts))?.id ?? null;

test.beforeEach(async () => {
  await migrateAndSeed({ reset: true });
});

test.after(async () => {
  await pool.end();
});

// ---- T01: migration & ràng buộc DB ----

test("IT-01 T01: migrate chạy lại nhiều lần không lỗi (idempotent)", async () => {
  await migrate();
  await migrate();
});

test("IT-02 WL-BR-11/AC-02.5: offer pending thứ 2 trên cùng slot bị UNIQUE INDEX chặn", async () => {
  const slotId = await addSlot();
  const e1 = await addEntry({ patientId: 1 });
  const e2 = await addEntry({ patientId: 2 });
  await addOffer({ slotId, entryId: e1, patientId: 1 });
  await assert.rejects(() => addOffer({ slotId, entryId: e2, patientId: 2 }), { code: "23505" });
});

test("IT-03 WL-BR-11: offer cũ không còn pending -> được tạo offer pending mới cho slot", async () => {
  const slotId = await addSlot();
  const e1 = await addEntry({ patientId: 1 });
  const e2 = await addEntry({ patientId: 2 });
  await addOffer({ slotId, entryId: e1, patientId: 1, status: "declined" });
  await addOffer({ slotId, entryId: e2, patientId: 2 });
});

test("IT-04 AC-01.1: entry đang hoạt động trùng (bệnh nhân, chuyên khoa, bác sĩ) bị chặn, kể cả doctor null", async () => {
  await addEntry({ patientId: 1, doctorId: 1 });
  await assert.rejects(() => addEntry({ patientId: 1, doctorId: 1, status: "offered" }), { code: "23505" });
  await addEntry({ patientId: 1 });
  await assert.rejects(() => addEntry({ patientId: 1 }), { code: "23505" });
  // Khác bác sĩ, hoặc entry cũ đã đóng -> hợp lệ.
  await addEntry({ patientId: 1, doctorId: 4 });
  await addEntry({ patientId: 2, status: "cancelled" });
  await addEntry({ patientId: 2 });
});

test("IT-05 T01: CHECK enum priority/status và khoảng ngày", async () => {
  await assert.rejects(() => addEntry({ patientId: 1, priority: "vip" }), { code: "23514" });
  await assert.rejects(() => addEntry({ patientId: 1, status: "expired" }), { code: "23514" });
  await assert.rejects(() => addEntry({ patientId: 1, from: "2026-12-10", to: "2026-12-01" }), { code: "23514" });
});

// ---- T05: xếp hạng (AC-03.1, WL-BR-02, WL-BR-04) ----

test("IT-06 AC-03.1/WL-BR-02: urgent > high > normal, bất kể thứ tự vào danh sách", async () => {
  const slotId = await addSlot();
  await addEntry({ patientId: 1, priority: "normal", createdAt: "2026-01-01T00:00:00Z" });
  const high = await addEntry({ patientId: 2, priority: "high", createdAt: "2026-01-02T00:00:00Z" });
  const urgent = await addEntry({ patientId: 3, priority: "urgent", createdAt: "2026-01-03T00:00:00Z" });
  assert.equal(await pick(slotId), urgent);
  await pool.query("update waiting_list_entries set status = 'cancelled' where id = $1", [urgent]);
  assert.equal(await pick(slotId), high);
});

test("IT-07 AC-03.1: cùng priority -> created_at sớm hơn; cùng created_at -> id nhỏ hơn", async () => {
  const slotId = await addSlot();
  const late = await addEntry({ patientId: 1, createdAt: "2026-01-05T00:00:00Z" });
  const tieA = await addEntry({ patientId: 2, createdAt: "2026-01-02T00:00:00Z" });
  await addEntry({ patientId: 3, createdAt: "2026-01-02T00:00:00Z" });
  assert.ok(late < tieA);
  assert.equal(await pick(slotId), tieA);
});

test("IT-08 FR-004: chỉ xét entry 'waiting' (bỏ offered/fulfilled/cancelled)", async () => {
  const slotId = await addSlot();
  await addEntry({ patientId: 1, status: "offered", priority: "urgent" });
  await addEntry({ patientId: 2, status: "fulfilled", priority: "urgent" });
  await addEntry({ patientId: 3, status: "cancelled", priority: "urgent" });
  assert.equal(await pick(slotId), null);
  const waiting = await addEntry({ patientId: 4 });
  assert.equal(await pick(slotId), waiting);
});

test("IT-09 WL-BR-04: khớp chuyên khoa; bác sĩ chỉ định phải trùng bác sĩ của slot; null = bất kỳ", async () => {
  const slotId = await addSlot({ doctorId: 1 });
  await addEntry({ patientId: 1, specializationId: 2, priority: "urgent" });
  await addEntry({ patientId: 2, doctorId: 4, priority: "urgent" });
  assert.equal(await pick(slotId), null);
  const anyDoctor = await addEntry({ patientId: 3, createdAt: "2026-01-02T00:00:00Z" });
  const sameDoctor = await addEntry({ patientId: 4, doctorId: 1, createdAt: "2026-01-01T00:00:00Z" });
  // R-8: không ưu tiên entry chỉ định bác sĩ, chỉ theo (priority, created_at, id).
  assert.equal(await pick(slotId), sameDoctor);
  await pool.query("update waiting_list_entries set status = 'cancelled' where id = $1", [sameDoctor]);
  assert.equal(await pick(slotId), anyDoctor);
});

test("IT-10 FR-004: khoảng ngày mong muốn (nullable) và không lọc preferred_type", async () => {
  const slotId = await addSlot({ day: 3 });
  const { rows } = await pool.query("select date::text as d from slots where id = $1", [slotId]);
  const d = rows[0].d;
  await addEntry({ patientId: 1, to: "2000-01-01", priority: "urgent" });
  await addEntry({ patientId: 2, from: "2999-01-01", priority: "urgent" });
  const online = await addEntry({ patientId: 3, from: d, to: d, preferredType: "online" });
  const result = await findBestCandidateForSlot(slotId, LEAD);
  assert.deepEqual(result, { id: online, patientId: 3, preferredType: "online" });
});

// ---- T05: lead time & múi giờ (AC-03.4, WL-BR-03) ----

test("IT-11 AC-03.4/WL-BR-03: slot đã qua giờ hoặc còn < leadMinutes -> không có ứng viên", async () => {
  await addEntry({ patientId: 1 });
  assert.equal(await pick(await addSlotIn(-60)), null);
  assert.equal(await pick(await addSlotIn(10)), null);
  assert.notEqual(await pick(await addSlotIn(90)), null);
});

test("IT-12 R-1: slot là giờ địa phương phòng khám, quy đổi theo tham số timezone", async () => {
  await addEntry({ patientId: 1 });
  // Đồng hồ treo tường = giờ UTC + 90 phút. Theo giờ VN (UTC+7) slot này đã qua ~5,5 giờ.
  const slotId = await addSlotIn(90, { tz: "UTC" });
  assert.equal(await pick(slotId), null);
  assert.notEqual(await pick(slotId, LEAD, { timezone: "UTC" }), null);
});

// ---- T05: loại trừ (AC-02.2, WL-BR-10) ----

test("IT-13 AC-02.2/FR-004: đã declined/expired đúng slot -> bỏ qua; slot khác vẫn xét; revoked không chặn", async () => {
  const slotId = await addSlot();
  const otherSlot = await addSlot({ start: "11:00", end: "11:30" });
  const declined = await addEntry({ patientId: 1, priority: "urgent" });
  const expired = await addEntry({ patientId: 2, priority: "urgent" });
  const revoked = await addEntry({ patientId: 3, priority: "high" });
  await addOffer({ slotId, entryId: declined, patientId: 1, status: "declined" });
  await addOffer({ slotId, entryId: expired, patientId: 2, status: "expired" });
  await addOffer({ slotId, entryId: revoked, patientId: 3, status: "revoked" });
  assert.equal(await pick(slotId), revoked);
  assert.equal(await pick(otherSlot), declined);
});

test("IT-14 FR-004: loại trừ theo bệnh nhân, không theo entry (entry khác của cùng bệnh nhân cũng bị bỏ)", async () => {
  const slotId = await addSlot({ doctorId: 1 });
  const e1 = await addEntry({ patientId: 1, doctorId: 1, priority: "urgent" });
  await addEntry({ patientId: 1, priority: "urgent" });
  await addOffer({ slotId, entryId: e1, patientId: 1, status: "declined" });
  assert.equal(await pick(slotId), null);
});

test("IT-15 WL-BR-10/AC-02.4: bỏ qua bệnh nhân có lịch booked/confirmed trùng giờ; lịch liền kề không tính", async () => {
  const slotId = await addSlot({ doctorId: 1, start: "09:00", end: "09:30" });
  const clashBooked = await addSlot({ doctorId: 4, start: "09:15", end: "09:45" });
  const clashConfirmed = await addSlot({ doctorId: 2, start: "08:45", end: "09:15" });
  const adjacent = await addSlot({ doctorId: 4, start: "09:30", end: "10:00" });
  const otherDay = await addSlot({ doctorId: 4, day: 4, start: "09:00", end: "09:30" });
  await addAppointment({ patientId: 1, slotId: clashBooked });
  await addAppointment({ patientId: 2, slotId: clashConfirmed, status: "confirmed" });
  await addAppointment({ patientId: 3, slotId: adjacent });
  await addAppointment({ patientId: 4, slotId: otherDay });
  await addEntry({ patientId: 1, priority: "urgent" });
  await addEntry({ patientId: 2, priority: "urgent" });
  const p3 = await addEntry({ patientId: 3, priority: "high" });
  const p4 = await addEntry({ patientId: 4 });
  assert.equal(await pick(slotId), p3);
  await pool.query("update waiting_list_entries set status = 'cancelled' where id = $1", [p3]);
  assert.equal(await pick(slotId), p4);
});

test("IT-16 WL-BR-10: lịch đã hủy/hoàn thành không tính là trùng giờ", async () => {
  const slotId = await addSlot({ start: "09:00", end: "09:30" });
  const clash = await addSlot({ doctorId: 4, start: "09:00", end: "09:30" });
  await addAppointment({ patientId: 1, slotId: clash, status: "cancelled" });
  const e = await addEntry({ patientId: 1 });
  assert.equal(await pick(slotId), e);
});

test("IT-17 WL-BR-10: offer pending còn hạn trùng giờ -> bỏ qua; offer pending đã quá hạn -> không chặn", async () => {
  const slotId = await addSlot({ doctorId: 1, start: "09:00", end: "09:30" });
  const clashA = await addSlot({ doctorId: 4, start: "09:00", end: "09:30" });
  const clashB = await addSlot({ doctorId: 2, start: "09:10", end: "09:40" });
  const holderA = await addEntry({ patientId: 1, doctorId: 4, status: "offered" });
  const holderB = await addEntry({ patientId: 2, specializationId: 2, status: "offered" });
  await addOffer({ slotId: clashA, entryId: holderA, patientId: 1, expiresInMinutes: 15 });
  await addOffer({ slotId: clashB, entryId: holderB, patientId: 2, expiresInMinutes: -1 });
  await addEntry({ patientId: 1, priority: "urgent" });
  const p2 = await addEntry({ patientId: 2, priority: "high" });
  assert.equal(await pick(slotId), p2);
});

// ---- T05: giao diện cho T06 ----

test("IT-18 T06: chạy được trong transaction qua `client`, thấy dữ liệu chưa commit", async () => {
  const slotId = await addSlot();
  const client = await pool.connect();
  try {
    await client.query("begin");
    const { rows } = await client.query(
      `insert into waiting_list_entries (patient_id, specialization_id, created_by_user_id)
       values (5, 1, $1) returning id`,
      [STAFF],
    );
    assert.equal((await findBestCandidateForSlot(slotId, LEAD, { client }))?.id, rows[0].id);
    assert.equal(await pick(slotId), null); // pool không thấy dữ liệu chưa commit
  } finally {
    await client.query("rollback");
    client.release();
  }
});

test("IT-19 slot không tồn tại -> null", async () => {
  await addEntry({ patientId: 1 });
  assert.equal(await pick(999999), null);
});

// ---- T03 + T04 + T06: HTTP & OfferEngine tích hợp trên PostgreSQL thật ----

async function startTestServer() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

async function api(baseUrl, path, { method = "GET", userId, body } = {}) {
  const headers = {};
  if (userId) headers["X-Demo-User-Id"] = String(userId);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, json: await response.json() };
}

test("IT-20 T04: patient đăng ký, xem, hủy và bị chặn 403/400/404/409", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 403 khi patient tự gán priority
    const forbiddenPriority = await api(baseUrl, "/api/waiting-list", {
      method: "POST",
      userId: 1,
      body: { specializationId: 1, priority: "urgent" },
    });
    assert.equal(forbiddenPriority.status, 403);

    // 400 ngày giả 2026-02-31 & sai khoảng ngày
    const badDate = await api(baseUrl, "/api/waiting-list", {
      method: "POST",
      userId: 1,
      body: { specializationId: 1, desiredDateFrom: "2026-02-31" },
    });
    assert.equal(badDate.status, 400);

    // 400 doctorId không thuộc specializationId
    const wrongDoc = await api(baseUrl, "/api/waiting-list", {
      method: "POST",
      userId: 1,
      body: { specializationId: 1, doctorId: 2 },
    });
    assert.equal(wrongDoc.status, 400);

    // 201 tạo thành công
    const created = await api(baseUrl, "/api/waiting-list", {
      method: "POST",
      userId: 1,
      body: { specializationId: 1, doctorId: 1, preferredType: "online" },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.status, "waiting");
    assert.equal(created.json.data.priority, "normal");

    // GET /api/my-waiting-list trả về entry của chính patient
    const myList = await api(baseUrl, "/api/my-waiting-list", { userId: 1 });
    assert.equal(myList.status, 200);
    assert.equal(myList.json.data.length, 1);
    assert.equal(myList.json.data[0].id, created.json.data.id);

    // 409 trùng mục tiêu đang hoạt động
    const dup = await api(baseUrl, "/api/waiting-list", {
      method: "POST",
      userId: 1,
      body: { specializationId: 1, doctorId: 1 },
    });
    assert.equal(dup.status, 409);

    // 403 bệnh nhân khác (user 3 = patient 2) hủy của patient 1
    const otherCancel = await api(baseUrl, `/api/waiting-list/${created.json.data.id}/cancel`, {
      method: "POST",
      userId: 3,
    });
    assert.equal(otherCancel.status, 403);

    // 200 chính chủ hủy thành công
    const cancelled = await api(baseUrl, `/api/waiting-list/${created.json.data.id}/cancel`, {
      method: "POST",
      userId: 1,
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.data.status, "cancelled");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("IT-21 T04 + T06 + T03: staff ưu tiên, offerEngine phát hành offer & thông báo, hủy entry thu hồi offer", async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const slotId = await addSlot({ doctorId: 1, day: 3 });

    // Staff tạo hộ & gán priority urgent cho patient 1 (user 1)
    const created = await api(baseUrl, "/api/waiting-list", {
      method: "POST",
      userId: STAFF,
      body: { patientId: 1, specializationId: 1, priority: "high", priorityReason: "Cần khám sớm" },
    });
    assert.equal(created.status, 201);

    const updated = await api(baseUrl, `/api/waiting-list/${created.json.data.id}/priority`, {
      method: "PATCH",
      userId: STAFF,
      body: { priority: "urgent", priorityReason: "Triệu chứng nặng" },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.data.priority, "urgent");

    // GET /api/waiting-list (staff) lọc theo specializationId/priority/status
    const staffList = await api(
      baseUrl,
      "/api/waiting-list?specializationId=1&priority=urgent&status=waiting",
      { userId: STAFF },
    );
    assert.equal(staffList.status, 200);
    assert.equal(staffList.json.data.length, 1);
    assert.equal(staffList.json.data[0].id, created.json.data.id);

    // T06: phát hành offer
    const dispatch = await offerEngine.onSlotBecameAvailable(slotId);
    assert.equal(dispatch.status, "offered");
    assert.equal(dispatch.offer.patientId, 1);

    // T03: patient 1 nhận được thông báo offer_created & đánh dấu đã đọc
    const notifs = await api(baseUrl, "/api/notifications?unreadOnly=true", { userId: 1 });
    assert.equal(notifs.status, 200);
    assert.equal(notifs.json.data.length, 1);
    assert.equal(notifs.json.data[0].eventType, "offer_created");

    const readRes = await api(baseUrl, `/api/notifications/${notifs.json.data[0].id}/read`, {
      method: "POST",
      userId: 1,
    });
    assert.equal(readRes.status, 200);
    assert.equal(readRes.json.data.isRead, true);

    // Hủy entry đang offered -> offer chuyển revoked + thông báo offer_revoked
    const cancelRes = await api(baseUrl, `/api/waiting-list/${created.json.data.id}/cancel`, {
      method: "POST",
      userId: 1,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.json.data.status, "cancelled");

    const { rows: offerRows } = await pool.query(
      "select status from appointment_offers where id = $1",
      [dispatch.offer.id],
    );
    assert.equal(offerRows[0].status, "revoked");

    const { rows: revokedNotifs } = await pool.query(
      "select event_type, related_entity_id from notifications where user_id = $1 and event_type = 'offer_revoked'",
      [1],
    );
    assert.equal(revokedNotifs.length, 1);
    assert.equal(revokedNotifs[0].related_entity_id, dispatch.offer.id);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("IT-22 T06/AC-03.2-03.4: slot sát giờ bỏ qua, slot hết ứng viên gửi thông báo cho staff", async () => {
  const slotTooSoon = await addSlotIn(15);
  const resSoon = await offerEngine.onSlotBecameAvailable(slotTooSoon);
  assert.equal(resSoon.status, "skipped");
  assert.equal(resSoon.reason, "insufficient_lead_time");

  const slotOpen = await addSlot({ doctorId: 1, day: 4 });
  const resEmpty = await offerEngine.onSlotBecameAvailable(slotOpen);
  assert.equal(resEmpty.status, "no_candidate");
  assert.equal(resEmpty.eventType, "waitlist_empty");

  const { rows } = await pool.query(
    "select event_type from notifications where user_id = $1 order by id desc limit 1",
    [STAFF],
  );
  assert.equal(rows[0].event_type, "waitlist_empty");
});

// ---- T07–T12: Integration tests Lượt 2 trên PostgreSQL thật ----

async function withHttpServer(fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("IT-23 T07/WL-BR-06/AC-03.1: slot có offer pending còn hạn bị ẩn khỏi danh sách công khai và chặn đặt trực tiếp (409)", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 5, start: "10:00", end: "10:30" });
  const entryId = await addEntry({ patientId: 1, specializationId: 1, doctorId: 1 });
  await addOffer({ slotId, entryId, patientId: 1, status: "pending", expiresInMinutes: 15 });

  await withHttpServer(async (baseUrl) => {
    const resAll = await fetch(`${baseUrl}/api/slots/available`, {
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(resAll.status, 200);
    const bodyAll = await resAll.json();
    assert.equal(bodyAll.data.some((s) => s.id === slotId), false);

    const resDoc = await fetch(`${baseUrl}/api/doctors/1/slots`, {
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(resDoc.status, 200);
    const bodyDoc = await resDoc.json();
    assert.equal(bodyDoc.data.some((s) => s.id === slotId), false);

    const bookRes = await fetch(`${baseUrl}/api/appointments`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-demo-user-id": "3" }, // patient 2
      body: JSON.stringify({ slotId, type: "in_person" }),
    });
    assert.equal(bookRes.status, 409);
  });
});

test("IT-24 T08/AC-03.1/AC-03.5/WL-BR-03: hủy lịch kích hoạt offer, staff chặn slot thu hồi offer, mở lại slot phát hành tiếp", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 5, start: "11:00", end: "11:30" });
  await addEntry({ patientId: 2, specializationId: 1, doctorId: 1 });

  await withHttpServer(async (baseUrl) => {
    // Bệnh nhân 1 đặt lịch trước, sau đó hủy -> tự tạo offer cho bệnh nhân 2
    const bookRes = await fetch(`${baseUrl}/api/appointments`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-demo-user-id": "1" },
      body: JSON.stringify({ slotId, type: "in_person" }),
    });
    assert.equal(bookRes.status, 201);
    const appt = (await bookRes.json()).data;

    const cancelRes = await fetch(`${baseUrl}/api/appointments/${appt.id}/cancel`, {
      method: "POST",
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(cancelRes.status, 200);

    const { rows: offers1 } = await pool.query(
      "select id, patient_id, status from appointment_offers where slot_id = $1",
      [slotId],
    );
    assert.equal(offers1.length, 1);
    assert.equal(offers1[0].patient_id, 2);
    assert.equal(offers1[0].status, "pending");

    // Staff chặn slot (available -> booked) -> thu hồi offer sang revoked, entry về waiting, gửi offer_revoked
    const blockRes = await fetch(`${baseUrl}/api/slots/${slotId}`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-demo-user-id": String(STAFF) },
      body: JSON.stringify({ status: "booked" }),
    });
    assert.equal(blockRes.status, 200);

    const { rows: offersAfterBlock } = await pool.query(
      "select status from appointment_offers where id = $1",
      [offers1[0].id],
    );
    assert.equal(offersAfterBlock[0].status, "revoked");

    const { rows: entriesAfterBlock } = await pool.query(
      "select status from waiting_list_entries where patient_id = 2 and specialization_id = 1",
    );
    assert.equal(entriesAfterBlock[0].status, "waiting");

    const { rows: revokedNotif } = await pool.query(
      "select event_type from notifications where user_id = 3 and event_type = 'offer_revoked'",
    );
    assert.equal(revokedNotif.length, 1);

    // Staff mở lại slot (booked -> available) -> phát hành offer mới (vì revoked không chặn mời lại)
    const reopenRes = await fetch(`${baseUrl}/api/slots/${slotId}`, {
      method: "PUT",
      headers: { "content-type": "application/json", "x-demo-user-id": String(STAFF) },
      body: JSON.stringify({ status: "available" }),
    });
    assert.equal(reopenRes.status, 200);

    const { rows: pendingAgain } = await pool.query(
      "select id from appointment_offers where slot_id = $1 and status = 'pending'",
      [slotId],
    );
    assert.equal(pendingAgain.length, 1);
  });
});

test("IT-25 T09/AC-02.1/AC-02.4/WL-BR-10: acceptOffer thành công và xử lý xung đột lịch cá nhân chuyển tiếp ứng viên kế", async () => {
  const slotOk = await addSlot({ doctorId: 1, day: 5, start: "13:00", end: "13:30" });
  const entry1 = await addEntry({ patientId: 1, specializationId: 1, preferredType: "online" });
  const offerOkId = await addOffer({ slotId: slotOk, entryId: entry1, patientId: 1 });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [entry1]);

  // Chuẩn bị kịch bản xung đột giờ cho patient 2 trên slotConflict
  const slotConflict = await addSlot({ doctorId: 1, day: 6, start: "14:00", end: "14:30" });
  const slotOtherSameTime = await addSlot({ doctorId: 2, day: 6, start: "14:00", end: "14:30" });
  await addAppointment({ patientId: 2, slotId: slotOtherSameTime, status: "booked" });
  const entry2 = await addEntry({ patientId: 2, specializationId: 1, priority: "high" });
  const entry3 = await addEntry({ patientId: 3, specializationId: 1, priority: "normal" });
  const offerConflictId = await addOffer({ slotId: slotConflict, entryId: entry2, patientId: 2 });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [entry2]);

  await withHttpServer(async (baseUrl) => {
    // 1. Chấp nhận thành công
    const resOk = await fetch(`${baseUrl}/api/offers/${offerOkId}/accept`, {
      method: "POST",
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(resOk.status, 200);
    const bodyOk = await resOk.json();
    assert.equal(bodyOk.data.offer.status, "accepted");
    assert.equal(bodyOk.data.appointment.type, "online");

    const { rows: slotRow } = await pool.query("select status from slots where id = $1", [slotOk]);
    assert.equal(slotRow[0].status, "booked");
    const { rows: entryRow } = await pool.query("select status from waiting_list_entries where id = $1", [entry1]);
    assert.equal(entryRow[0].status, "fulfilled");

    // 2. Xung đột lịch cá nhân -> 409, offer declined, entry2 waiting, entry3 nhận offer mới
    const resConflict = await fetch(`${baseUrl}/api/offers/${offerConflictId}/accept`, {
      method: "POST",
      headers: { "x-demo-user-id": "3" }, // user 3 = patient 2
    });
    assert.equal(resConflict.status, 409);

    const { rows: declinedRow } = await pool.query(
      "select status from appointment_offers where id = $1",
      [offerConflictId],
    );
    assert.equal(declinedRow[0].status, "declined");

    const { rows: e2Row } = await pool.query("select status from waiting_list_entries where id = $1", [entry2]);
    assert.equal(e2Row[0].status, "waiting");

    const { rows: nextOffer } = await pool.query(
      "select patient_id, status from appointment_offers where slot_id = $1 and status = 'pending'",
      [slotConflict],
    );
    assert.equal(nextOffer.length, 1);
    assert.equal(nextOffer[0].patient_id, 3);
    assert.equal((await pool.query("select status from waiting_list_entries where id = $1", [entry3])).rows[0].status, "offered");
  });
});

test("IT-26 T09/WL-BR-11/AC-02.5: hai request acceptOffer đồng thời chỉ có đúng 1 thành công (200) và 1 thất bại (409)", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 5, start: "15:00", end: "15:30" });
  const entryId = await addEntry({ patientId: 1, specializationId: 1 });
  const offerId = await addOffer({ slotId, entryId, patientId: 1 });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [entryId]);

  await withHttpServer(async (baseUrl) => {
    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/api/offers/${offerId}/accept`, {
        method: "POST",
        headers: { "x-demo-user-id": "1" },
      }),
      fetch(`${baseUrl}/api/offers/${offerId}/accept`, {
        method: "POST",
        headers: { "x-demo-user-id": "1" },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const { rows: appts } = await pool.query(
      "select id from appointments where slot_id = $1 and status <> 'cancelled'",
      [slotId],
    );
    assert.equal(appts.length, 1);
  });
});

test("IT-27 T10/AC-02.2/AC-03.3: declineOffer chuyển ứng viên kế tiếp; hủy entry offered chuyển tiếp hoặc mở lại slot khi hết ứng viên", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 5, start: "16:00", end: "16:30" });
  const e1 = await addEntry({ patientId: 1, specializationId: 1, priority: "urgent" });
  const e2 = await addEntry({ patientId: 2, specializationId: 1, priority: "normal" });
  const offer1Id = await addOffer({ slotId, entryId: e1, patientId: 1 });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [e1]);

  await withHttpServer(async (baseUrl) => {
    // Patient 1 từ chối -> patient 2 nhận offer
    const decRes = await fetch(`${baseUrl}/api/offers/${offer1Id}/decline`, {
      method: "POST",
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(decRes.status, 200);

    const { rows: e2After } = await pool.query("select status from waiting_list_entries where id = $1", [e2]);
    assert.equal(e2After[0].status, "offered");

    // Patient 2 hủy entry đang offered -> hết ứng viên -> slot mở lại công khai & staff nhận waitlist_no_candidate
    const cancelWlRes = await fetch(`${baseUrl}/api/waiting-list/${e2}/cancel`, {
      method: "POST",
      headers: { "x-demo-user-id": "3" },
    });
    assert.equal(cancelWlRes.status, 200);

    const availRes = await fetch(`${baseUrl}/api/slots/available`, {
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(availRes.status, 200);
    const availBody = await availRes.json();
    assert.equal(availBody.data.some((s) => s.id === slotId), true);

    const { rows: staffNotif } = await pool.query(
      "select event_type from notifications where user_id = $1 and event_type = 'waitlist_no_candidate'",
      [STAFF],
    );
    assert.equal(staffNotif.length, 1);
  });
});

test("IT-28 T11/AC-02.3/WL-BR-08: chấp nhận offer quá hạn bị 409; sweepExpiredOffers đóng expired và mời ứng viên kế tiếp", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 5, start: "17:00", end: "17:30" });
  const e1 = await addEntry({ patientId: 1, specializationId: 1, priority: "urgent" });
  await addEntry({ patientId: 2, specializationId: 1, priority: "normal" });
  const expiredOfferId = await addOffer({
    slotId,
    entryId: e1,
    patientId: 1,
    status: "pending",
    expiresInMinutes: -2,
  });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [e1]);

  await withHttpServer(async (baseUrl) => {
    const lateRes = await fetch(`${baseUrl}/api/offers/${expiredOfferId}/accept`, {
      method: "POST",
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(lateRes.status, 409);

    const sweepRes = await offerEngine.sweepExpiredOffers();
    assert.equal(sweepRes.expiredCount, 1);
    assert.deepEqual(sweepRes.slotIds, [slotId]);

    const { rows: oldOffer } = await pool.query("select status from appointment_offers where id = $1", [expiredOfferId]);
    assert.equal(oldOffer[0].status, "expired");

    const { rows: e1Row } = await pool.query("select status from waiting_list_entries where id = $1", [e1]);
    assert.equal(e1Row[0].status, "waiting");

    const { rows: expNotif } = await pool.query(
      "select event_type from notifications where user_id = 1 and event_type = 'offer_expired'",
    );
    assert.equal(expNotif.length, 1);

    const { rows: nextOffer } = await pool.query(
      "select patient_id, status from appointment_offers where slot_id = $1 and status = 'pending'",
      [slotId],
    );
    assert.equal(nextOffer.length, 1);
    assert.equal(nextOffer[0].patient_id, 2);
  });
});

test("IT-29 T12/US-05/WL-BR-12: GET /api/my-offers và GET /api/offers trả đúng dữ liệu join và phân quyền", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 5, start: "18:00", end: "18:30" });
  const e1 = await addEntry({ patientId: 1, specializationId: 1, priority: "high", preferredType: "online" });
  await addOffer({ slotId, entryId: e1, patientId: 1, status: "pending" });

  await withHttpServer(async (baseUrl) => {
    const myRes = await fetch(`${baseUrl}/api/my-offers`, {
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(myRes.status, 200);
    const myBody = await myRes.json();
    assert.equal(myBody.data.length, 1);
    assert.equal(myBody.data[0].patientId, 1);
    assert.equal(myBody.data[0].preferredType, "online");
    assert.ok(myBody.data[0].doctorName);

    const myForbidden = await fetch(`${baseUrl}/api/my-offers`, {
      headers: { "x-demo-user-id": String(STAFF) },
    });
    assert.equal(myForbidden.status, 403);

    const staffRes = await fetch(`${baseUrl}/api/offers?status=pending&slotId=${slotId}`, {
      headers: { "x-demo-user-id": String(STAFF) },
    });
    assert.equal(staffRes.status, 200);
    const staffBody = await staffRes.json();
    assert.equal(staffBody.data.length, 1);
    assert.equal(staffBody.data[0].priority, "high");
    assert.ok(staffBody.data[0].patientName);

    const staffForbidden = await fetch(`${baseUrl}/api/offers`, {
      headers: { "x-demo-user-id": "1" },
    });
    assert.equal(staffForbidden.status, 403);
  });
});

test("IT-30 T15/WL-BR-11/AC-02.5: acceptOffer đụng bookAppointment đồng thời chỉ có 1 lịch hẹn hoạt động", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 6, start: "09:00", end: "09:30" });
  const entryId = await addEntry({ patientId: 1, specializationId: 1 });
  const offerId = await addOffer({ slotId, entryId, patientId: 1 });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [entryId]);

  await withHttpServer(async (baseUrl) => {
    const [acceptRes, bookRes] = await Promise.all([
      fetch(`${baseUrl}/api/offers/${offerId}/accept`, {
        method: "POST",
        headers: { "x-demo-user-id": "1" },
      }),
      fetch(`${baseUrl}/api/appointments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-demo-user-id": "3",
        },
        body: JSON.stringify({ slotId, type: "in_person" }),
      }),
    ]);

    const okCount = [acceptRes.status, bookRes.status].filter((s) => s === 200 || s === 201).length;
    const conflictCount = [acceptRes.status, bookRes.status].filter((s) => s === 409).length;
    assert.equal(okCount, 1);
    assert.equal(conflictCount, 1);

    const { rows: appts } = await pool.query(
      "select id from appointments where slot_id = $1 and status <> 'cancelled'",
      [slotId],
    );
    assert.equal(appts.length, 1);
  });
});

test("IT-31 T15/WL-BR-11/AC-02.3: sweepExpiredOffers đụng acceptOffer và declineOffer không gây lỗi trạng thái", async () => {
  const slot1 = await addSlot({ doctorId: 1, day: 6, start: "10:00", end: "10:30" });
  const e1 = await addEntry({ patientId: 1, specializationId: 1, priority: "urgent" });
  await addEntry({ patientId: 2, specializationId: 1, priority: "normal" });
  const expiredOffer1 = await addOffer({
    slotId: slot1,
    entryId: e1,
    patientId: 1,
    status: "pending",
    expiresInMinutes: -1,
  });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [e1]);

  const slot2 = await addSlot({ doctorId: 1, day: 6, start: "10:30", end: "11:00" });
  const e3 = await addEntry({ patientId: 3, specializationId: 1, priority: "urgent" });
  await addEntry({ patientId: 4, specializationId: 1, priority: "normal" });
  const expiredOffer2 = await addOffer({
    slotId: slot2,
    entryId: e3,
    patientId: 3,
    status: "pending",
    expiresInMinutes: -1,
  });
  await pool.query("update waiting_list_entries set status = 'offered' where id = $1", [e3]);

  await withHttpServer(async (baseUrl) => {
    const [acceptRes, declineRes, sweepRes] = await Promise.all([
      fetch(`${baseUrl}/api/offers/${expiredOffer1}/accept`, {
        method: "POST",
        headers: { "x-demo-user-id": "1" },
      }),
      fetch(`${baseUrl}/api/offers/${expiredOffer2}/decline`, {
        method: "POST",
        headers: { "x-demo-user-id": "4" },
      }),
      offerEngine.sweepExpiredOffers(),
    ]);

    assert.equal(acceptRes.status, 409);
    assert.equal([200, 409].includes(declineRes.status), true);
    assert.ok(sweepRes && typeof sweepRes.expiredCount === "number" && sweepRes.expiredCount >= 1);

    const { rows: offer2Rows } = await pool.query(
      "select status from appointment_offers where id = $1",
      [expiredOffer2],
    );
    assert.equal(offer2Rows[0].status, declineRes.status === 200 ? "declined" : "expired");

    const { rows: pending1 } = await pool.query(
      "select id from appointment_offers where slot_id = $1 and status = 'pending'",
      [slot1],
    );
    const { rows: pending2 } = await pool.query(
      "select id from appointment_offers where slot_id = $1 and status = 'pending'",
      [slot2],
    );
    assert.equal(pending1.length <= 1, true);
    assert.equal(pending2.length <= 1, true);
  });
});

test("IT-32 T15/WL-BR-11/AC-03.1: hai lần kích hoạt onSlotBecameAvailable đồng thời chỉ tạo tối đa 1 offer pending", async () => {
  const slotId = await addSlot({ doctorId: 1, day: 6, start: "11:00", end: "11:30" });
  await addEntry({ patientId: 1, specializationId: 1, priority: "urgent" });
  await addEntry({ patientId: 2, specializationId: 1, priority: "normal" });

  await Promise.all([
    offerEngine.onSlotBecameAvailable(slotId),
    offerEngine.onSlotBecameAvailable(slotId),
  ]);

  const { rows: pendingOffers } = await pool.query(
    "select id, patient_id from appointment_offers where slot_id = $1 and status = 'pending'",
    [slotId],
  );
  assert.equal(pendingOffers.length, 1);
});
