# Development Context — Lượt 2 (T07 + T08 + T09 + T10 + T11 + T12): Khóa Slot, Phản hồi Offer & Sweeper (Hoàn thiện Backend Flow)

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03 | **Vai trò**: Senior Full-Stack Software Engineer  
**Loại tài liệu**: Task Context (chỉ truy xuất thông tin, **không** sinh mã nguồn, **không** lập kế hoạch coding)

> Quy ước: mỗi mục trình bày theo 4 nội dung — **(1) Thông tin / thành phần liên quan**, **(2) Mối liên hệ với coding task**, **(3) Cách dự kiến sử dụng, tái sử dụng hoặc thay đổi**, **(4) Requirement, Business Rule hoặc Acceptance Criteria làm căn cứ**. Nội dung chưa có đủ căn cứ được đánh dấu **`[CẦN XÁC NHẬN]`**.

---

## 0. Thông tin Coding Task

| Mục | Nội dung |
| --- | --- |
| **Task ID** | `T07 + T08 + T09 + T10 + T11 + T12` (Lượt 2) |
| **Task name** | Khóa Slot, Phản hồi Offer & Sweeper (Hoàn thiện Backend Flow) |
| **Task objective** | Tạm giữ slot có offer `pending` khỏi đặt công khai (`T07`); bọc transaction `FOR UPDATE` cho `slotService.updateSlot` và gắn hook kích hoạt Offer Engine sau commit khi hủy lịch hoặc đổi trạng thái slot (`T08`); triển khai `acceptOffer` với khóa đồng thời & kiểm tra xung đột (`T09`), `declineOffer` & chuyển tiếp ứng viên khi hủy entry `offered` (`T10`), sweeper dọn offer hết hạn (`T11`), và API xem danh sách đề xuất `my-offers`/`offers` (`T12`). |
| **Related User Story** | `US-02` (`AC-02.1` → `AC-02.5`), `US-03` (`AC-03.1`, `AC-03.3` → `AC-03.5`), `US-05` |
| **Phụ thuộc đầu vào** | Đã hoàn thành ở các lượt trước: `T01 + T05` (schema 3 bảng mới & `findBestCandidateForSlot`) và `T02 + T03 + T04 + T06` (config/timezone, notifications, waiting list CRUD, `offerEngine.onSlotBecameAvailable`). |
| **Nguồn kế hoạch** | `medbook/bai-nop/day3/activity1-development/02-task-breakdown.md` §1 (`T07`–`T12`), `medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md` §3 (Lượt 2) |

---

## 1. Requirement, User Story và Acceptance Criteria liên quan

