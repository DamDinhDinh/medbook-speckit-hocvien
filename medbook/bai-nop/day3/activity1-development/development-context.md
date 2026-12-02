# Development Context — T01 + T05: Nền dữ liệu & Chọn ứng viên

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management
**Ngày**: 2026-12-02 | **Vai trò**: Senior Full-Stack Software Engineer
**Loại tài liệu**: Task Context (chỉ truy xuất thông tin, **không** sinh mã, **không** lập kế hoạch coding)

> Quy ước: mỗi mục trình bày theo 4 cột — **(1) Thành phần / thông tin**, **(2) Liên hệ với task**, **(3) Cách dùng / tái sử dụng / thay đổi**, **(4) Căn cứ**. Nội dung chưa đủ căn cứ được gắn nhãn **`[CẦN XÁC NHẬN]`**.

---

## 0. Coding Task

| Mục | Nội dung |
| --- | --- |
| **Task ID** | `T01 + T05` (gộp thành một task workshop) |
| **Task name** | Nền dữ liệu & Chọn ứng viên — Migration 3 bảng mới, index ràng buộc, truy vấn chọn & xếp hạng ứng viên (Matching) |
| **Task objective** | (T01) Tạo `waiting_list_entries`, `appointment_offers`, `notifications` kèm `CHECK` enum, partial `UNIQUE INDEX` và index truy vấn; `resetData` thêm `TRUNCATE` 3 bảng mới; không sửa 6 bảng cũ. (T05) Một hàm repository nhận `(slotId, leadMinutes)`, trả tối đa 1 ứng viên phù hợp nhất hoặc rỗng. |
| **Related User Story** | `US-03` (chính), `US-02` (phần loại trừ người đã từ chối — AC-02.2), nền dữ liệu cho `US-01` → `US-05` |
| **Phụ thuộc task khác** | Không. Phụ thuộc T02 được bỏ bằng cách nhận `leadMinutes` làm tham số. |
| **Nguồn** | `bai-nop/day3/02-task-breakdown.md` §1 (T01, T05) và §3 |

---

## 1. Requirement, User Story và Acceptance Criteria liên quan

| # | Thông tin | Liên hệ với task | Cách dùng | Căn cứ |
| --- | --- | --- | --- | --- |
| 1.1 | **US-03** — Nhân viên y tế muốn hệ thống tự chọn ứng viên phù hợp nhất khi có slot trống, ngăn trùng lịch/tranh chấp. | Hàm matching (T05) là lõi "chọn ứng viên phù hợp nhất". | Phạm vi task chỉ gồm phần **chọn**; phần tạo offer, thông báo, tạm giữ slot thuộc T06/T07. | `day2/UserStories.md` US-03 |
| 1.2 | **AC-03.1** — Xếp hạng theo `(priority DESC, created_at ASC, id ASC)`, loại người trùng giờ, chọn ứng viên cao nhất. | Test bắt buộc: thứ tự xếp hạng và tie-break theo `id`. | Viết test tích hợp: nhiều entry khác priority / `created_at` / cùng `created_at` → kiểm tra ứng viên trả về. Phần "tạo offer `pending`, tạm giữ, thông báo" **ngoài phạm vi**. | `day2/AcceptanceCriteria.md` AC-03.1 |
| 1.3 | **AC-03.4** — Slot còn `< 30` phút (hoặc đã qua giờ) thì không kích hoạt điều phối. | Hàm phải trả rỗng khi slot bắt đầu sớm hơn `now() + leadMinutes`. | Test: slot trong quá khứ / còn dưới `leadMinutes` → không có ứng viên. | AC-03.4; `WL-BR-03`; `data-model.md` §4.1 |
| 1.4 | **AC-02.2** (phần "không mời lại đúng slot") — người đã `declined` không được đề xuất lại slot đó. | Điều kiện loại trừ trong truy vấn. Spec mở rộng cho cả `expired`. | Test: bệnh nhân có offer `declined` hoặc `expired` trên đúng `slot_id` → bị bỏ qua; vẫn được xét cho slot khác. | AC-02.2; `spec.md` FR-004; Clarification 2026-12-02 (`spec.md` dòng 27) |
| 1.5 | **AC-02.4** (phần chọn) / **FR-010** — loại ứng viên có lịch `booked`/`confirmed` hoặc offer `pending` còn hạn trùng giờ. | Điều kiện loại trừ trong truy vấn. Phần kiểm tra lại lúc accept thuộc T09. | Test: entry của bệnh nhân có lịch/offer trùng giờ bị bỏ qua, người kế tiếp được chọn. | `spec.md` FR-010; `WL-BR-10` |
| 1.6 | **AC-02.5** / **FR-011** — tối đa 1 offer `pending` trên một slot, nhờ `UNIQUE INDEX`. | T01 tạo `one_pending_offer_per_slot` làm chốt chặn DB. | Test: chèn 2 offer `pending` cùng `slot_id` → lần 2 lỗi vi phạm unique. | AC-02.5; `WL-BR-11`; Constitution V |
| 1.7 | **AC-01.1** (tiền điều kiện) — chưa có yêu cầu chờ đang hoạt động cho cùng chuyên khoa/bác sĩ. | T01 tạo `one_active_waiting_entry_per_patient_target`. | Test: 2 entry `waiting`/`offered` cùng `(patient_id, specialization_id, coalesce(doctor_id,0))` → lần 2 lỗi. Phần trả `201`/lỗi tiếng Việt thuộc T04. | AC-01.1; `data-model.md` §2.1 |
| 1.8 | **FR-004** — lọc `status = 'waiting'` (không xét entry đang `offered`), khớp khoảng ngày, **không lọc `preferred_type`**. | Định nghĩa chính xác tập ứng viên. | Áp dụng nguyên văn làm điều kiện truy vấn và test. | `spec.md` FR-004 |
| 1.9 | **FR-014** — giữ 16 endpoint cũ và 14 test cũ xanh. | Task sửa `migrate.js` và `seed.js` (dùng chung với test cũ). | Chạy `npm test`, 14 test cũ phải xanh. | `WL-BR-14`; Constitution I |

