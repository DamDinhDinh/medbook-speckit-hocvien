# Coding Log — Lượt 2 (`T07` + `T08` + `T09` + `T10` + `T11` + `T12`): Khóa Slot, Phản hồi Offer & Sweeper

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Nguồn ngữ cảnh**: [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/development-context.md)

---

## 1. Coding task đã thực hiện

Hoàn thiện toàn bộ Backend Flow cho Lượt 2 (`T07` → `T12`):
- **T07 — Tạm giữ slot có offer `pending` khỏi đặt công khai**: Loại trừ slot đang có offer `pending` còn hạn (`expires_at > now()`) khỏi danh sách slot khả dụng và chặn đặt công khai trong `bookAppointment` (`409`).
- **T08 — Transaction `FOR UPDATE` cho `slotService.updateSlot` & Hook Offer Engine sau commit**: Bọc `updateSlot` trong transaction có khóa dòng `FOR UPDATE`, gắn hook `offerEngine.onSlotBecameAvailable(slotId)` sau commit khi hủy lịch hoặc mở lại slot (`booked → available`), và thêm `offerEngine.onSlotBlocked(slotId)` khi nhân viên chặn slot (`available → booked`).
- **T09 — `acceptOffer` với khóa đồng thời & kiểm tra xung đột**: Khóa `appointment_offers` → `slots` (`FOR UPDATE`), kiểm tra quyền sở hữu (`403`), hạn/trạng thái (`409`), xung đột lịch cá nhân (`409` + chuyển `declined`, trả entry `waiting`, gọi engine sau commit), tạo lịch hẹn (`preferred_type`), cập nhật slot `booked`, entry `fulfilled`, tạo thông báo `offer_accepted` (bệnh nhân) và `waitlist_slot_filled` (`staff`).
- **T10 — `declineOffer` & chuyển tiếp ứng viên khi hủy entry `offered`**: Triển khai `declineOffer` (cập nhật `declined`, trả entry `waiting`, gọi engine sau commit) và nối `waitingList.routes.js` gọi `offerEngine.onSlotBecameAvailable(revokedSlotId)` sau commit khi hủy entry đang `offered`.
- **T11 — Sweeper dọn offer hết hạn**: Triển khai `sweepExpiredOffers()` dùng `FOR UPDATE SKIP LOCKED` theo từng transaction, chuyển offer quá hạn sang `expired`, trả entry về `waiting`, gửi thông báo `offer_expired`, gọi `onSlotBecameAvailable(slotId)` sau commit; tích hợp `startSweeper()` / `stopSweeper()` trong `server.js` khi chạy trực tiếp.
- **T12 — API xem danh sách đề xuất**: Triển khai `GET /api/my-offers` (bệnh nhân) và `GET /api/offers` (`staff`).

---

## 2. Các file hoặc thành phần đã thay đổi

### 2.1. Thành phần chỉnh sửa
| File | Thay đổi chính | Task |
| --- | --- | --- |
| [slotRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/slotRepository.js) | Lọc bỏ slot có offer `pending` còn hạn trong `listAvailable` và `listAvailableByDoctor`; thêm `updateSlotWithClient`. | `T07`, `T08` |
| [appointmentRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/appointmentRepository.js) | Mở rộng `countActiveBySlot(slotId, client = null)` để chạy được trong transaction. | `T08` |
| [offerRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/offerRepository.js) | Bổ sung `hasPendingBySlot`, `findByIdForUpdate`, `hasPatientScheduleConflict`, `markAccepted`, `markDeclinedConditional`, `markDeclinedById`, `markRevoked`, `markExpired`, `listExpiredPendingIds`, `findExpiredPendingByIdForUpdateSkipLocked`, `findExpiredPendingForUpdateSkipLocked`, `listByPatient`, `listForStaff`. | `T07`–`T12` |
| [appointmentService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/appointmentService.js) | Trong `bookAppointment`, kiểm tra `offerRepository.hasPendingBySlot` sau khi khóa `slots FOR UPDATE` và ném `409` nếu có offer `pending`. | `T07` |
| [slotService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/slotService.js) | Thêm `updateSlotWithTransition` bọc transaction `FOR UPDATE` (trả `{ slot, previousStatus }`), giữ nguyên chữ ký `updateSlot`. | `T08` |
| [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js) | Thêm `cancelEntryWithResult` trả `{ entry, revokedSlotId }`, giữ nguyên chữ ký `cancelEntry`. | `T10` |
| [offerEngine.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerEngine.js) | Thêm `onSlotBlocked`, `sweepExpiredOffers`, `startSweeper`, `stopSweeper` và các builder thông báo `offer_revoked`, `offer_expired`. | `T08`, `T11` |
| [appointments.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/appointments.routes.js) | Gọi `offerEngine.onSlotBecameAvailable(appointment.slotId)` sau khi `cancelAppointment` commit (trong `try/catch`). | `T08` |
| [doctors.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/doctors.routes.js) | Dùng `slotService.updateSlotWithTransition`; gọi `onSlotBecameAvailable` khi `booked → available` và `onSlotBlocked` khi `available → booked` (sau commit, trong `try/catch`). | `T08` |
| [waitingList.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/waitingList.routes.js) | Dùng `cancelEntryWithResult` và gọi `offerEngine.onSlotBecameAvailable(revokedSlotId)` sau commit nếu hủy entry đang `offered`. | `T10` |
| [server.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/server.js) | Gắn `offersRoutes` dưới `/api`; gọi `offerEngine.startSweeper()` trong `start()` và `offerEngine.stopSweeper()` khi nhận `SIGINT`/`SIGTERM`. | `T11`, `T12` |

