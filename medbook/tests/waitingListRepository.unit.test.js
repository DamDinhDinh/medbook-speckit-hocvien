// Unit test T05 `findBestCandidateForSlot` — mock tầng DB, không cần PostgreSQL.
// Logic lọc/xếp hạng nằm trong SQL nên ở đây kiểm "hợp đồng" (tham số, nhánh client/pool,
// kết quả trả về, các mệnh đề SQL quy định bởi business rule). Hành vi thật: xem test tích hợp.
const test = require("node:test");
const assert = require("node:assert/strict");

const poolPath = require.resolve("../src/db/pool");
const repoPath = require.resolve("../src/repositories/waitingListRepository");

const calls = { pool: [], client: [] };
let poolRows = [];
let clientRows = [];
let poolError = null;

require.cache[poolPath] = {
  id: poolPath,
  filename: poolPath,
  loaded: true,
  exports: {
    query: async (sql, params) => {
      calls.pool.push({ sql, params });
      if (poolError) throw poolError;
      return poolRows;
    },
  },
};
const { findBestCandidateForSlot } = require(repoPath);

const norm = (sql) => sql.replace(/\s+/g, " ").trim();
const fakeClient = () => ({
  query: async (sql, params) => {
    calls.client.push({ sql, params });
    return { rows: clientRows };
  },
});

test.beforeEach(() => {
  calls.pool.length = 0;
  calls.client.length = 0;
  poolRows = [];
  clientRows = [];
  poolError = null;
});

// ---- Hợp đồng hàm: tham số, nhánh thực thi, kết quả ----

test("UT-01 AC-03.1: có ứng viên -> trả hàng đầu tiên {id, patientId, preferredType}", async () => {
  poolRows = [
    { id: 7, patientId: 3, preferredType: "online" },
    { id: 8, patientId: 4, preferredType: "in_person" },
  ];
  assert.deepEqual(await findBestCandidateForSlot(10, 30), { id: 7, patientId: 3, preferredType: "online" });
});

test("UT-02 AC-03.4/WL-BR-04: không ứng viên -> trả null (không phải undefined/[])", async () => {
  assert.equal(await findBestCandidateForSlot(10, 30), null);
});

test("UT-03 WL-BR-03: truyền slotId, leadMinutes, timezone theo đúng thứ tự $1,$2,$3", async () => {
  await findBestCandidateForSlot(42, 45, { timezone: "UTC" });
  assert.deepEqual(calls.pool[0].params, [42, 45, "UTC"]);
});

test("UT-04 §10b: không truyền timezone -> mặc định Asia/Ho_Chi_Minh", async () => {
  await findBestCandidateForSlot(1, 30);
  assert.equal(calls.pool[0].params[2], "Asia/Ho_Chi_Minh");
});

test("UT-05 WL-BR-03: leadMinutes = 0 vẫn được truyền nguyên (không bị coi là falsy)", async () => {
  await findBestCandidateForSlot(1, 0);
  assert.equal(calls.pool[0].params[1], 0);
});

test("UT-19 WL-BR-03/AC-03.4: leadMinutes thiếu, âm hoặc không phải số nguyên -> TypeError, không chạm DB", async () => {
  for (const bad of [undefined, null, -1, 1.5, "30", NaN]) {
    await assert.rejects(() => findBestCandidateForSlot(1, bad), TypeError);
  }
  assert.equal(calls.pool.length, 0);
});

test("UT-06 T06: có `client` -> chạy trên client (transaction), không dùng pool, đọc `.rows`", async () => {
  clientRows = [{ id: 9, patientId: 5, preferredType: "in_person" }];
  const client = fakeClient();
  const result = await findBestCandidateForSlot(1, 30, { client });
  assert.deepEqual(result, clientRows[0]);
  assert.equal(calls.client.length, 1);
  assert.equal(calls.pool.length, 0);
});

test("UT-07 T06: client trả rỗng -> null", async () => {
  assert.equal(await findBestCandidateForSlot(1, 30, { client: fakeClient() }), null);
});