---

## 2. Business Rules cần hiện thực

| # | Rule | Liên hệ với task | Cách hiện thực trong phạm vi task | Căn cứ |
| --- | --- | --- | --- | --- |
| 2.1 | **WL-BR-03** — chỉ điều phối khi giờ bắt đầu slot còn `>= 30` phút. | Điều kiện thời gian trong truy vấn T05. | So sánh `(s.date + s.start_time)` với `now() + leadMinutes` **trong DB**; `leadMinutes` là tham số. Phần "chỉ kích hoạt khi hủy lịch / mở lại slot" thuộc T08, **không** thuộc task này. Quy đổi múi giờ: xem 9.1. | `BusinessRules.md`; `data-model.md` §4.1; `spec.md` FR-003 |
| 2.2 | **WL-BR-04** — khớp chuyên khoa (và bác sĩ nếu chỉ định); xếp `(priority DESC, created_at ASC, id ASC)`. | Lõi của T05. | Điều kiện: `w.status = 'waiting'`; `w.specialization_id = d.specialization_id`; `(w.doctor_id is null or w.doctor_id = s.doctor_id)`; `desired_date_from/to` nullable. Thứ tự: `case w.priority when 'urgent' then 1 when 'high' then 2 else 3 end asc, w.created_at asc, w.id asc limit 1`. | `data-model.md` §4.2–4.3; `spec.md` FR-004 |
| 2.3 | **WL-BR-10** — bỏ qua ứng viên có lịch hoạt động trùng giờ. | Điều kiện loại trừ trong T05. | `not exists` lịch `appointments.status in ('booked','confirmed')` hoặc `appointment_offers.status = 'pending' and expires_at > now()` của cùng `patient_id`, trên slot cùng `date` và giao khoảng (`start_time < target.end_time and end_time > target.start_time`). | `data-model.md` §4.2; `spec.md` FR-010; `research.md` dòng 113 |
| 2.4 | **Loại trừ `declined`/`expired` trên đúng slot** (thuộc WL-BR-04/WL-BR-07). | Điều kiện loại trừ trong T05. | `not exists` `appointment_offers` cùng `slot_id`, cùng `patient_id`, `status in ('declined','expired')`. Không loại `revoked`. | `data-model.md` §4.2; `spec.md` FR-004; `research.md` dòng 112; `day2/03-requirement-review-notes.md` C-04 (thống nhất chặn cả `declined` và `expired`) |
| 2.5 | **WL-BR-11** — tối đa 1 offer `pending`/slot, chốt bằng `UNIQUE INDEX`. | T01 tạo index. | `one_pending_offer_per_slot` (partial, `where status = 'pending'`). | `data-model.md` §2.2; Constitution V |
| 2.6 | **WL-BR-02** — 3 mức `urgent > high > normal`. | T01 tạo `CHECK` enum; T05 dùng thứ tự này. | `check (priority in ('urgent','high','normal'))`, mặc định `'normal'`. Phần kiểm soát ai được gán thuộc T04. | `BusinessRules.md` WL-BR-02; `data-model.md` §2.1 |
| 2.7 | **WL-BR-14** — bảo toàn hệ thống cũ. | Không sửa cột/`CHECK` của 6 bảng cũ. | Chỉ thêm bảng/index mới; `resetData` chỉ thêm tên bảng mới vào `TRUNCATE`. | Constitution I; `data-model.md` §3 |