### 2.2. Thành phần thêm mới
| File | Vai trò | Task |
| --- | --- | --- |
| [offerService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerService.js) | Xử lý nghiệp vụ `listMyOffers`, `listOffersForStaff`, `acceptOffer`, `declineOffer`, kiểm tra quyền sở hữu (`403`), hạn/trạng thái (`409`) và xung đột lịch (`409`). | `T09`, `T10`, `T12` |
| [offers.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/offers.routes.js) | Định nghĩa `GET /api/my-offers`, `GET /api/offers`, `POST /api/offers/:id/accept`, `POST /api/offers/:id/decline` và gọi `offerEngine.onSlotBecameAvailable` sau commit khi từ chối hoặc xung đột lúc chấp nhận. | `T09`, `T10`, `T12` |

### 2.3. Thành phần tái sử dụng (không sửa)
- `src/db/pool.js` (`query`, `getClient`), `src/config/env.js`, `src/utils/validate.js`, `src/errors.js`, `src/middleware/demoAuth.js`, `src/middleware/requireRole.js`, `src/repositories/waitingListRepository.js` (`findByIdForUpdate`, `updateStatusConditional`), `src/repositories/notificationRepository.js`, `src/repositories/userRepository.js`.

---

## 3. Business Rules đã hiện thực

- **WL-BR-03**: Chỉ kích hoạt điều phối sau commit tại `POST /api/appointments/:id/cancel` và `PUT /api/slots/:id` (`booked → available`), không kích hoạt ở `POST /api/slots` hay `seed.js`.
- **WL-BR-06**: Tạm giữ slot khỏi đặt công khai khi có offer `pending` (`listAvailable`/`listAvailableByDoctor` lọc `expires_at > now()`, `bookAppointment` chặn mọi offer `pending` sau `slots FOR UPDATE`).
- **WL-BR-07**: Hỗ trợ đầy đủ luồng phản hồi `accept` (`pending → accepted`, tạo `appointments` theo `preferred_type`, slot `booked`, entry `fulfilled`), `decline` (`pending → declined`, entry `waiting`, mời người kế), và thu hồi `revoked` khi chặn slot hoặc hủy entry `offered`.
- **WL-BR-08**: Sweeper định kỳ (`OFFER_SWEEP_INTERVAL_MS`) xử lý offer hết hạn (`expires_at <= now()`) bằng `FOR UPDATE SKIP LOCKED`, chuyển `expired`, trả entry `waiting`, thông báo `offer_expired` và mời ứng viên kế tiếp sau commit.
- **WL-BR-10**: Kiểm tra xung đột lịch cá nhân (`appointments` `booked`/`confirmed` và `appointment_offers` `pending` khác còn hạn giao khoảng giờ cùng ngày) trong transaction `acceptOffer`.
- **WL-BR-11**: An toàn tranh chấp đồng thời với thứ tự khóa nhất quán (`appointment_offers` → `slots` → `waiting_list_entries`), `FOR UPDATE` trong `updateSlotWithTransition` và `acceptOffer`, `SKIP LOCKED` trong sweeper, kiểm tra `expires_at > now()` trực tiếp tại PostgreSQL.
- **WL-BR-12**: Phân quyền ở route (`requireRole`) và kiểm tra quyền sở hữu `offer.patientId === user.patientId` (`403`) ở `offerService`.
- **WL-BR-13**: Ghi nhận thông báo `offer_accepted`, `waitlist_slot_filled`, `offer_revoked`, `offer_expired` trong transaction; cung cấp `GET /api/my-offers` để polling.
- **WL-BR-14**: Bảo toàn shape JSON và hành vi 16 endpoint cũ (đã chạy `npm run lint` và `npm test` đạt `96/96` test hiện có, gồm `14/14` test trong `tests/api.test.js`).

---

## 4. Các giả định và quyết định đã xác nhận

Toàn bộ 7 điểm làm rõ tại mục 9 của `development-context.md` đều đã được Human/Tech Lead xác nhận trước khi code:
1. `bookAppointment` kiểm tra `status = 'pending'` (không xét `expires_at`).
2. Thêm `slotService.updateSlotWithTransition` trả `{ slot, previousStatus }`, giữ nguyên `updateSlot`.
3. Khi `acceptOffer` gặp xung đột lịch cá nhân (`AC-02.4`), đóng offer sang `'declined'`, trả entry về `'waiting'`, không gửi `offer_revoked`, trả `409` và gọi engine mời ứng viên kế sau commit.
4. Thêm `waitingListService.cancelEntryWithResult` trả `{ entry, revokedSlotId }`, giữ nguyên `cancelEntry`.
5. Chỉ gọi `offerEngine.startSweeper()` trong `start()` (`require.main === module`) của `server.js` và `stopSweeper()` khi `SIGINT`/`SIGTERM`.
6. `GET /api/my-offers` không truyền `status` mặc định trả tất cả (mới nhất trước); `GET /api/offers` trả đầy đủ trường join gồm `patientName`, `appointmentId`, `priority`, thông tin bác sĩ/slot và `preferredType`.
7. Nội dung `title`/`message` thông báo tiếng Việt format theo chuẩn `SC-004`.

---

## 5. Những nội dung còn lại cần thực hiện

- **Unit tests & Integration tests cho Lượt 2 (`T07`–`T12`)**: Theo quy ước tách session viết test, chưa thêm test mới trong lượt coding này; cần bổ sung test cho tạm giữ slot (`T07`), hook sau commit & `onSlotBlocked` (`T08`), `acceptOffer` đồng thời & trùng lịch (`T09`), `declineOffer` & hủy entry `offered` (`T10`), `sweepExpiredOffers` (`T11`), và `GET /api/my-offers` / `GET /api/offers` (`T12`).
- **Lượt 3 (`T13`, `T14`)**: Giao diện frontend trong `medbook/public/` (nằm ngoài phạm vi Lượt 2).
