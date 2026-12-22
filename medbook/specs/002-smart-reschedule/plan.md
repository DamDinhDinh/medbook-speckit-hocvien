# Implementation Plan: 002-smart-reschedule

## 1. Phương án đã cân nhắc

| Phương án | Ưu | Nhược | Chọn |
| --- | --- | --- | --- |
| A. Bảng yêu cầu khám sớm + engine riêng | Tách bạch | Lặp lại xếp hạng, TTL, sweeper, giữ chỗ | ✗ |
| B. **Thêm cột `source_appointment_id` vào `waiting_list_entries`**, dùng lại engine 001 | Tái dùng toàn bộ luật đã kiểm thử | Truy vấn ghép thêm điều kiện | ✓ |

Ràng buộc từ test cũ: `UT-M6` khóa định nghĩa index `one_active_waiting_entry_per_patient_target`, `UT-M8` cấm `drop`. Vì vậy **không sửa index cũ**, chỉ thêm cột và index mới (RS-BR-10).

## 2. Phân lớp

| Lớp | Thêm mới | Sửa |
| --- | --- | --- |
| route | `reschedule.routes.js` | `appointments.routes.js` (hook sau hủy) |
| service | `rescheduleService.js` | `offerService.acceptOffer` (hoán đổi) |
| repository | `rescheduleRepository.js` | `waitingList`, `offer`, `slot` |
| db | bảng `appointment_reschedules`, cột + index mới | `migrate.js`, `seed.js` (truncate) |

## 3. An toàn đồng thời

Thứ tự khóa dùng chung: **patient → offer → appointment → slot (id tăng dần) → waiting entry**.
Lớp phòng thủ cuối: `one_active_appointment_per_slot`, `one_pending_offer_per_slot`, `one_active_earlier_request_per_appointment`.
Deadlock (`40P01`) và trùng khóa (`23505`) được đổi thành `409`, không bao giờ `500`.

Điều phối sau commit có thể lỗi (tiến trình chết). Truy vấn ghép luôn kiểm lại lịch gốc còn hoạt động, và `acceptOffer` kiểm lại lần nữa, nên yêu cầu "mồ côi" không thể sinh lịch sai.

## 4. Constitution check

| Nguyên tắc | Đạt bằng cách |
| --- | --- |
| I | Chỉ thêm endpoint; 16 endpoint cũ giữ request/response/mã lỗi |
| II | Không thêm thư viện |
| III | route → service → repository; service không gọi service |
| IV | SQL tham số hóa |
| V | Transaction + `FOR UPDATE` + unique index |
| VI | Mã `RS-BR-01…15`, mục chưa chốt gắn `[CẦN XÁC NHẬN]` |
| VII | Spec/plan viết trước code |
| VIII | Mỗi AC có test trỏ về (harness kiểm tự động) |