---

## 3. Module, màn hình hoặc UI component liên quan

| # | Thành phần | Liên hệ | Cách dùng | Căn cứ |
| --- | --- | --- | --- | --- |
| 3.1 | **Không có** màn hình / UI component. | Task không có UI, không có route mới. | Không chạm `public/`. UI thuộc T13, T14. | `02-task-breakdown.md` §3 lý do 5 |
| 3.2 | Module **Database** (`src/db/`) và **Repository** (`src/repositories/`). | Hai module duy nhất bị thay đổi. | Xem mục 4 và 6. | `02-task-breakdown.md` T01, T05 |

---

## 4. Service, API hoặc utility có thể tái sử dụng hoặc cần thay đổi

| # | Thành phần | Liên hệ | Cách dùng / thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.1 | `src/db/pool.js` — `query(sql, params)`, `getClient()`, `pool`. | Kết nối DB cho repository mới. | **Tái sử dụng** nguyên trạng. Repository hiện có dùng `query()` cho đọc độc lập và `client.query()` cho thao tác trong transaction (`findForUpdate(client, …)`). Hàm T05 dùng dạng nào: xem 9.3. | `pool.js`; `slotRepository.js`, `appointmentRepository.js` |
| 4.2 | `src/db/migrate.js` — `migrate()` một khối `pool.query` với `create … if not exists`. | **Thay đổi**: thêm 3 bảng + index. | Thêm DDL theo `data-model.md` §2 vào cùng mẫu idempotent `if not exists`. Không sửa các câu DDL cũ. | ADR-005; `data-model.md` §2 |
| 4.3 | `src/db/seed.js` — `resetData()` (`truncate … restart identity cascade`). | **Thay đổi**: thêm 3 bảng mới. | Thêm `waiting_list_entries`, `appointment_offers`, `notifications` vào danh sách `truncate`. Không thêm dữ liệu seed cho 3 bảng (không có yêu cầu). | `02-task-breakdown.md` T01; ADR-005 §"Chế độ xóa sạch" |
| 4.4 | `server.js` — `migrateAndSeed({ reset })`, `app`, `pool` (export cho test). | Test mới dùng lại cơ chế reset như `tests/api.test.js`. | **Tái sử dụng**, không sửa. | `tests/api.test.js` dòng 3, 27–45 |
| 4.5 | `src/repositories/waitingListRepository.js` **[MỚI]**. | Chứa hàm matching T05. | Tạo file mới, chỉ gồm SQL tham số hóa. CRUD của file này thuộc T04, **không** làm trong task. | `plan.md` dòng 84; blueprint dòng 91 |
| 4.6 | `slotRepository.slotSelect`, `appointmentRepository.appointmentSelect`. | Mẫu gom SELECT dùng chung. | Chỉ tham khảo quy ước; hàm matching không cần trả DTO chi tiết slot. | ADR-001 quy ước 3 |
| 4.7 | **API**: không có endpoint mới, không đổi endpoint cũ. | — | — | `02-task-breakdown.md` §3 lý do 5; `WL-BR-14` |
| 4.8 | Service / `offerEngine`: **không** thay đổi trong task. | Hàm T05 sẽ được `offerEngine.onSlotBecameAvailable` (T06) gọi sau này. | Chỉ cần giao diện hàm đủ cho T06 dùng (xem 9.2, 9.3). | `02-task-breakdown.md` T06; `day2/Activity2-…md` §4.2 bước 5 |
| 4.9 | **Không có** hàm kiểm tra trùng giờ của bệnh nhân để tái sử dụng. Luồng đặt lịch hiện tại (`POST /api/appointments`) không chặn trùng giờ. | Điều kiện WL-BR-10 trong T05. | Logic loại ứng viên trùng giờ là **luật mới**, viết mới trong truy vấn T05. Không giả định có helper sẵn. Không đổi hành vi `POST /api/appointments` (ngoài phạm vi). | `day2/02-ai-errors-log.md` ERR-01; `day2/RequirementReview.md` R-02; `08-khoang-trong.md` HT-GAP-03 |

---

## 5. Data entity, DTO và trạng thái dữ liệu liên quan

### 5.1. Bảng mới (T01)

