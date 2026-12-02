# Coding Log — T01 + T05: Nền dữ liệu & Chọn ứng viên

**Feature**: `001-waiting-list` | **Ngày**: 2026-12-02
**Nguồn**: `development-context.md` (gồm §10b Quyết định Human), `02-task-breakdown.md` §3

## 1. Coding task đã thực hiện

- **T01** — Migration 3 bảng mới (`waiting_list_entries`, `appointment_offers`, `notifications`), `CHECK` enum, 2 partial `UNIQUE INDEX`, các index truy vấn; `resetData` thêm `TRUNCATE` 3 bảng mới.
- **T05** — Hàm `findBestCandidateForSlot(slotId, leadMinutes, { client, timezone })` trả `{ id, patientId, preferredType }` hoặc `null`.

## 2. File / thành phần đã thay đổi

| File | Thay đổi |
| --- | --- |
| `src/db/migrate.js` | Sửa: thêm DDL 3 bảng + 7 index, idempotent (`if not exists`). Không sửa DDL của 6 bảng cũ. |
| `src/db/seed.js` | Sửa: `resetData` thêm `notifications`, `appointment_offers`, `waiting_list_entries` vào `truncate`. Không seed dữ liệu mới. |
| `src/repositories/waitingListRepository.js` | **Mới**: `findBestCandidateForSlot`. |

Không đụng `public/`, route, service, `package.json`, 14 test cũ.

## 3. Business Rules đã hiện thực

| Rule | Hiện thực |
| --- | --- |
| WL-BR-02 | `CHECK priority in ('urgent','high','normal')`, mặc định `normal`; xếp hạng bằng `case` (không `ORDER BY priority DESC` trên chuỗi). |
| WL-BR-03 | `(s.date + s.start_time) at time zone $3 >= now() + $2 * interval '1 minute'`, tính trong DB. |
| WL-BR-04 | Lọc `status='waiting'`, chuyên khoa, bác sĩ (nếu chỉ định), khoảng ngày nullable; xếp `(priority, created_at, id)`; `limit 1`. Không lọc `preferred_type`. |
| WL-BR-10 | `not exists` lịch `booked`/`confirmed` hoặc offer `pending` còn hạn của cùng bệnh nhân, cùng ngày, giao khoảng giờ. |
| AC-02.2 / FR-004 | `not exists` offer `declined`/`expired` cùng `slot_id` + `patient_id` (không loại `revoked`). |
| WL-BR-11 | `one_pending_offer_per_slot` (partial unique). |
| AC-01.1 | `one_active_waiting_entry_per_patient_target` (partial unique, `coalesce(doctor_id,0)`). |
| WL-BR-14 | Chỉ thêm bảng/index; `npm test` 14/14 xanh, `npm run lint` sạch. |

## 4. Giả định / quyết định áp dụng

- Theo §10b: múi giờ truyền bằng tham số, mặc định `Asia/Ho_Chi_Minh` (T02 sau này truyền `APP_TIMEZONE`); lead time nằm trong hàm T05; `client` tùy chọn để T06 gọi trong transaction.
- Hàm chỉ đọc, không khóa; không kiểm tra `slots.status`/offer `pending` trên chính slot (thuộc T06, mục 9.4).
- Không áp ngưỡng từ chối/hết hạn liên tiếp (9.7, câu hỏi mở).

## 5. Kiểm chứng đã làm

Script tạm (ngoài repo) chạy với DB bài tập, tất cả pass: migrate 2 lần không lỗi; xếp hạng urgent > high > normal; hòa `created_at` theo `id`; slot còn `< leadMinutes` → `null`; bỏ qua `declined`/`expired` đúng slot (slot khác vẫn xét); bỏ qua lịch `booked` và offer `pending` trùng giờ; 2 offer `pending` cùng slot và 2 entry trùng mục tiêu bị unique index chặn.

## 6. Chưa thực hiện / còn lại

- **Test tích hợp trong repo** (`tests/waitlist.test.js`): chưa viết, theo quyết định "code trước, test theo AC sau". Tên file test (9.11) và cách chạy tuần tự (9.5: `--test-concurrency=1` để tránh đụng `api.test.js` khi cùng `TRUNCATE` DB) cần chốt khi viết test. Script kiểm chứng ở mục 5 có thể làm cơ sở.
- Test đồng thời `Promise.all` cho unique index (9.6) — T15.
- Đọc `APP_TIMEZONE`, `OFFER_MIN_LEAD_MINUTES` từ env — T02.
- Tạo offer, thông báo, xử lý vi phạm `one_pending_offer_per_slot` — T06; ẩn slot đang giữ — T07; CRUD danh sách chờ — T04.
