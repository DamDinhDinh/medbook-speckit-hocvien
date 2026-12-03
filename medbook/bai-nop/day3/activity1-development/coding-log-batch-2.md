# Coding Log — T02 + T03 + T04 + T06: Nền nghiệp vụ & Phát hành Offer

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Nguồn**: `development-context-batch-2.md` (gồm §10b Quyết định Human)

## 1. Coding task đã thực hiện

- **T02 — Config & Timezone**: Tạo `src/config/env.js` đọc/validate `OFFER_TTL_MINUTES` (15), `OFFER_MIN_LEAD_MINUTES` (30), `OFFER_SWEEP_INTERVAL_MS` (15000), `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`); khai báo 4 env trong `docker-compose.yml` và `.env.example`; nạp config lúc khởi động `server.js`.
- **T03 — Notifications**: Tạo `notificationRepository.js`, `notificationService.js` (`notifyUser`, `notifyStaff`, `listMyNotifications`, `markAsRead`), `notifications.routes.js` (`GET /api/notifications`, `POST /api/notifications/:id/read`), hỗ trợ chạy trong transaction của caller qua `client`.
- **T04 — Waiting List CRUD & Phân quyền**: Mở rộng `waitingListRepository.js` (giữ nguyên `findBestCandidateForSlot`), `userRepository.js`, `doctorRepository.js`; tạo `waitingListService.js`, `waitingList.routes.js` (`POST /api/waiting-list`, `GET /api/my-waiting-list`, `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`, `POST /api/waiting-list/:id/cancel`); hủy entry đang `offered` thu hồi offer `pending → revoked` và gửi thông báo `offer_revoked`.
- **T06 — Offer Repository & Offer Engine**: Tạo `offerRepository.js` và `offerEngine.js` (`onSlotBecameAvailable(slotId)`) khóa slot `FOR UPDATE`, kiểm tra trạng thái/pending offer/lead time trước khi gọi `findBestCandidateForSlot`, phát hành offer `pending` (`now() + TTL`) + chuyển entry `waiting → offered` + thông báo `offer_created`, hoặc gửi `waitlist_empty` / `waitlist_no_candidate` cho toàn bộ `staff`, xử lý an toàn lỗi `23505` (`one_pending_offer_per_slot`).

## 2. File / thành phần đã thay đổi

| File | Thay đổi |
| --- | --- |
| [env.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/config/env.js) | **Mới (T02)**: đọc & validate 4 biến môi trường, throw lỗi khi sai định dạng hoặc timezone không hợp lệ. |
| [docker-compose.yml](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/docker-compose.yml) | **Sửa (T02)**: thêm 4 biến môi trường `OFFER_*` và `APP_TIMEZONE` cho service `app`. |
| [.env.example](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/.env.example) | **Sửa (T02)**: đồng bộ 4 biến môi trường mẫu. |
| [notificationRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/notificationRepository.js) | **Mới (T03)**: `create`, `createManyForUsers`, `listByUser`, `findById`, `markAsRead`. |
| [notificationService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/notificationService.js) | **Mới (T03)**: `notifyUser`, `notifyStaff`, `listMyNotifications`, `markAsRead` (kiểm tra sở hữu `403`). |
| [notifications.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/notifications.routes.js) | **Mới (T03)**: `GET /api/notifications`, `POST /api/notifications/:id/read`. |
| [userRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/userRepository.js) | **Sửa (T04/T06)**: bổ sung `findByPatientId`, `listStaffIds`, `patientExists` (giữ nguyên hàm cũ). |
| [doctorRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/doctorRepository.js) | **Sửa (T04)**: bổ sung `findSpecializationById`, `findDoctorById` (giữ nguyên hàm cũ). |
| [waitingListRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/waitingListRepository.js) | **Sửa (T04/T06)**: giữ nguyên `findBestCandidateForSlot`; thêm `findById`, `findByIdForUpdate`, `create`, `listByPatient`, `listForStaff`, `updatePriority`, `updateStatusConditional`. |
| [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js) | **Mới (T04)**: CRUD, validate ngày `YYYY-MM-DD`, phân quyền `patient`/`staff`, thu hồi offer khi hủy `offered`. |
| [waitingList.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/waitingList.routes.js) | **Mới (T04)**: 5 endpoint `/api/waiting-list`, `/api/my-waiting-list`, `/api/waiting-list/:id/priority`, `/api/waiting-list/:id/cancel`. |
| [offerRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/offerRepository.js) | **Mới (T06/T04)**: `create`, `findPendingBySlotForUpdate`, `findSlotDispatchContext`, `hasTriedOffersForSlot`, `revokePendingByWaitingEntryId`. |
| [offerEngine.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerEngine.js) | **Mới (T06)**: `onSlotBecameAvailable(slotId)` chạy trong transaction, kiểm tra slot/lead time trước khi chọn ứng viên. |
| [server.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/server.js) | **Sửa (T02/T03/T04)**: nạp `./src/config/env` và gắn `waitingListRoutes`, `notificationRoutes` dưới `/api`. |
| [waitlist.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js) | **Sửa**: bổ sung `IT-20`, `IT-21`, `IT-22` cho T03, T04, T06. |

Không sửa 16 endpoint cũ, 6 bảng cũ, `slotRepository.js`, `appointmentService.js`, `appointments.routes.js`, `public/`, `package.json`.