| Bảng | Cột / ràng buộc chính | Liên hệ | Căn cứ |
| --- | --- | --- | --- |
| `waiting_list_entries` | `id serial pk`; `patient_id` → `patients`; `specialization_id` → `specializations` (not null); `doctor_id` → `doctors` (null); `preferred_type` `in_person`/`online` (mặc định `in_person`); `desired_date_from`, `desired_date_to` (date, null); `priority` `urgent`/`high`/`normal` (mặc định `normal`); `priority_reason`; `priority_updated_by` → `users`; `priority_updated_at`; `status` `waiting`/`offered`/`fulfilled`/`cancelled` (mặc định `waiting`); `created_by_user_id` → `users` (not null); `created_at`, `updated_at` (`timestamptz default now()`). `CHECK (desired_date_from is null or desired_date_to is null or desired_date_from <= desired_date_to)`. | Nguồn ứng viên của T05. | `data-model.md` §2.1 |
| `appointment_offers` | `id`; `slot_id` → `slots`; `waiting_entry_id` → `waiting_list_entries`; `patient_id` → `patients`; `appointment_id` → `appointments` (null); `status` `pending`/`accepted`/`declined`/`expired`/`revoked` (mặc định `pending`); `expires_at timestamptz not null`; `responded_at`; `created_at`. | T05 đọc để loại trừ `declined`/`expired` và offer `pending` trùng giờ. | `data-model.md` §2.2 |
| `notifications` | `id`; `user_id` → `users`; `event_type varchar(50)`; `title varchar(200)`; `message text`; `related_entity_type`, `related_entity_id`; `is_read` (mặc định false); `read_at`; `created_at`. | Chỉ tạo bảng; logic thuộc T03. | `data-model.md` §2.3 |

### 5.2. Index (T01)

| Index | Định nghĩa | Mục đích | Căn cứ |
| --- | --- | --- | --- |
| `one_active_waiting_entry_per_patient_target` | unique `(patient_id, specialization_id, coalesce(doctor_id, 0)) where status in ('waiting','offered')` | Chống trùng yêu cầu chờ đang mở | `data-model.md` §2.1 |
| `idx_waiting_list_matching` | `(specialization_id, status, created_at, id)` | Phục vụ truy vấn T05 | `data-model.md` §2.1 |
| `one_pending_offer_per_slot` | unique `(slot_id) where status = 'pending'` | Tối đa 1 offer `pending`/slot | `data-model.md` §2.2; `WL-BR-11` |
| `idx_appointment_offers_slot_patient` | `(slot_id, patient_id, status)` | Phục vụ loại trừ `declined`/`expired` trong T05 | `data-model.md` §2.2 |
| `idx_appointment_offers_pending_expires` | `(expires_at) where status = 'pending'` | Sweeper (T11) | `data-model.md` §2.2 |
| `idx_appointment_offers_patient_status` | `(patient_id, status, expires_at)` | `GET /api/my-offers` (T12) | `data-model.md` §2.2 |
| `idx_notifications_user_created` | `(user_id, is_read, created_at desc)` | Hộp thông báo (T03) | `data-model.md` §2.3 |

### 5.3. Bảng hiện có mà T05 đọc (không sửa)

| Bảng | Cột dùng | Ghi chú | Căn cứ |
| --- | --- | --- | --- |
| `slots` | `id`, `doctor_id`, `date` (date), `start_time`, `end_time` (time, không múi giờ), `status` | Thời gian lưu theo giờ địa phương phòng khám, không kèm múi giờ. | `migrate.js`; `RequirementReview.md` R-03 |
| `doctors` | `id`, `specialization_id` | Nối slot → chuyên khoa. | `migrate.js`; `data-model.md` §4.2 |
| `appointments` | `patient_id`, `slot_id`, `status` | Kiểm tra trùng giờ (`booked`/`confirmed`). | `data-model.md` §4.2 |

### 5.4. Trạng thái dữ liệu liên quan

| Trạng thái | Vai trò trong T05 | Căn cứ |
| --- | --- | --- |
| `waiting_list_entries.status = 'waiting'` | Chỉ entry này là ứng viên; `offered`/`fulfilled`/`cancelled` bị loại. Enum của entry **không có** `'expired'` (`expired` chỉ thuộc `appointment_offers`). | FR-004; `day2/03-requirement-review-notes.md` C-03, G-03 |
| `appointment_offers.status in ('declined','expired')` cùng `slot_id` | Loại bệnh nhân khỏi slot đó. | FR-004 |
| `appointment_offers.status = 'pending' and expires_at > now()` | Tính là xung đột lịch nếu trùng giờ. | FR-010 |
| `appointments.status in ('booked','confirmed')` | Tính là xung đột lịch nếu trùng giờ. | FR-010 |

### 5.5. DTO đầu ra của hàm T05