| # | Thông tin liên quan | Mối liên hệ với coding task | Cách dự kiến sử dụng / thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 1.1 | **US-02 / AC-02.1** — Bệnh nhân chấp nhận đề xuất `pending` còn hạn (`<= X` phút), không trùng giờ. | Phạm vi trực tiếp của `T09` (`acceptOffer`). | Trong 1 transaction có khóa dòng: chuyển offer `accepted`, tạo `appointments` (`booked`, `type = preferred_type`), chuyển slot `booked`, chuyển entry `fulfilled`, tạo thông báo cho bệnh nhân và `staff`. | `AcceptanceCriteria.md` AC-02.1; `spec.md` FR-007 |
| 1.2 | **US-02 / AC-02.2** — Bệnh nhân từ chối đề xuất `pending` còn hạn. | Phạm vi trực tiếp của `T10` (`declineOffer`). | Trong transaction: chuyển offer `declined` (không mời lại đúng slot đó), trả entry về `waiting`; sau commit gọi `offerEngine.onSlotBecameAvailable(slotId)` để mời ứng viên kế tiếp. | `AcceptanceCriteria.md` AC-02.2; `spec.md` FR-007 |
| 1.3 | **US-02 / AC-02.3** — Đề xuất hết hạn (`> X` phút): chấp nhận muộn bị từ chối; sweeper đóng `expired` và luân chuyển. | Liên quan cả `T09` (từ chối chấp nhận muộn `409`) và `T11` (sweeper dọn `expired` + mời người kế). | `T09` kiểm tra `expires_at > now()` trong transaction (`409` nếu hết hạn). `T11` chạy `sweepExpiredOffers()` chuyển offer quá hạn sang `expired`, trả entry về `waiting`, thông báo bệnh nhân, sau commit gọi `onSlotBecameAvailable(slotId)`. | `AcceptanceCriteria.md` AC-02.3; `spec.md` FR-008 |
| 1.4 | **US-02 / AC-02.4** — Xung đột lịch cá nhân lúc bấm Chấp nhận (bệnh nhân vừa đặt lịch khác trùng khung giờ). | Phạm vi trực tiếp của `T09` (`acceptOffer`). | Trong transaction `acceptOffer`, kiểm tra lại xung đột lịch (`appointments` `booked`/`confirmed` hoặc `appointment_offers` `pending` khác còn hạn giao khoảng giờ cùng ngày); nếu trùng thì trả `409`, đóng offer và sau commit chuyển tiếp ứng viên kế. | `AcceptanceCriteria.md` AC-02.4; `spec.md` FR-010; `02-task-breakdown.md` T09 |
| 1.5 | **US-02 / AC-02.5** — Tranh chấp đồng thời trên cùng slot (2 `accept`, `accept` đụng `bookAppointment`, `accept` đụng sweeper/`updateSlot`). | Liên quan `T07`, `T08`, `T09`, `T11`. | Dùng transaction + `FOR UPDATE` (`T08`, `T09`), `FOR UPDATE SKIP LOCKED` (`T11`), kiểm tra offer `pending` sau `slots FOR UPDATE` (`T07`), cùng chốt chặn DB `one_active_appointment_per_slot` và `one_pending_offer_per_slot`; chỉ 1 yêu cầu thành công, yêu cầu còn lại trả `409` tiếng Việt. | `AcceptanceCriteria.md` AC-02.5; `spec.md` FR-011 |
| 1.6 | **US-03 / AC-03.1** — Khi hủy lịch hoặc nhân viên mở lại slot (`>= 30` phút trước giờ khám), hệ thống tự chọn ứng viên, tạo offer và tạm giữ slot. | `T08` gắn hook kích hoạt sau commit; `T07` đảm bảo tạm giữ slot khỏi đặt công khai. | `appointments.routes.js` (`cancel`) và `doctors.routes.js` (`PUT /api/slots/:id` khi `booked → available`) gọi `offerEngine.onSlotBecameAvailable(slotId)` sau commit; `T07` ẩn slot có offer `pending` khỏi `listAvailable` và chặn `bookAppointment`. | `AcceptanceCriteria.md` AC-03.1; `spec.md` FR-003, FR-006 |
| 1.7 | **US-03 / AC-03.3** — Tất cả ứng viên từ chối hoặc hết hạn → kết thúc vòng điều phối, slot về công khai và thông báo `staff`. | Kết quả nối từ `T10` (`declineOffer`), `T11` (sweeper) gọi lại `offerEngine.onSlotBecameAvailable`. | Sau khi `T10`/`T11` đóng offer và gọi `onSlotBecameAvailable(slotId)`, nếu hết ứng viên, `offerEngine` (đã có từ `T06`) gửi `waitlist_no_candidate` cho `staff`; `T07` tự động mở lại slot trên `listAvailable` và `bookAppointment` vì không còn offer `pending`. | `AcceptanceCriteria.md` AC-03.3; `spec.md` FR-009 |
| 1.8 | **US-03 / AC-03.4** — Slot còn `< 30` phút hoặc đã qua giờ khi hủy/mở lại thì không điều phối. | `T08` kích hoạt `offerEngine.onSlotBecameAvailable` sau commit; `T06` đã kiểm tra lead time. | `T08` gọi `onSlotBecameAvailable`, engine tự bỏ qua (`insufficient_lead_time`) và giữ nguyên hành vi hủy lịch/mở slot cũ. | `AcceptanceCriteria.md` AC-03.4; `spec.md` FR-003 |
| 1.9 | **US-03 / AC-03.5** — Nhân viên chặn lại slot (`available → booked`) khi đang có offer `pending`. | Phạm vi trực tiếp của `T08` (`slotService.updateSlot` + `offerEngine.onSlotBlocked` + `doctors.routes.js`). | `slotService.updateSlot` bọc transaction `FOR UPDATE`; sau commit nếu chuyển `available → booked`, route gọi `offerEngine.onSlotBlocked(slotId)` chuyển offer `pending` sang `revoked`, trả entry về `waiting`, thông báo bệnh nhân. | `AcceptanceCriteria.md` AC-03.5; `spec.md` FR-007 |
| 1.10 | **US-05 / FR-013** — Hiển thị đề xuất cho bệnh nhân polling (`GET /api/my-offers`), nhân viên theo dõi đề xuất (`GET /api/offers`), và thông báo in-app ở các mốc sự kiện. | Phạm vi trực tiếp của `T12` (`my-offers`, `offers`) và phần phát hành thông báo trong `T08`, `T09`, `T11`. | `T12` cung cấp `GET /api/my-offers` và `GET /api/offers`. `T08` thông báo `offer_revoked` khi chặn slot; `T09` thông báo `offer_accepted` (bệnh nhân) và `waitlist_slot_filled` (`staff`); `T11` thông báo `offer_expired` (bệnh nhân). | `spec.md` FR-013; `02-task-breakdown.md` T12; `waiting-list-api.md` §3.1, §3.2 |
| 1.11 | **FR-012** — Phân quyền và kiểm tra quyền sở hữu ở tầng service. | Áp dụng cho `T09`, `T10`, `T12`. | Route dùng `requireRole('patient')` hoặc `requireRole('staff')`; `offerService` kiểm tra `offer.patientId === user.patientId` khi `acceptOffer`/`declineOffer`, trả `403` nếu không phải chủ sở hữu. | `spec.md` FR-012; `waiting-list-api.md` §1, §3 |
| 1.12 | **FR-014** — Bảo toàn hành vi, request/response/status của 16 endpoint cũ và 14 test cũ. | Ràng buộc trực tiếp lên `T07` và `T08` (sửa `slotRepository.js`, `appointmentService.js`, `slotService.js`, `appointments.routes.js`, `doctors.routes.js`). | Không đổi shape JSON response của các endpoint cũ; lỗi từ hook `offerEngine` sau commit chỉ log, không làm hỏng response API cũ; chạy lại toàn bộ 14 test trong `tests/api.test.js`. | `spec.md` FR-014; `02-task-breakdown.md` T07, T08 |

---

## 2. Business Rules cần hiện thực

