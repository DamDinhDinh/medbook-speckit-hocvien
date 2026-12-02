# Unit Test Report — T01 + T05 (Nền dữ liệu & Chọn ứng viên)

**Feature**: `001-waiting-list` | **Ngày**: 2026-12-02
**Nguồn**: `activity1-development/development-context.md`, `coding-log.md`, `02-task-breakdown.md`

## 1. Source test

| File | Đối tượng | Số test |
| --- | --- | --- |
| `tests/waitingListRepository.unit.test.js` | T05 `findBestCandidateForSlot` | 18 (UT-01…UT-18) |
| `tests/waitlistMigration.unit.test.js` | T01 `migrate()`, `resetData()` | 9 (UT-M1…UT-M9) |

Chạy: `node --test tests/waitingListRepository.unit.test.js tests/waitlistMigration.unit.test.js` → **27/27 pass**, `eslint tests` sạch. Hai file nằm trong glob `tests/*.test.js` của `npm test`. Không cần PostgreSQL; mỗi file chạy process riêng nên mock không ảnh hưởng `api.test.js`.

## 2. Scenarios đã kiểm thử

### T05 — `findBestCandidateForSlot`

| ID | Scenario | Rule / AC | Expected | Mock |
| --- | --- | --- | --- | --- |
| UT-01 | Pool trả 2 hàng | AC-03.1 | Trả hàng đầu `{id, patientId, preferredType}` | `pool.query` |
| UT-02 | Pool trả rỗng | AC-03.4, WL-BR-04 | Trả `null` | `pool.query` |
| UT-03 | Gọi `(42, 45, {timezone:"UTC"})` | WL-BR-03 | params `[42, 45, "UTC"]` | `pool.query` |
| UT-04 | Không truyền timezone | §10b | `$3 = "Asia/Ho_Chi_Minh"` | `pool.query` |
| UT-05 | `leadMinutes = 0` | WL-BR-03 | Giữ nguyên `0` | `pool.query` |
| UT-06 | Truyền `client` | T06 (transaction) | Dùng `client.query`, đọc `.rows`, không đụng pool | `client.query` |
| UT-07 | `client` trả rỗng | T06 | `null` | `client.query` |
| UT-08 | Không có `client` | — | Dùng pool, không đụng client | cả hai |
| UT-09 | DB ném lỗi | — | Lỗi được ném lại | `pool.query` |
| UT-10 | Kiểm SQL | Chỉ đọc (coding-log §4) | `select`, không `insert/update/delete/for update` | `pool.query` |
| UT-11 | Kiểm SQL lead time | WL-BR-03, AC-03.4 | `(date+start_time) at time zone $3 >= now() + $2*interval '1 minute'` | `pool.query` |
| UT-12 | Kiểm SQL lọc | WL-BR-04 | `status='waiting'`, cùng chuyên khoa, bác sĩ null/khớp, khoảng ngày nullable | `pool.query` |
| UT-13 | Kiểm SQL | WL-BR-04 | Không lọc `preferred_type` | `pool.query` |
| UT-14 | Kiểm SQL xếp hạng | AC-03.1, WL-BR-02, R-2 | `CASE urgent=1/high=2/else 3`, `created_at`, `id`, `limit 1`; không `ORDER BY w.priority` | `pool.query` |
| UT-15 | Kiểm SQL loại trừ | AC-02.2, FR-004 | Loại `declined`/`expired` theo `slot_id`+`patient_id`; không nhắc `revoked` | `pool.query` |
| UT-16 | Kiểm SQL loại trừ | WL-BR-10, AC-02.4 | Loại lịch `booked`/`confirmed` cùng ngày, giao khoảng giờ | `pool.query` |
| UT-17 | Kiểm SQL loại trừ | WL-BR-10 | Loại offer `pending` còn hạn (`expires_at > now()`), giao khoảng giờ | `pool.query` |
| UT-18 | `slotId` chứa chuỗi tấn công | An toàn | Giá trị nằm ở `params`, không vào SQL | `pool.query` |

### T01 — migration / reset