| Thông tin | Trạng thái |
| --- | --- |
| Đầu vào | `(slotId, leadMinutes)` — `02-task-breakdown.md` §3. |
| Đầu ra | "Tối đa 1 ứng viên hoặc rỗng" — `02-task-breakdown.md` §3. **Tập trường trả về chưa được đặc tả** → `[CẦN XÁC NHẬN]` (xem 9.2). |
| Tên hàm | Chưa được đặc tả → `[CẦN XÁC NHẬN]` (xem 9.2). |

---

## 6. Source code hoặc file hiện có cần xem xét

| # | File | Liên hệ | Hành động | Căn cứ |
| --- | --- | --- | --- | --- |
| 6.1 | `medbook/src/db/migrate.js` | Nơi thêm DDL. | Sửa — thêm vào khối hiện có. | T01 |
| 6.2 | `medbook/src/db/seed.js` (`resetData`, dòng 3–14) | `TRUNCATE` chung cho test. | Sửa — thêm 3 tên bảng. | T01 |
| 6.3 | `medbook/src/repositories/waitingListRepository.js` | Hàm matching. | Tạo mới. | T05; `plan.md` dòng 84 |
| 6.4 | `medbook/tests/waitlist.test.js` | Test tích hợp của task. | Tạo mới. | `02-task-breakdown.md` §1 "Quy ước kiểm thử", §3 |
| 6.5 | `medbook/tests/api.test.js` | 14 test cũ; mẫu `before`/`beforeEach`/`after`, `migrateAndSeed({ reset: true })`. | Chỉ đọc và chạy, **không sửa**. | Constitution I; T15 |
| 6.6 | `medbook/src/repositories/slotRepository.js`, `appointmentRepository.js` | Mẫu code repository (SQL tham số, alias `camelCase`, `client` cho transaction). | Chỉ tham khảo. | ADR-001 |
| 6.7 | `medbook/server.js` | Export `migrateAndSeed`, `app`, `pool` cho test. | Chỉ đọc. | `tests/api.test.js` dòng 3 |
| 6.8 | `medbook/specs/001-waiting-list/data-model.md` §2, §4 | DDL và SQL tham chiếu. | Nguồn chính để đối chiếu code. | — |

---

## 7. Coding conventions và technical constraints

| # | Quy ước / ràng buộc | Liên hệ | Cách áp dụng | Căn cứ |
| --- | --- | --- | --- | --- |
| 7.1 | SQL thuần, tham số hóa `$1, $2, …`, không nối chuỗi giá trị, không ORM / query builder. | Toàn bộ SQL T05. | `slotId`, `leadMinutes` truyền qua tham số (ví dụ dạng `$2 * interval '1 minute'`). | Constitution IV; ADR-001 |
| 7.2 | Repository chỉ chứa SQL, không luật nghiệp vụ, không quyết định mã HTTP. | Hàm T05. | Hàm chỉ trả dòng hoặc `null`; không ném lỗi nghiệp vụ. | Constitution III |
| 7.3 | Đổi tên cột sang `camelCase` bằng `AS "..."` trong SQL. | DTO đầu ra. | Áp dụng cho cột trả về. | ADR-001 quy ước 2 |
| 7.4 | Migrate idempotent (`if not exists`), chạy lại nhiều lần không lỗi. | DDL T01. | `create table if not exists`, `create [unique] index if not exists`. | ADR-005; Constitution "Khởi tạo idempotent" |
| 7.5 | `UNIQUE INDEX` làm lớp phòng thủ cuối cho ràng buộc sống còn. | T01. | Hai partial unique index ở 5.2. | Constitution V |
| 7.6 | Chỉ dùng `express` + `pg`; không thêm dependency runtime. | Toàn task. | Test dùng `node:test`, `node:assert/strict`. | Constitution II; `package.json` |
| 7.7 | Test viết từ AC, không đọc code rồi mô tả lại; luồng chạm `UNIQUE INDEX` cần test đồng thời. | `tests/waitlist.test.js`. | Mỗi test trỏ về AC/BR. Test đồng thời đầy đủ thuộc T15. Mức tối thiểu trong task: test vi phạm unique (xem 9.6). | Constitution VIII |
| 7.8 | ESLint: `semi: always`, `no-unused-vars` (cho phép `_` prefix), CommonJS. | File mới. | Theo `.eslintrc.json`; `npm run lint`. | `.eslintrc.json` |
| 7.9 | Stack cố định: Node.js 20, PostgreSQL 16. | Cú pháp SQL / API Node. | Dùng tính năng có trong PG 16, Node 20. | Constitution "Ràng buộc kỹ thuật bổ sung" |
| 7.10 | Mọi so sánh thời gian chạy trong DB bằng `now()`. | Điều kiện lead time, offer còn hạn. | Không tính giờ ở Node. | `02-task-breakdown.md` T02 |
| 7.11 | Không thêm cột hình thức khám vào `slots` (`slots` dùng chung cho `in_person`/`online`). | Tránh AI tự chế `slots.type` khi viết migration/matching. | `preferred_type` chỉ lưu trên `waiting_list_entries`, không dùng để lọc slot. | `day2/02-ai-errors-log.md` ERR-05; `day2/RequirementReview.md` R-08; `03-requirement-review-notes.md` G-02 |