| # | Business Rule | Mối liên hệ với coding task | Cách hiện thực trong phạm vi task | Căn cứ |
| --- | --- | --- | --- | --- |
| 2.1 | **WL-BR-03** — Chỉ kích hoạt điều phối khi slot về `available` do hủy lịch hoặc nhân viên mở lại slot (và còn `>= 30` phút theo `APP_TIMEZONE`). | `T08` gắn đúng 2 điểm kích hoạt sau commit. | Kích hoạt tại `POST /api/appointments/:id/cancel` và `PUT /api/slots/:id` (khi `booked → available`). Không kích hoạt ở `POST /api/slots` (tạo mới) hoặc `seed.js`. | `BusinessRules.md` WL-BR-03; `spec.md` FR-003 |
| 2.2 | **WL-BR-06** — Tạm giữ slot khỏi đặt công khai khi có offer `pending`. | Trọng tâm của `T07`. | (1) `listAvailable` và `listAvailableByDoctor` loại trừ slot có `appointment_offers` `pending` còn hạn; (2) `bookAppointment` sau `slots FOR UPDATE` kiểm tra offer `pending` → ném `409` tiếng Việt. | `BusinessRules.md` WL-BR-06; `data-model.md` §3; `04-architecture-blueprint.md` §3 mục 3 |
| 2.3 | **WL-BR-07** — Phản hồi đề xuất (`accept`/`decline`) & thu hồi `revoked`. | Trọng tâm của `T08`, `T09`, `T10`. | `acceptOffer`: `pending` → `accepted`, tạo lịch `booked` (`type = preferred_type`), slot `booked`, entry `fulfilled`, thông báo 2 bên. `declineOffer`: `pending` → `declined`, entry về `waiting`, sau commit mời người kế. Chặn slot (`T08`) / hủy entry `offered` (`T10`): `pending` → `revoked`, thông báo bệnh nhân (hủy entry còn gọi tiếp engine nếu slot vẫn `available`). | `BusinessRules.md` WL-BR-07; `spec.md` FR-007 |
| 2.4 | **WL-BR-08** — Hết hạn tự động qua sweeper. | Trọng tâm của `T11`. | Sweeper định kỳ (`OFFER_SWEEP_INTERVAL_MS`, mặc định 15000ms) quét `appointment_offers` `status = 'pending' and expires_at <= now()` bằng `FOR UPDATE SKIP LOCKED`, mỗi offer 1 transaction chuyển `expired`, trả entry về `waiting`, thông báo `offer_expired`, sau commit gọi `onSlotBecameAvailable(slotId)`. | `BusinessRules.md` WL-BR-08; `spec.md` FR-008 |
| 2.5 | **WL-BR-10** — Xử lý xung đột lịch lúc chấp nhận đề xuất. | Phạm vi của `T09`. | Trong transaction `acceptOffer`, kiểm tra `not exists` lịch `appointments` (`booked`/`confirmed`) hoặc `appointment_offers` (`pending` khác còn hạn) giao khoảng thời gian cùng ngày (`s2.date = s1.date AND s2.start_time < s1.end_time AND s2.end_time > s1.start_time`). | `BusinessRules.md` WL-BR-10; `data-model.md` §4.2; `spec.md` FR-010 |
| 2.6 | **WL-BR-11** — An toàn tranh chấp đồng thời. | Áp dụng xuyên suốt `T07`, `T08`, `T09`, `T10`, `T11`. | `acceptOffer`: `BEGIN` → khóa `appointment_offers` `FOR UPDATE` → khóa `slots` `FOR UPDATE`; `slotService.updateSlot`: transaction + `FOR UPDATE`; `declineOffer` / `expireOffer`: `UPDATE ... WHERE status = 'pending' RETURNING`; sweeper: `SKIP LOCKED`. | `BusinessRules.md` WL-BR-11; `04-architecture-blueprint.md` §5 |
| 2.7 | **WL-BR-12** — Kiểm tra quyền sở hữu ở tầng service. | Áp dụng ở `T09`, `T10`, `T12`. | `offerService` kiểm tra `offer.patientId === user.patientId` (`403`); `GET /api/my-offers` lọc theo `user.patientId`; `GET /api/offers` chỉ cho `staff`. | `BusinessRules.md` WL-BR-12; `waiting-list-api.md` §3 |
| 2.8 | **WL-BR-13** — Thông báo in-app & polling `GET /api/my-offers`. | Áp dụng ở `T08`, `T09`, `T11`, `T12`. | Ghi nhận bản ghi `notifications` trong transaction cho các sự kiện `offer_accepted`, `waitlist_slot_filled`, `offer_expired`, `offer_revoked`; cung cấp `GET /api/my-offers` cho bệnh nhân polling. | `BusinessRules.md` WL-BR-13; `data-model.md` §2.3 |
| 2.9 | **WL-BR-14** — Bảo toàn 16 endpoint cũ và 14 test tích hợp cũ. | Ràng buộc bắt buộc cho `T07`, `T08`. | Giữ nguyên hợp đồng `/api/slots/*`, `/api/doctors/:id/slots`, `/api/appointments*`; chạy `tests/api.test.js` đạt 14/14. | `BusinessRules.md` WL-BR-14 |

---

## 3. Module, màn hình hoặc UI component liên quan

| # | Thành phần | Mối liên hệ với coding task | Cách dùng / thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 3.1 | **Không có** màn hình / UI component nào trong phạm vi Lượt 2. | `T07`–`T12` hoàn thiện toàn bộ Backend Flow; UI thuộc Lượt 3 (`T13`, `T14`). | Không chỉnh sửa `medbook/public/`. | `03-next-batches-plan.md` §3 (Lượt 2 vs Lượt 3) |
| 3.2 | Các module backend liên quan: **Config**, **Repositories**, **Services**, **Routes**, **Server entry**. | Toàn bộ luồng API, transaction và background sweeper nằm ở các module này. | Xem chi tiết tại mục 4 và mục 6. | `04-architecture-blueprint.md` §2 |

---

## 4. Service, API hoặc utility có thể tái sử dụng hoặc cần thay đổi

### 4.1. Thành phần hiện có tái sử dụng (không sửa)

