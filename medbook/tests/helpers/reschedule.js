// Công cụ chung cho test 002: chạy HTTP thật trên PostgreSQL thật.
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../../server");
const offerEngine = require("../../src/services/offerEngine");

const TZ = "Asia/Ho_Chi_Minh";
const USER = { 1: 1, 2: 3, 3: 4, 4: 5, 5: 6 }; // patientId -> users.id
const STAFF = 2;
let server;
let base;

function setup(test) {
  test.before(async () => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  test.beforeEach(async () => {
    await migrateAndSeed({ reset: true });
  });
  test.after(async () => {
    server.close();
    await pool.end();
  });
}

async function call(method, path, userId, body) {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Demo-User-Id": String(userId) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  return { status: response.status, data: json.data, error: json.error };
}

async function addSlot({ day = 3, start = "09:00", end = "09:30", doctorId = 1 } = {}) {
  const { rows } = await pool.query(
    `insert into slots (doctor_id, date, start_time, end_time, status)
     values ($1, (now() at time zone $5)::date + $2::int, $3, $4, 'available') returning id`,
    [doctorId, day, start, end, TZ],
  );
  return rows[0].id;
}

async function addSlotIn(minutes, { doctorId = 1 } = {}) {
  const { rows } = await pool.query(
    `with t as (select date_trunc('minute', now() at time zone $2) + $1 * interval '1 minute' as ts)
     insert into slots (doctor_id, date, start_time, end_time, status)
     select $3, t.ts::date, t.ts::time, (t.ts + interval '30 minutes')::time, 'available' from t returning id`,
    [minutes, TZ, doctorId],
  );
  return rows[0].id;
}

async function book(patientId, slotId) {
  const res = await call("POST", "/api/appointments", USER[patientId], { slotId, type: "in_person" });
  assert.equal(res.status, 201, res.error);
  return res.data.id;
}

async function waitFor(patientId, extra = {}) {
  const res = await call("POST", "/api/waiting-list", USER[patientId], { specializationId: 1, ...extra });
  assert.equal(res.status, 201, res.error);
  return res.data.id;
}

const move = (patientId, appointmentId, slotId, extra = {}) =>
  call("POST", `/api/appointments/${appointmentId}/reschedule`, USER[patientId], { slotId, ...extra });
const wantEarlier = (patientId, appointmentId, body = {}) =>
  call("POST", `/api/appointments/${appointmentId}/earlier-request`, USER[patientId], body);
const cancel = (userId, appointmentId) => call("POST", `/api/appointments/${appointmentId}/cancel`, userId, {});
const accept = (patientId, offerId) => call("POST", `/api/offers/${offerId}/accept`, USER[patientId], {});
const decline = (patientId, offerId) => call("POST", `/api/offers/${offerId}/decline`, USER[patientId], {});

async function one(sql, params) {
  return (await pool.query(sql, params)).rows[0] || null;
}
const slotStatus = async (id) => (await one("select status from slots where id = $1", [id])).status;
const apptStatus = async (id) => (await one("select status from appointments where id = $1", [id])).status;
const entryStatus = async (id) => (await one("select status from waiting_list_entries where id = $1", [id])).status;
const pendingOffer = (slotId) =>
  one(`select id, patient_id as "patientId" from appointment_offers where slot_id = $1 and status = 'pending'`, [slotId]);
const activeSlotsOf = async (patientId) =>
  (
    await pool.query(
      `select slot_id from appointments where patient_id = $1 and status in ('booked','confirmed') order by slot_id`,
      [patientId],
    )
  ).rows.map((r) => r.slot_id);

// Bất biến toàn hệ thống, kiểm sau các case đồng thời.
async function assertInvariants() {
  const bad = await pool.query(`
    select 'slot booked không có đúng 1 lịch' as why, s.id from slots s
      left join appointments a on a.slot_id = s.id and a.status in ('booked','confirmed')
      where s.id > 12 group by s.id
      having (s.status = 'booked') <> (count(a.id) = 1)
    union all
    select 'entry offered không khớp offer pending', w.id from waiting_list_entries w
      where (w.status = 'offered') <> exists (
        select 1 from appointment_offers o where o.waiting_entry_id = w.id and o.status = 'pending')`);
  assert.deepEqual(bad.rows, []);
}

module.exports = {
  setup, call, addSlot, addSlotIn, book, waitFor, move, wantEarlier, cancel, accept, decline, one,
  slotStatus, apptStatus, entryStatus, pendingOffer, activeSlotsOf, assertInvariants,
  pool, offerEngine, USER, STAFF,
};