---

## 8. Dependencies và technical risks

### 8.1. Dependencies

| # | Dependency | Liên hệ | Căn cứ |
| --- | --- | --- | --- |
| D-1 | PostgreSQL bài tập qua `DATABASE_URL` (mặc định `postgres://medbook:medbook@localhost:55432/medbook`). | Chạy migrate và test. | `pool.js`; `02-task-breakdown.md` §3 lý do 1 |
| D-2 | Không phụ thuộc task khác. T02 (config/timezone) bị tách bằng tham số `leadMinutes`. | Task tự triển khai được. | `02-task-breakdown.md` §3 |
| D-3 | Task bị phụ thuộc bởi T03, T04, T06, T07 (trực tiếp) và T08–T12 (gián tiếp). | Giao diện hàm T05 ảnh hưởng T06. | `02-task-breakdown.md` §2 |

### 8.2. Technical risks

| # | Rủi ro | Liên hệ | Hướng xử lý trong phạm vi | Căn cứ |
| --- | --- | --- | --- | --- |
| R-1 | **Múi giờ UTC vs UTC+7**: `slots.date + start_time` không mang múi giờ, DB/Node chạy UTC → lead time lệch 7 giờ. | Điều kiện AC-03.4. | Quy đổi theo `Asia/Ho_Chi_Minh` khi so với `now()`. Cách đưa giá trị múi giờ vào hàm: `[CẦN XÁC NHẬN]` (9.1). Test cần dựng slot cách `now()` ở mức phút theo giờ địa phương. | `RequirementReview.md` R-03; `03-requirement-review-notes.md` G-01; FR-003 |
| R-2 | **Sắp xếp `priority` sai**: `priority` là `varchar`; `ORDER BY priority DESC` theo chữ cái cho `urgent > normal > high` — sai. | AC-03.1. | Dùng biểu thức `case` như `data-model.md` §4.3, không dùng `DESC` trên chuỗi. | `data-model.md` §4.3 |
| R-3 | **Test chạy song song giữa file**: `npm test` = `node --test tests/*.test.js`; Node test runner mặc định chạy các file song song, cả `api.test.js` và `waitlist.test.js` đều `TRUNCATE` cùng DB → test chập chờn, có thể làm đỏ 14 test cũ. | `WL-BR-14`. | `[CẦN XÁC NHẬN]` (9.5). | `package.json`; `tests/api.test.js` dòng 34–36 |
| R-4 | **Hồi quy 14 test cũ** do `resetData` hoặc migrate lỗi. | `WL-BR-14`. | Chỉ thêm, không sửa DDL cũ; chạy `npm test`. | Constitution I |
| R-5 | **Dữ liệu seed có slot ở quá khứ trong ngày** (`current_date` 08:00…). | Test matching phụ thuộc giờ chạy. | Test tự tạo slot với ngày/giờ tương đối so với `now()`, không dựa vào slot seed. | `seed.js` dòng 79–91 |
| R-6 | **Slot chồng giờ có sẵn / dữ liệu slot không được validate** → phép giao khoảng giờ có thể cho kết quả lạ. | Điều kiện WL-BR-10. | Ghi nhận; không xử lý trong task (ngoài phạm vi). | `08-khoang-trong.md` HT-GAP-05; `09-truy-vet.md` dòng 85 |
| R-7 | **Đọc không khóa**: hàm T05 chỉ đọc; hai lần kích hoạt đồng thời có thể chọn cùng ứng viên/slot. | Ảnh hưởng T06. | Chốt chặn bằng `one_pending_offer_per_slot` (T01); xử lý vi phạm thuộc T06. | `02-task-breakdown.md` T06; blueprint dòng 162 |
| R-8 | **Lệch tài liệu về thứ tự xếp hạng**: (a) `BusinessRules.md` và `Activity2-…md` §4.1, §4.2 bước 5 ghi `priority DESC`, còn `data-model.md` ghi biểu thức `case`. Ý nghĩa nghiệp vụ giống nhau (`urgent > high > normal`). (b) Bản nháp cũ đề xuất "khớp đúng bác sĩ trước chuyên khoa → FIFO" đã bị thay bởi quyết định Q3. | AC-03.1. | Bám `data-model.md` §4.3 và `spec.md` FR-004. Không ưu tiên entry chỉ định bác sĩ hơn entry "bất kỳ bác sĩ". | Constitution VII; `day2/01-clarification-questions.md` Câu 3 (phương án mặc định, đã thay); `BusinessRules.md` Q3; `03-requirement-review-notes.md` C-01 |