| # | Thành phần | Mối liên hệ với coding task | Cách tái sử dụng | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.1 | `src/db/pool.js` (`query`, `getClient`, `pool`) | Kết nối DB và quản lý transaction cho `T07`–`T12`. | Dùng `query()` cho truy vấn đọc độc lập (`T07`, `T12`); dùng `getClient()` + `begin`/`commit`/`rollback`/`release` cho `T08`, `T09`, `T10`, `T11`. | `pool.js`; `offerEngine.js` |
| 4.2 | `src/config/env.js` (`OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`, `APP_TIMEZONE`) | `T11` cần chu kỳ quét `OFFER_SWEEP_INTERVAL_MS` và `APP_TIMEZONE` để format thông báo. | Import `config` để cấu hình `setInterval` cho sweeper và format thời gian trong thông báo (nếu cần). | `env.js`; `offerEngine.js` dòng 1, 10–19 |
| 4.3 | `src/utils/validate.js` (`toInt`, `required`) & `src/errors.js` (`httpError`) | Validate tham số đầu vào và ném lỗi HTTP `400/403/404/409` ở `offerService.js`. | Tái sử dụng trực tiếp theo mẫu `waitingListService.js` và `appointmentService.js`. | `validate.js`; `errors.js` |
| 4.4 | `src/middleware/demoAuth.js` (`demoAuth`) & `src/middleware/requireRole.js` (`requireRole`) | Xác thực và phân quyền route cho `offers.routes.js` (`T09`, `T10`, `T12`). | Gắn `demoAuth`, `requireRole("patient")` / `requireRole("staff")` trên từng route mới. | `waitingList.routes.js`; `waiting-list-api.md` §3 |
| 4.5 | `src/repositories/waitingListRepository.js` (`findByIdForUpdate`, `updateStatusConditional`) | `T09`, `T10`, `T11` cần cập nhật trạng thái `waiting_list_entries` trong transaction. | Tái sử dụng `updateStatusConditional(client, entryId, expectedStatuses, nextStatus)` cho các chuyển đổi `offered → fulfilled` (`T09`) và `offered → waiting` (`T10`, `T11`). | `waitingListRepository.js` dòng 205–215 |
| 4.6 | `src/repositories/appointmentRepository.js` (`create`, `findDetailedById`, `countActiveBySlot`) | `T08` dùng `countActiveBySlot`; `T09` tạo lịch hẹn mới khi `acceptOffer`. | `T09` gọi `appointmentRepository.create(client, { patientId, slotId, type })` và có thể dùng lại `countActiveBySlot` (nên gọi trong transaction với `client` nếu cần, hoặc giữ nguyên cho `T08`). | `appointmentRepository.js` dòng 51–80 |
| 4.7 | `src/repositories/notificationRepository.js` (`create`, `createManyForUsers`) & `src/repositories/userRepository.js` (`findByPatientId`, `listStaffIds`) | `T08`, `T09`, `T11` ghi nhận thông báo in-app trong cùng transaction DB. | Tái sử dụng trực tiếp trong transaction của `offerEngine` / `offerService` (tương tự cách `offerEngine.js` đang dùng ở `T06`). | `notificationRepository.js`; `userRepository.js`; `offerEngine.js` dòng 117–146 |
| 4.8 | `src/services/offerEngine.js` (`onSlotBecameAvailable`) | `T08`, `T10`, `T11` kích hoạt điều phối sau khi transaction trước đã `COMMIT`. | Gọi `offerEngine.onSlotBecameAvailable(slotId)` **sau commit và ngoài transaction**. | `offerEngine.js` dòng 52–165; `04-architecture-blueprint.md` §1, §3 |

### 4.2. Thành phần hiện có cần thay đổi

| # | Thành phần | Mối liên hệ với coding task | Cách dự kiến thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.9 | `src/repositories/slotRepository.js` | `T07` (ẩn slot có offer `pending` còn hạn), `T08` (`updateSlot` trong transaction `FOR UPDATE`). | • `listAvailable()` và `listAvailableByDoctor()`: bổ sung điều kiện `not exists` offer `pending` còn hạn (`expires_at > now()`) cho `s.id`.<br>• Bổ sung helper hỗ trợ `updateSlot` nhận `client` (hoặc `findForUpdate` / `updateSlotInTx`) phục vụ `T08`; kiểm tra xem `findForUpdate` hiện có (`select id, status`) đã đủ cho `T08` chưa. | `02-task-breakdown.md` T07, T08; `04-architecture-blueprint.md` §2.1 |
| 4.10 | `src/services/appointmentService.js` | `T07` (chặn đặt công khai khi slot đang có offer `pending`). | Trong `bookAppointment`, sau `slotRepository.findForUpdate(client, normalizedSlotId)` và kiểm tra `slot.status !== "available"`, kiểm tra xem slot có offer `pending` không (qua `offerRepository`); nếu có → ném `httpError(409, ...)` tiếng Việt. Chi tiết điều kiện `expires_at > now()`: xem 9.1. | `02-task-breakdown.md` T07; `04-architecture-blueprint.md` §2.1 |
| 4.11 | `src/services/slotService.js` | `T08` (bọc `updateSlot` trong transaction + `FOR UPDATE` vá `HT-GAP-10`, trả thông tin chuyển trạng thái). | Bọc `updateSlot` bằng `getClient()` + `begin`/`commit`/`rollback`: khóa dòng `slots` (`FOR UPDATE`), kiểm tra `countActiveBySlot` khi mở lại `available`, thực hiện cập nhật trong transaction, trả về dữ liệu kèm trạng thái trước/sau cho tầng route (giữ nguyên shape JSON khi route trả client). Chi tiết cách trả trạng thái chuyển đổi: xem 9.2. | `02-task-breakdown.md` T08; `04-architecture-blueprint.md` §2.1 |
| 4.12 | `src/routes/appointments.routes.js` | `T08` (kích hoạt Offer Engine sau commit khi hủy lịch). | Tại `POST /api/appointments/:id/cancel`, sau khi `appointmentService.cancelAppointment` hoàn tất (`COMMIT`), gọi `offerEngine.onSlotBecameAvailable(result.slotId)` trong `try/catch` (lỗi engine chỉ `console.error`, không đổi response `200`). | `02-task-breakdown.md` T08; `04-architecture-blueprint.md` §2.1, §5 rủi ro 5 |
| 4.13 | `src/routes/doctors.routes.js` | `T08` (kích hoạt Offer Engine sau commit khi đổi trạng thái slot). | Tại `PUT /api/slots/:id`, sau khi `slotService.updateSlot` commit: nếu `booked → available` gọi `offerEngine.onSlotBecameAvailable(slot.id)`; nếu `available → booked` gọi `offerEngine.onSlotBlocked(slot.id)` trong `try/catch` (lỗi chỉ log, trả response `{ data: slot }` chuẩn). | `02-task-breakdown.md` T08; `04-architecture-blueprint.md` §2.1 |
| 4.14 | `src/repositories/offerRepository.js` | Mở rộng phục vụ `T07`, `T08`, `T09`, `T10`, `T11`, `T12`. | Bổ sung các hàm SQL thuần: tìm offer theo `id` (`FOR UPDATE`), kiểm tra offer `pending` của slot (`T07`), cập nhật `accepted` / `declined` / `revoked` / `expired`, `findExpiredPendingForUpdateSkipLocked` (`T11`), kiểm tra xung đột lịch cá nhân của bệnh nhân (`T09`), và truy vấn danh sách `listByPatient` (`T12`) / `listForStaff` (`T12`). | `02-task-breakdown.md` T07–T12; `04-architecture-blueprint.md` §2.2 |
| 4.15 | `src/services/offerEngine.js` | Mở rộng phục vụ `T08` (`onSlotBlocked`) và `T11` (`sweepExpiredOffers`, `startSweeper`, `stopSweeper`). | • Thêm `onSlotBlocked(slotId)`: trong transaction, khóa slot/offer `pending`, chuyển offer `pending → revoked`, trả entry `offered → waiting`, gửi thông báo `offer_revoked` cho bệnh nhân.<br>• Thêm `sweepExpiredOffers()`: gọi `findExpiredPendingForUpdateSkipLocked`, xử lý từng offer trong transaction riêng (`pending → expired`, entry → `waiting`, thông báo `offer_expired`), sau commit gọi `onSlotBecameAvailable(slotId)`.<br>• Thêm `startSweeper()` / `stopSweeper()`. | `02-task-breakdown.md` T08, T11; `04-architecture-blueprint.md` §2.2 |
| 4.16 | `src/routes/waitingList.routes.js` & `src/services/waitingListService.js` | `T10` (nối phần chuyển tiếp ứng viên khi hủy entry đang `offered`). | Hiện `waitingListService.cancelEntry` đã thu hồi offer `pending → revoked` và tạo thông báo `offer_revoked`, nhưng chưa trả `slotId` để gọi engine. Cần bổ sung truyền `slotId` của offer vừa thu hồi ra tầng route (hoặc helper) để `POST /api/waiting-list/:id/cancel` gọi `offerEngine.onSlotBecameAvailable(slotId)` sau commit nếu slot vẫn `available`. Chi tiết: xem 9.4. | `waitingListService.js` dòng 208–270; `02-task-breakdown.md` T10; `waiting-list-api.md` §2.5 |
| 4.17 | `server.js` | `T11` (khởi động/dừng sweeper) và `T12` (gắn router offers). | Gắn `offers.routes.js` dưới `/api`; gọi `offerEngine.startSweeper()` khi khởi động server và `offerEngine.stopSweeper()` khi nhận `SIGINT`/`SIGTERM`. Chi tiết phạm vi chạy sweeper trong test: xem 9.5. | `server.js`; `04-architecture-blueprint.md` §2.1 |