| ID | Scenario | Rule / AC | Expected | Mock |
| --- | --- | --- | --- | --- |
| UT-M1 | Chạy `migrate()` | Idempotent | 1 lệnh DDL, mọi `create` có `if not exists` | `pool.query` |
| UT-M2 | Kiểm DDL | T01 | Có 3 bảng mới | `pool.query` |
| UT-M3 | Kiểm DDL | WL-BR-02 | `CHECK priority in (urgent, high, normal)`, default `normal` | `pool.query` |
| UT-M4 | Kiểm DDL | T01 | `CHECK` enum status của entry và offer | `pool.query` |
| UT-M5 | Kiểm DDL | WL-BR-11, AC-02.5 | `one_pending_offer_per_slot` (partial unique) | `pool.query` |
| UT-M6 | Kiểm DDL | AC-01.1 | `one_active_waiting_entry_per_patient_target` với `coalesce(doctor_id,0)` | `pool.query` |
| UT-M7 | Kiểm DDL | T01 | `CHECK desired_date_from <= desired_date_to` (cho null) | `pool.query` |
| UT-M8 | Kiểm DDL | WL-BR-14 | Không `drop`/`truncate`/đổi cột bảng cũ | `pool.query` |
| UT-M9 | `resetData()` | WL-BR-14 | `TRUNCATE` có 3 bảng mới, `restart identity cascade` | `pool.query` |

## 3. Business Rules / AC đã bao phủ

- **Bao phủ ở mức hợp đồng SQL/DDL (xác nhận mệnh đề có mặt)**: WL-BR-02, 03, 04, 10, 11, 14; AC-01.1, AC-02.2, AC-02.4 (phần chọn), AC-02.5, AC-03.1, AC-03.4; FR-004, FR-010.
- **Bao phủ hành vi thật của hàm TS/JS**: giá trị trả về (`null`/hàng đầu), truyền tham số, mặc định timezone, rẽ nhánh `client`/`pool`, lan truyền lỗi.

## 4. Dependency được mock

| Dependency | Cách mock | Lý do |
| --- | --- | --- |
| `src/db/pool` (`query`, `pool.query`, `pool.end`) | Thay `require.cache` trước khi `require` module test | Cách ly PostgreSQL, tránh đụng `TRUNCATE` của `api.test.js` (R-3) |
| `client` (đối tượng giả `{ query }`) | Truyền trực tiếp qua option | Mô phỏng transaction T06 |

Không mock đồng hồ: `now()` và phép so sánh múi giờ chạy trong DB.

## 5. Chưa kiểm thử / khó kiểm thử

1. **Hành vi thực của SQL** (logic nằm trong câu truy vấn, mock không thực thi): xếp hạng thật khi hòa `created_at`; slot còn `< leadMinutes` → `null` với giờ thật; loại `declined`/`expired` thật; trùng giờ thật; đúng múi giờ UTC vs UTC+7. UT-11…UT-17 chỉ khẳng định mệnh đề có mặt, **không** chứng minh kết quả đúng. Cần test tích hợp `tests/waitlist.test.js` (coding-log §6) — script kiểm chứng thủ công ở coding-log §5 đã pass nhưng nằm ngoài repo.
2. **Ràng buộc DB thật**: vi phạm `one_pending_offer_per_slot`, `one_active_waiting_entry_per_patient_target`, `CHECK` enum — cần PostgreSQL (T15 lo phần đồng thời `Promise.all`).
3. **Idempotent thật** khi chạy `migrate` 2 lần và 14 test cũ vẫn xanh (WL-BR-14): chỉ kiểm bằng chuỗi `if not exists`; cần chạy `npm test` có DB.
4. Test phụ thuộc định dạng chuỗi SQL (regex trên SQL đã chuẩn hóa khoảng trắng): đổi cách viết SQL (đổi alias, thứ tự điều kiện) sẽ làm đỏ test dù hành vi đúng → dễ gãy.
5. Ngoài phạm vi task: tạo offer/thông báo (T06), CRUD danh sách chờ (T04), ẩn slot (T07), đọc env `APP_TIMEZONE`/`OFFER_MIN_LEAD_MINUTES` (T02), ngưỡng từ chối liên tiếp (9.7).

## 6. Giả định / hạn chế

- Giả định đọc/ghi chỉ qua `pool.query` (module `db/pool`) và `client.query`; nếu đổi sang API khác, mock phải đổi theo.
- `slotId` không được validate trong hàm (nhận mọi giá trị); validate thuộc tầng gọi.
- Với kiểu truy vấn "logic trong SQL", unit test thuần chỉ có giá trị bảo vệ hợp đồng; độ tin cậy nghiệp vụ phải dựa vào test tích hợp ở mục 5.1.
- Chưa chạy trọn `npm test` (cần PostgreSQL); chỉ chạy riêng 2 file mới.