---

## 9. Assumptions, thông tin còn thiếu và câu hỏi cần Human xác nhận

| # | Nội dung | Vì sao quan trọng | Ai trả lời | Trạng thái |
| --- | --- | --- | --- | --- |
| 9.1 | **Cách cấp múi giờ cho truy vấn T05**: `APP_TIMEZONE` được đọc ở T02. Task này chỉ tách `leadMinutes` thành tham số, **không nói** múi giờ được truyền vào (tham số), viết cố định `'Asia/Ho_Chi_Minh'` trong SQL, hay đặt `timezone` ở phiên DB. Thiết kế day2 chỉ chốt "cấu hình qua env `APP_TIMEZONE`" (`Activity2-…md` §3.3, §5.1 rủi ro 5), không nói cơ chế đưa vào SQL. | Quyết định chữ ký hàm và cách test AC-03.4; sai thì lệch 7 giờ (R-1). | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.2 | **Tên hàm và tập trường trả về** của hàm matching. Tài liệu chỉ nói "trả tối đa 1 ứng viên hoặc rỗng". T06 cần ít nhất `waiting_entry_id` (để "khóa entry, chuyển `waiting → offered`" — `Activity2-…md` §4.2 bước 6a) và `patient_id` để tạo offer; chưa rõ có trả `preferred_type`, `user_id` của bệnh nhân (để thông báo — `notifications.user_id` → `users`) hay không. | Giao diện giữa T05 và T06. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.3 | **Hàm nhận `client` hay dùng `query()` của pool?** T06 mô tả "trong transaction riêng, gọi T05", nhưng §3 ghi chữ ký `(slotId, leadMinutes)` và "chỉ đọc, không giữ lock". | Ảnh hưởng việc T06 có gọi trong cùng transaction được không. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.4 | **Kiểm tra slot `available` / chưa có offer `pending`**: `Activity2-…md` §4.2 bước 4 đặt hai kiểm tra này ở `offerEngine` (T06), qua `slotRepository`/`offerRepository`. `data-model.md` §4.2 cũng không đưa vào điều kiện ứng viên. | Tránh tự đặt điều kiện mới (Constitution VI). | — | Đã có căn cứ: **không** đưa vào truy vấn T05. |
| 9.4b | **Lead time nằm ở đâu?** `Activity2-…md` §4.2 đặt kiểm tra lead time `>= 30` phút ở **bước 4 (`offerEngine`)**, bước 5 (truy vấn `waitingListRepository`) không có lead time. Ngược lại, `data-model.md` §4.1 và `02-task-breakdown.md` T05 đặt nó trong hàm matching (`leadMinutes` là tham số). | Quyết định AC-03.4 được test ở T05 hay T06. | Tech Lead | `[CẦN XÁC NHẬN]` — task breakdown (mới hơn) đang giao cho T05. |
| 9.5 | **Chạy test tuần tự**: cần thêm cờ chạy tuần tự (ví dụ `--test-concurrency=1` trong script `test` của `package.json`) hay gộp chiến lược khác để `waitlist.test.js` không đụng `api.test.js`? Sửa `package.json` chưa nằm trong phạm vi T01/T05. | R-3; giữ 14 test cũ xanh ổn định. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.6 | **Mức test đồng thời trong task**: Constitution VIII yêu cầu luồng chạm `UNIQUE INDEX` có test đồng thời; `02-task-breakdown.md` giao test `Promise.all` cho T15. Task này có cần test chèn đồng thời 2 offer `pending` / 2 entry trùng mục tiêu hay chỉ test chèn tuần tự? | Tiêu chí hoàn thành task. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.7 | **Ngưỡng từ chối / hết hạn liên tiếp** (README Day 2, câu hỏi mở 3): entry có bị loại khỏi matching sau `N` lần không? | Có thể thêm điều kiện lọc vào T05. | Product Owner | Câu hỏi mở. Trong task **không** áp ngưỡng nào. |
| 9.8 | **Phạm vi so sánh giao khoảng giờ**: so sánh `start_time < target.end_time and end_time > target.start_time` trên slot **cùng ngày**; không xét lịch qua nửa đêm. | Chỉ là cách đọc tài liệu, không phải luật mới. | — | Theo `data-model.md` §4.2, không cần xác nhận thêm. |
| 9.9 | **Không lọc `preferred_type`** khi matching. | Tránh loại nhầm ứng viên. | — | Đã chốt ở FR-004. |
| 9.11 | **Tên file test**: `04-architecture-blueprint.md` §2.2 ghi `tests/waiting-list.test.js`, còn `02-task-breakdown.md` ghi `tests/waitlist.test.js`. | Các task T03–T15 cùng ghi vào một file; lệch tên sẽ tạo hai file. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.10 | **Loại trừ theo `patient_id`, không theo `waiting_entry_id`** khi kiểm tra `declined`/`expired` trên cùng slot. | Bệnh nhân có nhiều entry (khác bác sĩ) vẫn bị loại khỏi slot đã từ chối. | — | Đã chốt ở `data-model.md` §4.2 ("bệnh nhân chưa từng có …"). |

