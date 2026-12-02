// Unit test T01 `migrate()` + `resetData()` — mock pool, kiểm DDL gửi đi. Không cần PostgreSQL.
const test = require("node:test");
const assert = require("node:assert/strict");

const poolPath = require.resolve("../src/db/pool");
const sent = [];
require.cache[poolPath] = {
  id: poolPath,
  filename: poolPath,
  loaded: true,
  exports: { pool: { query: async (sql) => void sent.push(sql.replace(/\s+/g, " ")), end: async () => {} } },
};
const { migrate } = require("../src/db/migrate");
const { resetData } = require("../src/db/seed");

test.beforeEach(() => (sent.length = 0));

test("UT-M1 migrate gửi 1 lệnh DDL, idempotent: mọi create đều `if not exists`", async () => {
  await migrate();
  assert.equal(sent.length, 1);
  const creates = sent[0].match(/create (unique )?(table|index)( if not exists)?/g);
  assert.ok(creates.length >= 13); // 6 bảng cũ + 3 bảng mới + index
  creates.forEach((c) => assert.match(c, /if not exists/));
});

test("UT-M2 T01: tạo đủ 3 bảng mới", async () => {
  await migrate();
  for (const t of ["waiting_list_entries", "appointment_offers", "notifications"]) {
    assert.match(sent[0], new RegExp(`create table if not exists ${t} \\(`));
  }
});

test("UT-M3 WL-BR-02: CHECK priority 3 mức, mặc định normal", async () => {
  await migrate();
  assert.match(sent[0], /priority varchar\(20\) not null default 'normal' check \(priority in \('urgent', 'high', 'normal'\)\)/);
});

test("UT-M4 CHECK enum status của entry & offer", async () => {
  await migrate();
  assert.match(sent[0], /check \(status in \('waiting', 'offered', 'fulfilled', 'cancelled'\)\)/);
  assert.match(sent[0], /check \(status in \('pending', 'accepted', 'declined', 'expired', 'revoked'\)\)/);
});

test("UT-M5 WL-BR-11/AC-02.5: partial unique 1 offer pending / slot", async () => {
  await migrate();
  assert.match(sent[0], /create unique index if not exists one_pending_offer_per_slot on appointment_offers \(slot_id\) where status = 'pending'/);
});

test("UT-M6 AC-01.1: partial unique entry đang hoạt động theo (patient, chuyên khoa, coalesce(doctor,0))", async () => {
  await migrate();
  assert.match(
    sent[0],
    /one_active_waiting_entry_per_patient_target on waiting_list_entries \(patient_id, specialization_id, coalesce\(doctor_id, 0\)\) where status in \('waiting', 'offered'\)/,
  );
});

test("UT-M7 CHECK khoảng ngày: desired_date_from <= desired_date_to (cho phép null)", async () => {
  await migrate();
  assert.match(sent[0], /check \(desired_date_from is null or desired_date_to is null or desired_date_from <= desired_date_to\)/);
});

test("UT-M8 WL-BR-14: không drop/alter-drop dữ liệu cũ", async () => {
  await migrate();
  assert.doesNotMatch(sent[0], /\bdrop\b|\btruncate\b|alter table (patients|users|specializations|doctors|slots|appointments) (drop|alter column)/i);
});

test("UT-M9 resetData: TRUNCATE gồm 3 bảng mới, restart identity cascade", async () => {
  await resetData();
  assert.equal(sent.length, 1);
  for (const t of ["notifications", "appointment_offers", "waiting_list_entries"]) {
    assert.match(sent[0], new RegExp(`\\b${t}\\b`));
  }
  assert.match(sent[0], /restart identity cascade/);
});