test("UT-08 không có `client` -> chạy trên pool, không đụng client", async () => {
  await findBestCandidateForSlot(1, 30);
  assert.equal(calls.pool.length, 1);
  assert.equal(calls.client.length, 0);
});

test("UT-09 lỗi DB được ném lại cho caller (không nuốt lỗi)", async () => {
  poolError = new Error("db down");
  await assert.rejects(() => findBestCandidateForSlot(1, 30), /db down/);
});

test("UT-10 chỉ đọc: SQL là một câu SELECT, không khóa/ghi", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql).toLowerCase();
  assert.match(sql, /^select /);
  assert.doesNotMatch(sql, /\b(insert|update|delete|for update|skip locked)\b/);
});

// ---- Hợp đồng SQL: mỗi mệnh đề tương ứng một business rule ----

test("UT-11 WL-BR-03: lead time tính trong DB, quy đổi múi giờ bằng $3", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql);
  assert.match(sql, /\(s\.date \+ s\.start_time\) at time zone \$3 >= now\(\) \+ \$2 \* interval '1 minute'/);
});

test("UT-12 WL-BR-04: lọc status waiting, chuyên khoa, bác sĩ nullable, khoảng ngày nullable", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql);
  assert.match(sql, /w\.specialization_id = d\.specialization_id/);
  assert.match(sql, /w\.status = 'waiting'/);
  assert.match(sql, /\(w\.doctor_id is null or w\.doctor_id = s\.doctor_id\)/);
  assert.match(sql, /\(w\.desired_date_from is null or s\.date >= w\.desired_date_from\)/);
  assert.match(sql, /\(w\.desired_date_to is null or s\.date <= w\.desired_date_to\)/);
});

test("UT-13 WL-BR-04: không lọc theo preferred_type (chỉ trả về)", async () => {
  await findBestCandidateForSlot(1, 30);
  assert.doesNotMatch(norm(calls.pool[0].sql), /where[\s\S]*w\.preferred_type\s*(=|in)/);
});

test("UT-14 AC-03.1/WL-BR-02: xếp hạng bằng CASE urgent<high<normal, rồi created_at, rồi id, limit 1", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql);
  assert.match(
    sql,
    /order by case w\.priority when 'urgent' then 1 when 'high' then 2 else 3 end asc, w\.created_at asc, w\.id asc limit 1/,
  );
  // R-2: không sắp xếp chuỗi priority trực tiếp
  assert.doesNotMatch(sql, /order by w\.priority/);
});

test("UT-15 AC-02.2/FR-004: loại declined & expired trên đúng slot+bệnh nhân, KHÔNG loại revoked", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql);
  assert.match(sql, /o\.slot_id = s\.id and o\.patient_id = w\.patient_id and o\.status in \('declined', 'expired'\)/);
  assert.doesNotMatch(sql, /'revoked'/);
});

test("UT-16 WL-BR-10/AC-02.4: loại bệnh nhân có lịch booked/confirmed trùng khoảng giờ cùng ngày", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql);
  assert.match(sql, /a\.status in \('booked', 'confirmed'\)/);
  assert.match(sql, /s2\.date = s\.date and s2\.start_time < s\.end_time and s2\.end_time > s\.start_time/);
});

test("UT-17 WL-BR-10: loại bệnh nhân có offer pending CÒN HẠN trùng khoảng giờ cùng ngày", async () => {
  await findBestCandidateForSlot(1, 30);
  const sql = norm(calls.pool[0].sql);
  assert.match(sql, /o\.status = 'pending' and o\.expires_at > now\(\)/);
  assert.match(sql, /s3\.date = s\.date and s3\.start_time < s\.end_time and s3\.end_time > s\.start_time/);
});

test("UT-18 SQL tham số hóa: slotId không bị nối chuỗi vào SQL", async () => {
  await findBestCandidateForSlot("1; drop table slots", 30);
  const { sql, params } = calls.pool[0];
  assert.doesNotMatch(sql, /drop table/);
  assert.equal(params[0], "1; drop table slots");
});