---

## 10. Ngoài phạm vi task (để tránh lấn sang task khác)

- Đọc / validate biến môi trường (`OFFER_*`, `APP_TIMEZONE`) — T02.
- Tạo offer, chuyển entry sang `offered`, thông báo, xử lý vi phạm `one_pending_offer_per_slot` — T06.
- Ẩn slot có offer `pending` khỏi `listAvailable` / chặn `bookAppointment` — T07.
- Hook kích hoạt sau hủy lịch / mở slot — T08.
- CRUD danh sách chờ, phân quyền `priority`, lỗi `400/403/404` — T04.
- Kiểm tra trùng giờ lần hai lúc chấp nhận — T09.
- Test đồng thời đầy đủ và bảng truy vết AC → test — T15.

---

## 10b. Quyết định Human (2026-12-02) trước khi code

| Câu hỏi | Quyết định |
| --- | --- |
| 9.1 Múi giờ | Truyền bằng tham số SQL, mặc định `Asia/Ho_Chi_Minh`; T02 sau này truyền `APP_TIMEZONE`. |
| 9.4b Lead time | Đặt trong hàm T05 (`leadMinutes` là tham số), theo `02-task-breakdown.md` và `data-model.md` §4.1. |
| 9.5, 9.6, 9.11 Test | Repo không theo TDD: code trước, viết test theo AC sau. Tên file test và cách chạy test chốt ở bước viết test. |
| 9.2, 9.3 (mặc định kỹ thuật) | Hàm `findBestCandidateForSlot(slotId, leadMinutes, { client, timezone })`, trả `{ id, patientId, preferredType }` hoặc `null`; `client` tùy chọn để T06 gọi trong transaction. |

---

## 11. Đối chiếu thiết kế `bai-nop/day2`

| File day2 | Nội dung liên quan T01 + T05 | Đã phản ánh ở mục |
| --- | --- | --- |
| `04-architecture-blueprint.md` | Sửa `migrate.js`, `seed.js`; thêm `waitingListRepository.js`; rủi ro 6 (đề xuất lặp, trùng lịch); tên file test | 4.2, 4.3, 4.5, 2.3, 2.4, 9.11 |
| `Activity2-Architecture-and-System-Design.md` | §4.2 bước 4–6a (phân vai engine / repository), §4.3 entity, §5.1 rủi ro 5 (múi giờ) | 4.8, 5.1, 9.1, 9.2, 9.4, 9.4b, R-8 |
| `BusinessRules.md` | WL-BR-02, 03, 04, 10, 11, 14; Q3, Q5, Q6 | 2.x, R-8 |
| `AcceptanceCriteria.md` | AC-01.1, AC-02.2, AC-02.4, AC-02.5, AC-03.1, AC-03.4 | 1.x |
| `UserStories.md` | US-03 (chính), US-01 | 0, 1.1 |
| `03-requirement-review-notes.md` | C-01, C-03, C-04, G-01, G-02, G-03 | 2.4, 5.4, 7.11, R-1, R-8 |
| `02-ai-errors-log.md` | ERR-01 (không có kiểm tra trùng giờ sẵn), ERR-02 (múi giờ), ERR-05 (không thêm `slots.type`) | 4.9, R-1, 7.11 |
| `RequirementReview.md` | R-02, R-03, R-06 (không giới hạn số entry khác mục tiêu, chặn trùng mục tiêu bằng index), R-08 | 4.9, R-1, 5.2, 7.11 |
| `01-clarification-questions.md` | Câu 3 (phương án xếp hạng cũ, đã thay) | R-8 |
| `README.md` §2 | Câu hỏi mở 3 (ngưỡng từ chối/hết hạn) | 9.7 |
| `BusinessProblem.md`, `PrioritizedBacklog.md` | Không có chi tiết kỹ thuật riêng cho T01/T05 ngoài nội dung đã có ở các file trên | — |
