# Coding Log — Lượt 3 (`T13 + T14 + T15`)

## Coding task đã thực hiện
- **Task ID**: `T13 + T14 + T15` (Lượt 3 — Feature `001-waiting-list`)
- **Mục tiêu**:
  - `T13`: Giao diện bệnh nhân (thẻ đề xuất khung giờ đếm ngược `pending` + Chấp nhận/Từ chối, form đăng ký danh sách chờ, danh sách yêu cầu chờ + nút Hủy, hộp thông báo + đánh dấu đã đọc).
  - `T14`: Giao diện nhân viên (bộ lọc danh sách chờ, form tạo yêu cầu chờ hộ bệnh nhân kèm lý do ưu tiên, đổi mức ưu tiên/hủy yêu cầu, bảng theo dõi đề xuất điều phối, hộp thông báo + đánh dấu đã đọc).
  - `T15`: Bổ sung test đồng thời `Promise.all` (`IT-30`, `IT-31`, `IT-32`), chạy lại toàn bộ `npm run lint` và `npm test`, lập bảng truy vết AC → test tại `medbook/bai-nop/day3/activity1-development/03-testing-package.md`.

## Các file hoặc thành phần đã thay đổi
- `medbook/public/js/state.js`: Bổ sung nhãn tiếng Việt trong `labels` cho trạng thái waitlist (`waiting`, `offered`, `fulfilled`), mức ưu tiên (`normal`, `high`, `urgent`) và trạng thái đề xuất (`pending`, `accepted`, `declined`, `expired`, `revoked`).
- `medbook/public/index.html`: Bổ sung markup cho `#patientOffersPanel`, `#patientWaitlistPanel`, `#patientNotificationsPanel` trong `#patientView`, và `#staffWaitlistPanel`, `#staffOffersPanel`, `#staffNotificationsPanel` trong `#staffView`; giữ nguyên toàn bộ phần đặt/hủy lịch và quản lý slot cũ.
- `medbook/public/js/views/patient.js`: Bổ sung `renderWaitlistOptions`, `createWaitingListEntry`, `loadMyWaitingList`, `cancelWaitingListEntry`, `loadMyOffers` (kèm đếm ngược `expiresAt` và `stopOfferCountdown`), `acceptOffer`, `declineOffer`, `loadPatientNotifications`, `markPatientNotificationRead`.
- `medbook/public/js/views/staff.js`: Bổ sung `renderStaffWaitlistOptions`, `syncCreatePriorityReasonUI`, `createStaffWaitingListEntry`, `loadStaffWaitingList`, `updateWaitingListPriority`, `cancelStaffWaitingListEntry`, `loadStaffOffers`, `loadStaffNotifications`, `markStaffNotificationRead`.
- `medbook/public/js/main.js`: Cập nhật `NAV.patient` và `NAV.staff`, bổ sung nạp dữ liệu waitlist/offers/notifications trong `loadAll()`, thiết lập polling chu kỳ `15000ms` (`startPolling` / `stopPolling`) và dừng timer khi đăng xuất.
- `medbook/public/styles.css`: Bổ sung tối thiểu CSS dùng biến màu sẵn có cho `.offer-card`, `.waitlist-item`, `.notif-item`, `.badge-count`, `.chip--urgent`, `.chip--high`, `.chip--normal`.
- `medbook/tests/waitlist.test.js`: Bổ sung `IT-30`, `IT-31`, `IT-32` kiểm thử tranh chấp đồng thời bằng `Promise.all`.
- `medbook/bai-nop/day3/activity1-development/03-testing-package.md`: Tạo báo cáo kết quả kiểm thử và bảng truy vết AC → test.

## Business Rules đã hiện thực
- **WL-BR-01**: Form đăng ký danh sách chờ cho bệnh nhân (chuyên khoa bắt buộc, bác sĩ tùy chọn, hình thức khám, khoảng ngày) và form tạo hộ cho nhân viên.
- **WL-BR-02**: Bệnh nhân không gửi `patientId`/`priority` và chỉ xem nhãn ưu tiên ở chế độ chỉ đọc; nhân viên chọn/đổi mức ưu tiên (`normal`/`high`/`urgent`) kèm lý do bắt buộc ở UI khi chọn `high`/`urgent`.
- **WL-BR-05 & WL-BR-07**: Thẻ đề xuất `pending` đếm ngược theo `expiresAt`, vô hiệu hóa nút khi hết giờ và xử lý `409` qua `toast`.
- **WL-BR-11**: Kiểm thử đồng thời `Promise.all` cho `acceptOffer` vs `bookAppointment` (`IT-30`), `sweepExpiredOffers` vs `acceptOffer`/`declineOffer` (`IT-31`), và 2 lần `onSlotBecameAvailable` (`IT-32`).
- **WL-BR-12**: Tách biệt endpoint theo vai trò giữa `patient.js` và `staff.js`.
- **WL-BR-13**: Polling `15000ms` cho `GET /api/my-offers` và `GET /api/notifications`, hỗ trợ `POST /api/notifications/:id/read`.
- **WL-BR-14**: Không sửa `tests/api.test.js` và 16 endpoint cũ; `14/14` test cũ pass.

## Các giả định (nếu có)
- Không có giả định ngoài phạm vi; toàn bộ 5 điểm mở đã theo đúng quyết định của Human tại mục 9 của `development-context.md`.

## Những nội dung còn lại cần thực hiện
- Kiểm thử E2E thủ công trên trình duyệt (visual check light/dark theme và tương tác UI trực tiếp nếu cần trước khi bàn giao).
- Unit test bổ sung cho frontend (nếu có yêu cầu ở lượt kiểm thử riêng).