### 4.3. Thành phần thêm mới

| # | Thành phần | Mối liên hệ với coding task | Vai trò dự kiến | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.18 | `src/services/offerService.js` **[MỚI]** | Trung tâm nghiệp vụ của `T09`, `T10`, `T12`. | Chứa `acceptOffer`, `declineOffer`, `listMyOffers`, `listOffersForStaff`, kiểm tra quyền sở hữu (`403`) và xung đột/hết hạn (`409`). | `02-task-breakdown.md` T09, T10, T12; `04-architecture-blueprint.md` §2.2 |
| 4.19 | `src/routes/offers.routes.js` **[MỚI]** | Định nghĩa 4 endpoint mới cho `T09`, `T10`, `T12`. | `GET /api/my-offers`, `GET /api/offers`, `POST /api/offers/:id/accept`, `POST /api/offers/:id/decline`; gọi `offerEngine.onSlotBecameAvailable(slotId)` sau commit ở `decline` (và khi `accept` gặp xung đột lịch cá nhân theo `T09`). | `02-task-breakdown.md` T09, T10, T12; `waiting-list-api.md` §3 |

---

## 5. Data entity, DTO và trạng thái dữ liệu liên quan

### 5.1. Bảng và ràng buộc sử dụng (không sửa schema trong Lượt 2)

| Bảng | Cột / Index liên quan trực tiếp | Vai trò trong `T07`–`T12` | Căn cứ |
| --- | --- | --- | --- |
| `appointment_offers` | `id`, `slot_id`, `waiting_entry_id`, `patient_id`, `appointment_id`, `status` (`pending`/`accepted`/`declined`/`expired`/`revoked`), `expires_at`, `responded_at`, `created_at`. Index: `one_pending_offer_per_slot`, `idx_appointment_offers_pending_expires`, `idx_appointment_offers_patient_status`. | Thực thể trung tâm của `T07`–`T12`: khóa `FOR UPDATE` (`T09`), quét hết hạn `SKIP LOCKED` (`T11`), đọc danh sách (`T12`), kiểm tra đang giữ slot (`T07`). | `data-model.md` §2.2 |
| `waiting_list_entries` | `id`, `patient_id`, `preferred_type`, `status` (`waiting`/`offered`/`fulfilled`/`cancelled`), `updated_at`. | `T09` đọc `preferred_type` để tạo `appointments` và chuyển entry `offered → fulfilled`; `T10`, `T11`, `T08` (`onSlotBlocked`) trả entry `offered → waiting`. | `data-model.md` §2.1 |
| `slots` | `id`, `doctor_id`, `date`, `start_time`, `end_time`, `status` (`available`/`booked`). | `T07` lọc và chặn đặt khi có offer `pending`; `T08` khóa `FOR UPDATE` khi sửa; `T09` khóa `FOR UPDATE` và chuyển `available → booked`. | `data-model.md` §3; `migrate.js` |
| `appointments` | `id`, `patient_id`, `slot_id`, `status` (`booked`/`confirmed`/`cancelled`), `type`. Index cũ: `one_active_appointment_per_slot`. | `T09` tạo mới (`status = 'booked'`, `type = waiting_entry.preferred_type`) và kiểm tra trùng giờ (`booked`/`confirmed`). | `data-model.md` §3, §4.2 |
| `notifications` | `user_id`, `event_type`, `title`, `message`, `related_entity_type`, `related_entity_id`. | Lưu thông báo cho `offer_accepted`, `waitlist_slot_filled`, `offer_expired`, `offer_revoked`. | `data-model.md` §2.3 |

### 5.2. Chuyển đổi trạng thái trong phạm vi Lượt 2