## 3. Business Rules đã hiện thực

| Rule | Hiện thực |
| --- | --- |
| **WL-BR-01** | `POST /api/waiting-list`: `patient` lấy `patientId` từ `req.user.patientId`; `staff` bắt buộc truyền `patientId`; kiểm tra tồn tại chuyên khoa/bác sĩ/bệnh nhân, `doctor.specializationId === specializationId`, ngày `YYYY-MM-DD` hợp lệ và `from <= to`; dịch lỗi `23505` sang `409`. |
| **WL-BR-02** | `patient` gửi `priority` khác `'normal'` bị chặn `403`; `staff` được gán khi tạo hoặc qua `PATCH /api/waiting-list/:id/priority` (lưu `priority_reason`, `priority_updated_by`, `priority_updated_at`; từ chối `409` nếu đã `fulfilled`/`cancelled`). |
| **WL-BR-03** | Đọc `OFFER_MIN_LEAD_MINUTES` (30) & `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) tại `env.js`; `offerEngine` kiểm tra lead time trong DB (`now()`) trước khi gọi `findBestCandidateForSlot`, trả `skipped` (`insufficient_lead_time`) khi `< 30` phút mà không gửi `waitlist_empty`. |
| **WL-BR-04** | `GET /api/waiting-list` sắp `urgent > high > normal`, `created_at ASC`, `id ASC`; `GET /api/my-waiting-list` sắp `created_at DESC`; `offerEngine` gọi `findBestCandidateForSlot` (T05). |
| **WL-BR-05** | `offerEngine` tạo offer `pending` với `expires_at = now() + OFFER_TTL_MINUTES * interval '1 minute'`, chuyển entry `waiting → offered`, và tạo thông báo `offer_created` trong cùng transaction. |
| **WL-BR-09** | Khi không có ứng viên phù hợp, không tạo offer (slot giữ `available`), kiểm tra `appointment_offers` đã có `declined`/`expired` chưa để gửi `waitlist_no_candidate` hoặc `waitlist_empty` cho toàn bộ `users.role = 'staff'`. |
| **WL-BR-11** | `offerEngine` khóa `slots` (`FOR UPDATE`), kiểm tra `available` và chưa có `pending` offer, cập nhật entry có điều kiện, bắt `23505` (`one_pending_offer_per_slot`) → `rollback` an toàn, không ném lỗi. |
| **WL-BR-12** | Kiểm tra `entry.patientId === user.patientId` khi `patient` hủy entry (`403`) và `notification.userId === userId` khi `markAsRead` (`403`). |
| **WL-BR-13** | Lưu thông báo in-app ở bảng `notifications`, hỗ trợ tạo trong transaction (`client`), lọc `unreadOnly`, và `markAsRead`. |
| **WL-BR-14** | Giữ nguyên 16 endpoint cũ và 6 bảng cũ. |

## 4. Giả định / quyết định áp dụng

- Áp dụng đầy đủ 8 quyết định Phương án A tại mục §10b của `development-context-batch-2.md` (file `src/config/env.js`, `notifyUser`/`notifyStaff`, phân biệt `waitlist_empty`/`waitlist_no_candidate`, `createdAt` ISO-8601, thu hồi offer + gửi `offer_revoked` khi hủy entry `offered`, helper trong `userRepository`/`doctorRepository`, check slot/lead time trước khi gọi matching, bổ sung test tích hợp vào `tests/waitlist.test.js`).
- Tuân thủ Constitution III (service không gọi service khác): `waitingListService` và `offerEngine` gọi trực tiếp `notificationRepository` + `userRepository` trong transaction; `notificationService` vẫn cung cấp `notifyUser`/`notifyStaff` cho các caller bên ngoài.

## 5. Kiểm chứng đã làm

- `npm run lint` (`eslint .`): **pass** (0 lỗi, 0 cảnh báo).
- `npm test` (tích hợp HTTP + PostgreSQL 16 trên `localhost:55432`): **chưa chạy được** do môi trường hiện tại không có PostgreSQL chạy trên cổng `55432` (`ECONNREFUSED 127.0.0.1:55432`) và `docker compose up -d db` không kéo được image `postgres:16-alpine` vì lỗi chứng chỉ TLS proxy.
- Unit test cho Batch 2 không viết trong lượt coding này (thực hiện ở session riêng sau đó).

## 6. Những nội dung còn lại cần thực hiện

- Chạy `npm test` (gồm `tests/api.test.js` 14/14 test cũ và `tests/waitlist.test.js` `IT-01`..`IT-22`) trên môi trường có PostgreSQL 16 (`localhost:55432` hoặc `docker compose up`).
- **T07**: Cập nhật `slotRepository.listAvailable` / `listAvailableByDoctor` và `appointmentService.bookAppointment` để ẩn/chặn slot đang có offer `pending`.
- **T08**: Gắn hook `offerEngine.onSlotBecameAvailable` và triển khai `offerEngine.onSlotBlocked`.
- **T09, T10, T12**: `offerService.js`, `offers.routes.js`, và phần chuyển tiếp ứng viên khi hủy entry đang `offered` (T10).
- **T11**: `offerEngine.sweepExpiredOffers()` và `startSweeper()` / `stopSweeper()` trong `server.js`.
- **T13, T14, T15**: Frontend `public/`, test đồng thời `Promise.all`, bảng truy vết AC → test.
