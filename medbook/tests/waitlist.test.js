// Test tích hợp T01 + T05 trên PostgreSQL thật: chạy SQL matching và ràng buộc DB.
// Cần DB bài tập; `npm test` chạy tuần tự (--test-concurrency=1) vì file này và api.test.js cùng TRUNCATE.
const test = require("node:test");
const assert = require("node:assert/strict");
const { migrateAndSeed, pool } = require("../server");
const { migrate } = require("../src/db/migrate");
const { findBestCandidateForSlot } = require("../src/repositories/waitingListRepository");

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