| Thực thể | Chuyển đổi | Tác nhân / Task | Căn cứ |
| --- | --- | --- | --- |
| `AppointmentOffer.status` | `pending` → `accepted` | `T09` (`acceptOffer`, khi `expires_at > now()`, slot `available`, không trùng lịch) | `data-model.md` §2.2 |
| `AppointmentOffer.status` | `pending` → `declined` | `T10` (`declineOffer`, khi `expires_at > now()`) | `data-model.md` §2.2; `waiting-list-api.md` §3.4 |
| `AppointmentOffer.status` | `pending` → `expired` | `T11` (`sweepExpiredOffers`, khi `expires_at <= now()`) | `data-model.md` §2.2 |
| `AppointmentOffer.status` | `pending` → `revoked` | `T08` (`onSlotBlocked` khi slot `available → booked`), `T04`/`T10` (hủy entry `offered`) | `data-model.md` §2.2 |
| `WaitingListEntry.status` | `offered` → `fulfilled` | `T09` (`acceptOffer`) | `data-model.md` §2.1 |
| `WaitingListEntry.status` | `offered` → `waiting` | `T10` (`declineOffer`), `T11` (`sweepExpiredOffers`), `T08` (`onSlotBlocked`) | `data-model.md` §2.1 |
| `Slot.status` | `available` → `booked` | `T09` (`acceptOffer`), `T08` (`updateSlot` chặn slot) | `data-model.md` §3 |

### 5.3. API Contract & DTO liên quan (`T09`, `T10`, `T12`)

| Endpoint | Quyền | Request / Query | Response `data` / Mã lỗi | Căn cứ |
| --- | --- | --- | --- | --- |
| `GET /api/my-offers` (`T12`) | `patient` | Query tùy chọn: `status` | Mảng offer của `req.user.patientId` gồm: `id`, `slotId`, `waitingEntryId`, `patientId`, `status`, `expiresAt`, `respondedAt`, `createdAt`, `doctorId`, `doctorName`, `specialization`, `room`, `date`, `startTime`, `endTime`, `preferredType`. Mặc định khi thiếu `status`: xem 9.6. | `waiting-list-api.md` §3.1 |
| `GET /api/offers` (`T12`) | `staff` | Query tùy chọn: `status`, `slotId` | Mảng `AppointmentOffer` (tập trường chi tiết: xem 9.6). | `waiting-list-api.md` §3.2 |
| `POST /api/offers/:id/accept` (`T09`) | `patient` (chủ sở hữu) | Path `:id` | `200`: `{ offer: { id, status: "accepted", appointmentId }, appointment: { id, slotId, status: "booked", type } }`. Lỗi: `403`, `404`, `409`. | `waiting-list-api.md` §3.3 |
| `POST /api/offers/:id/decline` (`T10`) | `patient` (chủ sở hữu) | Path `:id` | `200`: `{ id, status: "declined" }`. Lỗi: `403`, `404`, `409`. | `waiting-list-api.md` §3.4 |

---

## 6. Source code hoặc file hiện có cần xem xét

| # | File hiện có | Mối liên hệ với coding task | Mục đích xem xét | Căn cứ |
| --- | --- | --- | --- | --- |
| 6.1 | `medbook/src/repositories/slotRepository.js` | Bị sửa ở `T07` và `T08`. | Xem `slotSelect`, `listAvailable`, `listAvailableByDoctor`, `findForUpdate`, `updateStatus`, `updateSlot`. | Đã đọc (`slotRepository.js` dòng 1–100) |
| 6.2 | `medbook/src/services/appointmentService.js` | Bị sửa ở `T07` (`bookAppointment`); tham chiếu cho `T08` (`cancelAppointment`). | Xem thứ tự khóa `slots FOR UPDATE` trong `bookAppointment` và dữ liệu trả về của `cancelAppointment` (`findDetailedById` có `slotId`). | Đã đọc (`appointmentService.js` dòng 1–88) |
| 6.3 | `medbook/src/services/slotService.js` | Bị sửa ở `T08`. | Xem logic `updateSlot` hiện tại (chưa có transaction/`FOR UPDATE`) và kiểm tra `countActiveBySlot`. | Đã đọc (`slotService.js` dòng 1–51) |
| 6.4 | `medbook/src/routes/appointments.routes.js` | Bị sửa ở `T08`. | Gắn hook gọi `offerEngine.onSlotBecameAvailable(result.slotId)` sau `cancelAppointment`. | Đã đọc (`appointments.routes.js` dòng 45–56) |
| 6.5 | `medbook/src/routes/doctors.routes.js` | Bị sửa ở `T08`. | Gắn hook gọi `onSlotBecameAvailable` / `onSlotBlocked` sau `slotService.updateSlot`. | Đã đọc (`doctors.routes.js` dòng 66–72) |
| 6.6 | `medbook/src/services/offerEngine.js` | Bị sửa ở `T08` & `T11`; gọi lại ở `T10`. | Xem cách dùng `getClient()`, `config.APP_TIMEZONE`, format thông báo, xử lý rollback/commit và lỗi `23505`. | Đã đọc (`offerEngine.js` dòng 1–169) |
| 6.7 | `medbook/src/repositories/offerRepository.js` | Bị sửa cho `T07`–`T12`. | Xem các hàm sẵn có (`create`, `findPendingBySlotForUpdate`, `findPendingByWaitingEntryIdForUpdate`, `revokePendingByWaitingEntryId`, `findSlotDispatchContext`). | Đã đọc (`offerRepository.js` dòng 1–106) |
| 6.8 | `medbook/src/services/waitingListService.js` & `medbook/src/routes/waitingList.routes.js` | Bị sửa ở `T10`. | Xem `cancelEntry` (đã đồng bộ khóa `appointment_offers` trước `waiting_list_entries`, đã thu hồi offer `revoked`) để nối phần gọi engine sau commit. | Đã đọc (`waitingListService.js` dòng 208–270) |
| 6.9 | `medbook/src/repositories/waitingListRepository.js` | Tái sử dụng ở `T09`, `T10`, `T11`. | Xem `updateStatusConditional` và mẫu truy vấn xung đột giờ tại `findBestCandidateForSlot` (dòng 33–51). | Đã đọc (`waitingListRepository.js` dòng 33–51, 205–215) |
| 6.10 | `medbook/server.js` | Bị sửa ở `T11` & `T12`. | Gắn `offers.routes.js`, khởi động/dừng sweeper an toàn với test runner. | Đã đọc (`server.js` dòng 1–69) |
| 6.11 | `medbook/tests/api.test.js` | Chạy kiểm tra hồi quy (`WL-BR-14`) cho `T07`, `T08`. | Không sửa; đảm bảo 14 test cũ tiếp tục đạt 100%. | Đã đọc (`api.test.js` dòng 1–60); `development-handoff.md` §5 |

