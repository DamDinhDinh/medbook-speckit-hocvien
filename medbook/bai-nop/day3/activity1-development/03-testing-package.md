# Gói kiểm thử & Truy vết Nghiệm thu — Feature `001-waiting-list`

**Ngày**: 2026-12-03 | **Task**: `T15` (Lượt 3)  
**Lệnh chạy kiểm thử**:
- `npm run lint` (`eslint .`) → **0 errors**
- `npm test` (`node --test --test-concurrency=1 tests/*.test.js`) → **140/140 pass** (`fail: 0`, `skipped: 0`)

---

## 1. Kết quả các bộ kiểm thử

| Bộ kiểm thử | File | Số lượng | Kết quả | Ghi chú |
| --- | --- | --- | --- | --- |
| API tích hợp cũ (`FR-014` / `WL-BR-14`) | `medbook/tests/api.test.js` | 14 | **14/14 pass** | Không chỉnh sửa `tests/api.test.js` |
| Tích hợp & Đồng thời Waiting List | `medbook/tests/waitlist.test.js` | `IT-01`–`IT-32` | **Pass toàn bộ** | Đã bổ sung `IT-30`, `IT-31`, `IT-32` bằng `Promise.all` (`IT-12` đã pass trong lần chạy hiện tại) |
| Unit tests backend (config, notification, migration) | `medbook/tests/*.test.js` | 140 tổng cộng | **140/140 pass** | Chạy tuần tự trên PostgreSQL thật |

---

## 2. Bảng truy vết Acceptance Criteria (`AC`) → Test

| AC / Requirement | Mô tả tóm tắt | Test tương ứng | Trạng thái |
| --- | --- | --- | --- |
| **AC-01.1** | Đăng ký danh sách chờ hợp lệ, chống trùng yêu cầu đang mở | `IT-20`, `UT-M6` | Pass |
| **AC-01.2** | Từ chối đăng ký thiếu chuyên khoa / khoảng ngày không hợp lệ (`400`) | `IT-20`, `UT-M7` | Pass |
| **AC-01.3** | Bệnh nhân xem danh sách yêu cầu chờ của mình | `IT-20` | Pass |
| **AC-01.4** | Bệnh nhân tự hủy yêu cầu chờ đang `waiting`/`offered` | `IT-20`, `IT-21`, `IT-27` | Pass |
| **AC-02.1** | Chấp nhận đề xuất (`acceptOffer`) tạo lịch hẹn và cập nhật `fulfilled` | `IT-25` | Pass |
| **AC-02.2** | Từ chối đề xuất (`declineOffer`) chuyển sang ứng viên kế tiếp | `IT-27` | Pass |
| **AC-02.3** | Đề xuất hết hạn bị từ chối (`409`); sweeper đóng `expired` và mời kế tiếp | `IT-28`, `IT-31` | Pass |
| **AC-02.4** | Xung đột lịch cá nhân khi nhận đề xuất (`409`) và chuyển ứng viên kế tiếp | `IT-25` | Pass |
| **AC-02.5** | Tranh chấp đồng thời trên cùng slot (`acceptOffer` vs `acceptOffer`, `acceptOffer` vs `bookAppointment`) | `IT-26`, `IT-30` | Pass |
| **AC-03.1** | Hủy lịch / mở lại slot kích hoạt `offerEngine` phát hành 1 offer `pending` | `IT-21`, `IT-24`, `IT-32` | Pass |
| **AC-03.2** | Slot sát giờ (`< 30` phút) bị bỏ qua không phát hành offer | `IT-22` | Pass |
| **AC-03.3** | Tất cả ứng viên từ chối / hủy → mở lại slot và báo `waitlist_no_candidate` | `IT-27` | Pass |
| **AC-03.4** | Hàng chờ trống → thông báo `waitlist_empty` cho nhân viên | `IT-22` | Pass |
| **AC-03.5** | Nhân viên chặn slot (`available → booked`) thu hồi offer `revoked` | `IT-24` | Pass |
| **US-04** | Nhân viên lọc danh sách chờ, tạo hộ, đổi ưu tiên (`urgent > high > normal`) | `IT-20`, `IT-21` | Pass |
| **US-05 / FR-013** | Phân quyền `GET /api/my-offers`, `GET /api/offers`, thông báo in-app | `IT-29`, `UT-N1`–`UT-N6` | Pass |
| **FR-014 / SC-005** | Bảo toàn 16 endpoint cũ và 14/14 test cũ | `tests/api.test.js` (14/14) | Pass |