---

## 7. Coding conventions và technical constraints

| # | Quy ước / Ràng buộc | Mối liên hệ với coding task | Cách áp dụng | Căn cứ |
| --- | --- | --- | --- | --- |
| 7.1 | **SQL thuần tham số hóa (`$1, $2, ...`)**, không ORM/query builder, không nối chuỗi giá trị. | Mọi query mới trong `offerRepository.js`, `slotRepository.js`. | Truyền tham số qua mảng `params`; alias cột sang `camelCase` bằng `AS "..."`. | Constitution IV; ADR-001 |
| 7.2 | **Phân lớp nghiêm ngặt `route → service → repository`**. | `offers.routes.js`, `offerService.js`, `offerRepository.js`, `slotService.js`. | Repository chỉ chứa SQL; kiểm tra quyền sở hữu (`403`) và luật nghiệp vụ nằm ở service; hook `offerEngine` gọi ở tầng route **sau commit và ngoài transaction**. | Constitution III; `04-architecture-blueprint.md` §1 |
| 7.3 | **Không thêm dependency runtime mới** (chỉ `express`, `pg`, Node.js 20 chuẩn). | `T11` (sweeper), `T07`–`T12`. | Sweeper dùng `setInterval` thuần của Node.js, không dùng `node-cron` hay Redis/BullMQ. | Constitution II; `04-architecture-blueprint.md` §3 mục 1 |
| 7.4 | **Mọi so sánh thời gian chạy trong DB bằng `now()`** (PostgreSQL `timestamptz`). | `T07`, `T09`, `T10`, `T11`. | Kiểm tra `expires_at > now()` (hoặc `<= now()`) trực tiếp trong SQL, không so sánh `new Date()` ở Node.js. | `02-task-breakdown.md` T02; `waiting-list-api.md` §3.3–3.4 |
| 7.5 | **Thứ tự khóa `FOR UPDATE` nhất quán** để tránh deadlock. | `T09`, `T10`, `T11`, `T08`. | `acceptOffer` khóa `appointment_offers` (`FOR UPDATE`) trước rồi khóa `slots` (`FOR UPDATE`). Tham chiếu ghi chú `CR-02` tại `waitingListService.js` dòng 218. | `waiting-list-api.md` §3.3; `waitingListService.js` dòng 218 |
| 7.6 | **Thông báo lỗi tiếng Việt rõ ràng**, không lộ tên bảng/SQL/stack trace. | `T07`, `T08`, `T09`, `T10`, `T12`. | Dùng `httpError(status, message)` theo mẫu `waiting-list-api.md` §1, §3.3. | `waiting-list-api.md` §1; `errors.js` |
| 7.7 | **ESLint**: `semi: always`, `no-unused-vars` (bỏ qua tiền tố `_`), CommonJS. | Toàn bộ file sửa/tạo mới. | Tuân thủ `.eslintrc.json` và chạy `npm run lint`. | `.eslintrc.json`; `development-handoff.md` §5 |
| 7.8 | **Không viết unit test cùng lượt coding nếu session tách riêng**; test tích hợp chạy tuần tự (`--test-concurrency=1`) trên PostgreSQL 16. | Kiểm thử hồi quy `tests/api.test.js` và test mới trong `tests/waitlist.test.js`. | Chạy `npm test` (`node --test --test-concurrency=1 tests/*.test.js`). | `package.json`; `02-task-breakdown.md` §1 |

---

## 8. Dependencies và technical risks

### 8.1. Dependencies

| # | Dependency | Mối liên hệ với coding task | Trạng thái | Căn cứ |
| --- | --- | --- | --- | --- |
| D-1 | Kết quả Lượt 1 (`T02`, `T03`, `T04`, `T06`) và nền `T01`, `T05`. | `T07`–`T12` dùng trực tiếp `env.js`, `offerEngine.onSlotBecameAvailable`, `offerRepository.js`, `notificationRepository.js`, `waitingListRepository.js`. | **Đã hoàn thành** (`96/96` test pass tại commit `aef64ee`). | `development-handoff.md` §1, §5 |
| D-2 | PostgreSQL 16 (`DATABASE_URL`) và Docker `medbook-db-1`. | Chạy test tích hợp HTTP + DB cho `T07`–`T12` và hồi quy `14` test cũ. | Sẵn sàng trong môi trường dự án. | `development-handoff.md` §5 |

### 8.2. Technical risks

| # | Rủi ro | Mối liên hệ với coding task | Biện pháp giảm thiểu theo thiết kế | Căn cứ |
| --- | --- | --- | --- | --- |
| R-1 | **Hồi quy 14 test cũ (`tests/api.test.js`)** khi sửa `slotRepository.js`, `appointmentService.js`, `slotService.js`. | `T07`, `T08`. | Không đổi shape JSON response của 16 endpoint cũ; lỗi từ `offerEngine` sau commit chỉ log, không làm fail HTTP response hủy lịch/sửa slot. | `04-architecture-blueprint.md` §5 rủi ro 5; `02-task-breakdown.md` T07, T08 |
| R-2 | **Tranh chấp đồng thời** (`accept` vs `accept`, `accept` vs `bookAppointment`, `accept`/`decline` vs sweeper, `updateSlot` vs `accept`). | `T07`, `T08`, `T09`, `T10`, `T11`. | `acceptOffer` khóa `appointment_offers` + `slots` `FOR UPDATE`; `bookAppointment` kiểm tra offer `pending` sau `slots FOR UPDATE`; `slotService.updateSlot` bọc `FOR UPDATE`; sweeper dùng `FOR UPDATE SKIP LOCKED`; DB có `one_active_appointment_per_slot` và `one_pending_offer_per_slot`. | `04-architecture-blueprint.md` §5 rủi ro 1, 2, 3 |
| R-3 | **Deadlock khi khóa nhiều bảng** giữa `acceptOffer`, `cancelEntry`, `onSlotBlocked`, `sweepExpiredOffers`. | `T08`, `T09`, `T10`, `T11`. | Giữ thứ tự khóa thống nhất: khóa `appointment_offers` trước `waiting_list_entries` (theo `CR-02`), và kiểm soát thứ tự khóa `appointment_offers` / `slots`. | `waitingListService.js` dòng 218; `development-handoff.md` §6 |
| R-4 | **Timer `setInterval` làm treo tiến trình test** (`node --test`). | `T11` (`startSweeper` trong `server.js`). | Cần tách `startSweeper()` khỏi việc `require("../server")` trong test (xem mục 9.5). | `server.js` dòng 54–69; `tests/api.test.js` |
| R-5 | **Độ trễ sweeper tối đa `OFFER_SWEEP_INTERVAL_MS` (15s)** khiến offer hết hạn chưa kịp đổi `status = 'expired'` ngay tại giây hết hạn. | `T07`, `T09`, `T10`, `T11`. | `T09` và `T10` kiểm tra cứng `expires_at > now()` trong SQL nên không thể chấp nhận/từ chối muộn dù sweeper chưa kịp quét; `T07` kiểm tra `expires_at > now()` ở `listAvailable` (và cần xác nhận cho `bookAppointment` ở 9.1). | `04-architecture-blueprint.md` §5 rủi ro 7 |

---

## 9. Assumptions, thông tin còn thiếu và câu hỏi cần Human xác nhận

| # | Nội dung cần làm rõ | Vì sao quan trọng | Đối tượng xác nhận | Trạng thái / Quyết định |
| --- | --- | --- | --- | --- |
| 9.1 | **Điều kiện `expires_at > now()` trong `bookAppointment` (`T07`)**: Kiểm tra `status = 'pending'` (không xét `expires_at`) hay chỉ loại `pending` còn hạn? | Quyết định tính nhất quán giữa `listAvailable` và thao tác đặt trực tiếp (`FR-006`). | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án B]`**: `bookAppointment` kiểm tra `status = 'pending'` (không xét `expires_at`), khóa chặt slot cho tới khi sweeper đóng `expired` và mời ứng viên kế tiếp. |
| 9.2 | **Cách `slotService.updateSlot` trả thông tin chuyển trạng thái cho `doctors.routes.js` (`T08`)**: Giữ nguyên `updateSlot` hay sửa thẳng chữ ký? | Tránh làm vỡ contract `PUT /api/slots/:id` (`WL-BR-14`) hoặc caller cũ. | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án A]`**: Thêm wrapper mới (vd `updateSlotWithTransition`) cho `PUT /api/slots/:id` trả `{ slot, previousStatus }`, giữ nguyên chữ ký `updateSlot` trả `slot`. |
| 9.3 | **Trạng thái đóng offer và entry khi `acceptOffer` gặp xung đột lịch cá nhân (`T09`, `AC-02.4`)**: Đóng offer sang `declined` hay `revoked`, trạng thái entry và thông báo? | Ảnh hưởng trực tiếp đến trạng thái DB, loại trừ lặp slot và test của `AC-02.4`. | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án A]`**: Đóng offer sang `'declined'` (tận dụng loại trừ `declined` trên đúng slot ở `T05`), trả entry về `'waiting'`, không gửi thông báo `offer_revoked` (bệnh nhân nhận `409`), sau commit gọi engine mời ứng viên kế. |
| 9.4 | **Truyền `slotId` khi hủy entry đang `offered` (`T10`)**: Cách truyền từ `waitingListService` lên `waitingList.routes.js` mà không phá unit test Batch 2. | Nối hoàn chỉnh phần chuyển tiếp ứng viên khi hủy entry `offered` mà không đổi response API. | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án A]`**: Thêm wrapper/tùy chọn trả `{ entry, revokedSlotId }` cho `waitingList.routes.js` gọi `offerEngine.onSlotBecameAvailable(revokedSlotId)` sau commit; giữ nguyên `waitingListService.cancelEntry` trả `entry`. |
| 9.5 | **Vị trí gọi `startSweeper()` trong `server.js` (`T11`)**: Chạy trong `start()` hay khi export `app`? | Tránh làm treo hoặc nhiễu bộ test tích hợp `api.test.js` và `waitlist.test.js`. | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án A]`**: Chỉ gọi `offerEngine.startSweeper()` trong `start()` (`require.main === module`) và `stopSweeper()` khi nhận `SIGINT`/`SIGTERM`. |
| 9.6 | **Chi tiết contract API `T12` (`GET /api/my-offers` & `GET /api/offers`)**: Mặc định `status` của `my-offers` và tập trường join của `GET /api/offers`. | Đảm bảo đồng bộ với UI Lượt 3 (`T13`, `T14`) và test tích hợp `T12`. | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án A]`**: `GET /api/my-offers` không truyền `status` mặc định trả **tất cả** (mới nhất trước); `GET /api/offers` trả đầy đủ trường join (`patientName`, `doctorId`, `doctorName`, `specialization`, `room`, `date`, `startTime`, `endTime`, `preferredType`, `priority`). |
| 9.7 | **Nội dung `title` / `message` thông báo tiếng Việt ở `T08`, `T09`, `T11`**: Khóa cứng chuỗi mẫu hay theo chuẩn `SC-004`? | Đảm bảo nhất quán UX và assertion trong test. | Human / Tech Lead | **`[ĐÃ XÁC NHẬN — Phương án A]`**: Format tiếng Việt theo chuẩn `SC-004` (đủ bác sĩ, chuyên khoa, ngày/giờ, tên bệnh nhân cho `staff`, không lộ chi tiết kỹ thuật); test assert theo từ khóa/ý nghĩa. |
