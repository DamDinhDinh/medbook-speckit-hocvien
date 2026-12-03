# Development Context — T02 + T03 + T04 + T06: Nền nghiệp vụ & Phát hành Offer

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03 | **Vai trò**: Senior Full-Stack Software Engineer  
**Loại tài liệu**: Task Context (chỉ truy xuất thông tin, **không** sinh mã, **không** lập kế hoạch coding)

> Quy ước: mỗi mục trình bày theo 4 cột — **(1) Thành phần / thông tin**, **(2) Liên hệ với task**, **(3) Cách dùng / tái sử dụng / thay đổi**, **(4) Căn cứ**. Nội dung chưa đủ căn cứ được gắn nhãn **`[CẦN XÁC NHẬN]`**.

---

## 0. Coding Task

| Mục | Nội dung |
| --- | --- |
| **Task ID** | `T02 + T03 + T04 + T06` (Lượt 1 trong lộ trình implement tiếp theo) |
| **Task name** | Nền nghiệp vụ & Phát hành Offer (Config/TZ, Notifications, Waiting List CRUD, Offer Engine) |
| **Task objective** | **(T02)** Đọc/validate cấu hình môi trường (`OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`, `APP_TIMEZONE = Asia/Ho_Chi_Minh`) tại một chỗ và khai báo env trong `docker-compose.yml`. **(T03)** Xây dựng `notificationRepository`, `notificationService`, API `/api/notifications` hỗ trợ `notify(client, ...)` chạy được trong transaction của caller. **(T04)** Xây dựng CRUD & phân quyền danh sách chờ (`POST /api/waiting-list`, `GET /api/my-waiting-list`, `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`, `POST /api/waiting-list/:id/cancel`), thu hồi offer `pending` nếu hủy entry đang `offered` (phần chuyển tiếp ứng viên làm ở T10). **(T06)** Xây dựng `offerRepository` và `offerEngine.onSlotBecameAvailable(slotId)` phát hành đề xuất khi slot trống hoặc kết thúc vòng nếu hết ứng viên. |
| **Related User Story** | `US-01` (AC-01.1 → AC-01.4), `US-03` (AC-03.1 → AC-03.5), `US-04`, `US-05`, `US-07` |
| **Phụ thuộc đã hoàn thành** | `T01` (3 bảng mới + index trong `migrate.js`, `seed.js`), `T05` (`waitingListRepository.findBestCandidateForSlot`) |
| **Nguồn** | `bai-nop/day3/02-task-breakdown.md` §1 (T02, T03, T04, T06) và `bai-nop/day3/03-next-batches-plan.md` §3 (Lượt 1) |

---

## 1. Requirement, User Story và Acceptance Criteria liên quan

| # | Thông tin | Liên hệ với task | Cách dùng trong phạm vi task | Căn cứ |
| --- | --- | --- | --- | --- |
| 1.1 | **US-01** & **AC-01.1** — Bệnh nhân đăng ký vào danh sách chờ (chọn chuyên khoa, bác sĩ tùy chọn, hình thức khám, khoảng ngày tùy chọn) khi chưa có yêu cầu chờ đang hoạt động cho cùng mục tiêu. | Trọng tâm của **T04** (`POST /api/waiting-list`). | Tạo bản ghi `status = 'waiting'`, `priority = 'normal'`, trả `201 Created`; lỗi trùng mục tiêu đang mở trả `409`. | `day2/UserStories.md` US-01; `day2/AcceptanceCriteria.md` AC-01.1; `spec.md` FR-001 |
| 1.2 | **AC-01.2** — Bệnh nhân đang có yêu cầu chờ ở trạng thái `waiting` chủ động hủy yêu cầu của chính mình. | Trọng tâm của **T04** (`POST /api/waiting-list/:id/cancel`). | Chuyển `status` sang `'cancelled'` (`waiting → cancelled`), không còn được xét khi có slot trống. Nếu đang `offered`, thu hồi offer sang `'revoked'` (chuyển tiếp ứng viên thuộc T10). | `day2/AcceptanceCriteria.md` AC-01.2; `contracts/waiting-list-api.md` §2.5; `02-task-breakdown.md` T04 |
| 1.3 | **AC-01.3** — Bệnh nhân A gửi yêu cầu hủy bản ghi chờ của bệnh nhân B → từ chối `403` ở tầng service. | Kiểm tra quyền sở hữu ở **T04** (`waitingListService`) và tương tự cho **T03** (`notificationService`). | Kiểm tra `entry.patientId === req.user.patientId` (hoặc `notification.userId === req.user.id`) ở service; sai trả `403 { "error": "Không đủ quyền" }`. | `day2/AcceptanceCriteria.md` AC-01.3; `spec.md` FR-012; `WL-BR-12` |
| 1.4 | **AC-01.4** — Thiếu chuyên khoa hoặc chuyên khoa/bác sĩ không tồn tại (hoặc `doctorId` không thuộc `specializationId`, ngày sai định dạng, `desiredDateFrom > desiredDateTo`) → từ chối `400`/`404` tiếng Việt rõ ràng. | Validation đầu vào ở **T04** (`waitingListService`). | Validate trước/cùng bước kiểm tra tồn tại ở DB; không lộ tên bảng/SQL/stack trace. | `day2/AcceptanceCriteria.md` AC-01.4; `contracts/waiting-list-api.md` §2.1 |
| 1.5 | **US-03** & **AC-03.1** — Khi slot trống (còn `>= 30` phút), hệ thống chọn ứng viên phù hợp nhất, tạo offer `pending` (`X` phút) và gửi thông báo in-app. | Trọng tâm của **T06** (`offerEngine.onSlotBecameAvailable`), dùng lead time/TTL/timezone từ **T02**, `findBestCandidateForSlot` từ **T05**, và `notify` từ **T03**. | Gọi `findBestCandidateForSlot(slotId, OFFER_MIN_LEAD_MINUTES, { client, timezone: APP_TIMEZONE })`; nếu có ứng viên thì khóa entry, chuyển `offered`, tạo `appointment_offers` (`pending`), tạo thông báo `offer_created` trong cùng transaction. Phần tạm giữ slot khỏi API đặt lịch thuộc T07; hook từ hủy lịch/mở slot thuộc T08. | `day2/UserStories.md` US-03; `day2/AcceptanceCriteria.md` AC-03.1; `spec.md` FR-003, FR-004, FR-005 |
| 1.6 | **AC-03.2** & **AC-03.3** (phần kết thúc vòng) — Không có ứng viên phù hợp (trống từ đầu hoặc tất cả từ chối/hết hạn) → không tạo offer, slot giữ `available` công khai, gửi thông báo cho `staff`. | Nhánh không có ứng viên trong **T06** (`offerEngine.onSlotBecameAvailable`), gọi **T03**. | Nếu `findBestCandidateForSlot` trả `null`, không tạo offer (slot giữ `available`), gửi thông báo in-app cho tất cả tài khoản `role = 'staff'`. | `day2/AcceptanceCriteria.md` AC-03.2, AC-03.3; `spec.md` FR-009; `WL-BR-09` |
| 1.7 | **AC-03.4** — Slot còn `< 30` phút (hoặc đã qua giờ) theo múi giờ phòng khám `Asia/Ho_Chi_Minh` thì không kích hoạt điều phối. | Cấu hình `OFFER_MIN_LEAD_MINUTES` & `APP_TIMEZONE` ở **T02**; kiểm tra qua `findBestCandidateForSlot` trong **T06**. | **Lưu ý ranh giới**: `findBestCandidateForSlot` trả `null` khi `< 30` phút cũng giống trường hợp hết ứng viên; cần phân biệt để **không** gửi thông báo `waitlist_empty` khi slot sát giờ/đã qua giờ (xem mục 9.7). | `day2/AcceptanceCriteria.md` AC-03.4; `spec.md` FR-003; `WL-BR-03` |
| 1.8 | **AC-03.5** — Nhân viên chặn slot (`booked`) khi đang có offer `pending` → thu hồi `revoked` và thông báo bệnh nhân. | Liên quan phần **thu hồi offer & thông báo** (`offer_revoked`) ở **T03** / **T04** (khi hủy entry đang `offered`). | Phần hook `updateSlot` → `offerEngine.onSlotBlocked(slotId)` thuộc T08; T03 cung cấp hạ tầng `notify(client, ...)` cho `offer_revoked`, T04 thu hồi offer khi hủy entry `offered`. | `day2/AcceptanceCriteria.md` AC-03.5; `spec.md` FR-007 |
| 1.9 | **US-04** — Nhân viên xem toàn bộ danh sách chờ có bộ lọc (`specializationId`, `doctorId`, `priority`, `status`), tạo hộ bệnh nhân và gán/đổi mức ưu tiên y tế (`urgent`/`high`/`normal`). | Trọng tâm của **T04** (`GET /api/waiting-list`, `POST /api/waiting-list` cho `staff`, `PATCH /api/waiting-list/:id/priority`). | Ghi nhận `priority_reason`, `priority_updated_by`, `priority_updated_at`; chặn `patient` tự gửi `priority != 'normal'` (`403`). | `day2/UserStories.md` US-04; `spec.md` FR-001, FR-002, FR-012 |
| 1.10 | **US-05** & **FR-013** — Lưu và cung cấp thông báo in-app cho `patient` và `staff`, hỗ trợ xem hộp thông báo và đánh dấu đã đọc. | Trọng tâm của **T03** (`GET /api/notifications`, `POST /api/notifications/:id/read`) và được **T06** gọi phát thông báo. | Lưu ở bảng `notifications`; hỗ trợ lọc `unreadOnly=true|false` và `markAsRead` có kiểm tra sở hữu `user_id`. | `day2/UserStories.md` US-05; `spec.md` FR-013; `WL-BR-13` |
| 1.11 | **US-07** — Cấu hình thời hạn phản hồi `X` phút (`OFFER_TTL_MINUTES`) qua biến môi trường, không qua UI quản trị. | Trọng tâm của **T02** (`OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`, `APP_TIMEZONE`). | Đọc/validate biến môi trường tập trung; khai báo env trong `docker-compose.yml`. | `day2/UserStories.md` US-07; `spec.md` Clarifications 2026-11-25 & FR-005 |
| 1.12 | **FR-014** — Giữ nguyên 16 endpoint cũ và 14 test cũ (`tests/api.test.js`) đạt 100%. | Ràng buộc toàn task (gắn 3 router mới vào `server.js`). | Không sửa 16 endpoint cũ, không sửa `slotRepository.js`/`appointmentService.js`/`slotService.js` trong lượt này; chạy `npm test` đảm bảo 14/14 test cũ xanh. | `WL-BR-14`; Constitution I |

---

## 2. Business Rules cần hiện thực

| # | Rule | Liên hệ với task | Cách hiện thực trong phạm vi task | Căn cứ |
| --- | --- | --- | --- | --- |
| 2.1 | **WL-BR-01** — Đăng ký danh sách chờ | **T04** | Bệnh nhân tự đăng ký (`patientId` lấy từ `req.user.patientId`) hoặc `staff` đăng ký hộ (`patientId` bắt buộc trong body). Bắt buộc `specializationId`; tùy chọn `doctorId` (phải thuộc `specializationId`), `preferredType` (`in_person`/`online`, mặc định `in_person`), `desiredDateFrom`/`desiredDateTo` (`YYYY-MM-DD`, `from <= to`). `created_by_user_id = req.user.id`. | `BusinessRules.md` WL-BR-01; `spec.md` FR-001; `contracts/waiting-list-api.md` §2.1 |
| 2.2 | **WL-BR-02** — Kiểm soát mức ưu tiên y tế | **T04** | 3 mức `urgent > high > normal`. Nếu caller là `patient` và gửi `priority` khác `'normal'` (khi có truyền `priority`) → từ chối `403 { "error": "Chỉ nhân viên mới được gán mức ưu tiên y tế" }`. Chỉ `staff` được gán khi tạo hộ hoặc cập nhật qua `PATCH /api/waiting-list/:id/priority` (lưu `priority_reason`, `priority_updated_by`, `priority_updated_at`; từ chối `409` nếu entry đã `fulfilled` hoặc `cancelled`). | `BusinessRules.md` WL-BR-02; `spec.md` FR-002; `contracts/waiting-list-api.md` §2.1, §2.4; `03-requirement-review-notes.md` G-06 |
| 2.3 | **WL-BR-03** — Lead time tối thiểu `30` phút & múi giờ `Asia/Ho_Chi_Minh` | **T02**, **T06** | T02 đọc/validate `OFFER_MIN_LEAD_MINUTES` (mặc định `30`) và `APP_TIMEZONE` (mặc định `Asia/Ho_Chi_Minh`). T06 truyền các giá trị này xuống `findBestCandidateForSlot` (SQL dùng `now()` tại DB). | `BusinessRules.md` WL-BR-03; `spec.md` FR-003; `02-task-breakdown.md` T02 |
| 2.4 | **WL-BR-04** — Điều kiện khớp & xếp hạng ứng viên | **T04** (danh sách chờ cho staff), **T06** (gọi T05) | `GET /api/waiting-list` (staff) sắp theo thứ tự ưu tiên y tế giảm dần (`urgent > high > normal`) → `created_at ASC` → `id ASC`; `GET /api/my-waiting-list` (patient) sắp theo `created_at DESC`. T06 tái sử dụng `findBestCandidateForSlot` đã có ở T05. | `contracts/waiting-list-api.md` §2.2, §2.3; `WL-BR-04` |
| 2.5 | **WL-BR-05** — Phát hành đề xuất & TTL `X` phút | **T02**, **T06** | T02 đọc/validate `OFFER_TTL_MINUTES` (mặc định `15`). T06 tạo `appointment_offers` (`status = 'pending'`, `expires_at = now() + TTL * interval '1 minute'`), chuyển `waiting_list_entries.status` từ `'waiting'` sang `'offered'`, và gọi `notify(client, ...)` trong cùng transaction để gửi thông báo `offer_created` cho bệnh nhân. | `BusinessRules.md` WL-BR-05; `data-model.md` §2.2; `day2/Activity2-…md` §5.1 rủi ro 2 |
| 2.6 | **WL-BR-09** — Kết thúc khi hết ứng viên | **T06**, **T03** | Khi `offerEngine.onSlotBecameAvailable(slotId)` không tìm được ứng viên phù hợp (và slot đang `available`, chưa có `pending` offer, đủ lead time): không tạo offer, slot giữ `available` công khai, gửi thông báo cho tất cả `users` có `role = 'staff'`. | `BusinessRules.md` WL-BR-09; `spec.md` FR-009; `03-requirement-review-notes.md` G-05 |
| 2.7 | **WL-BR-11** — An toàn đồng thời khi phát hành offer | **T06** | `offerEngine.onSlotBecameAvailable(slotId)` mở transaction riêng (`getClient()`), khóa slot (`FOR UPDATE`), kiểm tra `slot.status === 'available'` và chưa có `pending` offer (`findPendingBySlotForUpdate`), khóa dòng `waiting_list_entries` (`waiting → offered`) có điều kiện. Nếu chèn `appointment_offers` gặp lỗi unique `one_pending_offer_per_slot` (`23505`), coi là đã có offer, rollback an toàn và không ném lỗi. | `02-task-breakdown.md` T06; Constitution V; `data-model.md` §2.2 |
| 2.8 | **WL-BR-12** — Phân quyền & kiểm tra quyền sở hữu ở service | **T03**, **T04** | Route gắn `demoAuth` và `requireRole(...)` đúng vai trò; service kiểm tra sở hữu bản ghi (`entry.patientId === req.user.patientId` khi `patient` hủy entry; `notification.userId === req.user.id` khi `markAsRead`) và trả `403` nếu vi phạm. | `BusinessRules.md` WL-BR-12; `contracts/waiting-list-api.md` §1, §2.5, §4.2 |
| 2.9 | **WL-BR-13** — Thông báo trong ứng dụng | **T03**, **T06** | Lưu thông báo tại bảng `notifications`; hỗ trợ tạo trong transaction của caller (`notify(client, ...)`), liệt kê theo `user_id` (`unreadOnly`), và đánh dấu đã đọc (`is_read = true`, `read_at = now()`). Không gửi SMS/email. | `BusinessRules.md` WL-BR-13; `spec.md` FR-013; `02-task-breakdown.md` T03 |
| 2.10 | **WL-BR-14** — Bảo toàn hệ thống hiện có | Toàn task | Không sửa hợp đồng 16 endpoint cũ và 6 bảng cũ; 14 test trong `tests/api.test.js` phải xanh. | `BusinessRules.md` WL-BR-14; Constitution I |

---

## 3. Module, màn hình hoặc UI component liên quan

| # | Thành phần | Liên hệ | Cách dùng | Căn cứ |
| --- | --- | --- | --- | --- |
| 3.1 | **Không có** màn hình / UI component. | Task chỉ thuộc backend + cấu hình triển khai; UI thuộc T13, T14. | Không chạm `medbook/public/`. | `02-task-breakdown.md` T13, T14; `03-next-batches-plan.md` §3 Lượt 1 |
| 3.2 | Module **Config / Deploy** (`medbook/docker-compose.yml`, module config mới). | Chứa cấu hình môi trường & múi giờ (**T02**). | Xem mục 4, 6, 9.1. | `02-task-breakdown.md` T02 |
| 3.3 | Module **Routes / Services / Repositories** (`src/routes/`, `src/services/`, `src/repositories/`) và `server.js`. | Ba tầng nghiệp vụ của **T03**, **T04**, **T06**. | Tuân thủ `route → service → repository`; `offerEngine` là module điều phối trong `src/services/` chỉ gọi repository. | Constitution III; `plan.md` §Project Structure |

---

## 4. Service, API hoặc utility có thể tái sử dụng hoặc cần thay đổi

| # | Thành phần | Liên hệ | Cách dùng / thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.1 | `src/db/pool.js` — `query(sql, params)`, `getClient()`, `pool` | Kết nối DB cho các repository mới và transaction trong `waitingListService`, `offerEngine`. | **Tái sử dụng** nguyên trạng. | `pool.js`; ADR-006 |
| 4.2 | `src/errors.js` — `httpError(statusCode, message)` | Chuẩn hóa lỗi `400/403/404/409` tiếng Việt ở tầng service. | **Tái sử dụng** nguyên trạng. | `errors.js`; `appointmentService.js` |
| 4.3 | `src/utils/validate.js` — `toInt(value, fallback)`, `required(value, name)` | Parse ID, `specializationId`, `doctorId`, `patientId` và kiểm tra trường bắt buộc. | **Tái sử dụng**; có thể bổ sung helper validate ngày `YYYY-MM-DD` / enum nếu cần (hoặc validate trong `waitingListService` — xem mục 9.4). | `validate.js`; `appointmentService.js` |
| 4.4 | `src/middleware/demoAuth.js` & `src/middleware/requireRole.js` | Xác thực `X-Demo-User-Id` và chặn vai trò `patient` / `staff` ở các route mới. | **Tái sử dụng** nguyên trạng. | `demoAuth.js`; `requireRole.js`; `contracts/waiting-list-api.md` §1 |
| 4.5 | `src/repositories/slotRepository.js` — `findForUpdate(client, slotId)`, `findDetailedById(id)` | **T06** cần khóa dòng slot và đọc thông tin bác sĩ/chuyên khoa/ngày/giờ để đưa vào nội dung thông báo. | **Tái sử dụng** `findForUpdate` (và `findDetailedById` hoặc truy vấn đọc slot kèm `client` nếu cần trong transaction). **Không sửa** `listAvailable` / `listAvailableByDoctor` (thuộc T07). | `slotRepository.js`; `03-next-batches-plan.md` §2 |
| 4.6 | `src/repositories/userRepository.js` | Tìm `userId` của bệnh nhân (khi `offerEngine` gửi thông báo) hoặc kiểm tra bệnh nhân/chuyên khoa/bác sĩ tồn tại ở **T04**. | **Kiểm tra / mở rộng nếu cần**: hiện `userRepository.js` chỉ có `listDemoUsers`, `findPublicById`, `findForLoginByEmail` (chưa có `findByPatientId`); `doctorRepository.js` chưa có `findDoctorById` / `findSpecializationById` / kiểm tra `patients(id)`. Cần bổ sung hàm đọc hoặc đặt trong repository phù hợp (xem mục 9.6). | `userRepository.js`; `doctorRepository.js` |
| 4.7 | Module config mới **[MỚI — T02]** + `medbook/docker-compose.yml` **[SỬA — T02]** | Đọc/validate `OFFER_TTL_MINUTES` (15), `OFFER_MIN_LEAD_MINUTES` (30), `OFFER_SWEEP_INTERVAL_MS` (15000), `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`). | Tạo module config dùng chung cho `T06` (và `T11` sau này); thêm 4 biến môi trường vào service `app` trong `docker-compose.yml`. Tên file & hành vi khi env invalid: `[CẦN XÁC NHẬN]` (mục 9.1). | `02-task-breakdown.md` T02; `docker-compose.yml` |
| 4.8 | `src/repositories/notificationRepository.js`, `src/services/notificationService.js`, `src/routes/notifications.routes.js` **[MỚI — T03]** | Lưu, liệt kê (`GET /api/notifications`), đánh dấu đã đọc (`POST /api/notifications/:id/read`), và hàm `notify(client, ...)` chạy trong transaction của caller (**T06**, **T04**). | Tạo mới 3 file theo chuẩn 3 tầng. Chi tiết chữ ký `notify` & template nội dung: `[CẦN XÁC NHẬN]` (mục 9.2). | `02-task-breakdown.md` T03; `contracts/waiting-list-api.md` §4 |
| 4.9 | `src/repositories/waitingListRepository.js` **[MỞ RỘNG — T04]** | Hiện mới có `findBestCandidateForSlot` (T05). | Giữ nguyên `findBestCandidateForSlot`; bổ sung CRUD (`create`, `findById`, `findByIdForUpdate`, `listByPatient`, `listForStaff`, `updatePriority`, `updateStatusConditional`) phục vụ T04 và T06. | `waitingListRepository.js`; `02-task-breakdown.md` T04 |
| 4.10 | `src/services/waitingListService.js`, `src/routes/waitingList.routes.js` **[MỚI — T04]** | Xử lý `POST /api/waiting-list`, `GET /api/my-waiting-list`, `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`, `POST /api/waiting-list/:id/cancel`. | Tạo mới; thu hồi offer `pending → revoked` khi hủy entry đang `offered` (không gọi `onSlotBecameAvailable` chuyển tiếp vì thuộc T10). | `02-task-breakdown.md` T04, T10; `contracts/waiting-list-api.md` §2 |
| 4.11 | `src/repositories/offerRepository.js`, `src/services/offerEngine.js` **[MỚI — T06]** | `offerRepository` tạo offer, `findPendingBySlotForUpdate`, `revokePendingByWaitingEntryId` (hỗ trợ T04 khi hủy entry `offered`); `offerEngine.onSlotBecameAvailable(slotId)` điều phối phát hành offer hoặc thông báo hết ứng viên. | Tạo mới; không giữ state RAM; chỉ gọi repository và `getClient()`. Phần `sweepExpiredOffers` thuộc T11, `onSlotBlocked` thuộc T08. | `02-task-breakdown.md` T06; `plan.md` §Project Structure |
| 4.12 | `medbook/server.js` **[SỬA — T03, T04]** | Gắn `waitingListRoutes` và `notificationRoutes` dưới `/api`. | Thêm `app.use("/api", ...)` trước middleware `404` `/api`. Chưa gắn `startSweeper()` (thuộc T11) và `offers.routes.js` (thuộc T09/T10/T12). | `server.js` dòng 26–32; `02-task-breakdown.md` T03, T04 |

---

## 5. Data entity, DTO và trạng thái dữ liệu liên quan

### 5.1. Bảng sử dụng từ T01 (đã có trong `src/db/migrate.js`)

| Bảng | Cột & ràng buộc chính | Liên hệ với task | Căn cứ |
| --- | --- | --- | --- |
| `waiting_list_entries` | `id`, `patient_id`, `specialization_id`, `doctor_id` (null), `preferred_type` (`in_person`/`online`), `desired_date_from`, `desired_date_to` (`CHECK from <= to`), `priority` (`urgent`/`high`/`normal`, default `'normal'`), `priority_reason`, `priority_updated_by`, `priority_updated_at`, `status` (`waiting`/`offered`/`fulfilled`/`cancelled`), `created_by_user_id`, `created_at`, `updated_at`. Partial unique index `one_active_waiting_entry_per_patient_target` (`where status in ('waiting', 'offered')`). | **T04** CRUD; **T06** đọc ứng viên & cập nhật `waiting → offered`. | `migrate.js` dòng 57–81; `data-model.md` §2.1 |
| `appointment_offers` | `id`, `slot_id`, `waiting_entry_id`, `patient_id`, `appointment_id` (null), `status` (`pending`/`accepted`/`declined`/`expired`/`revoked`, default `'pending'`), `expires_at` (`timestamptz`), `responded_at`, `created_at`. Partial unique index `one_pending_offer_per_slot` (`where status = 'pending'`). | **T06** tạo `pending` offer & kiểm tra `findPendingBySlotForUpdate`; **T04** thu hồi `pending → revoked` khi hủy entry đang `offered`. | `migrate.js` dòng 83–107; `data-model.md` §2.2 |
| `notifications` | `id`, `user_id`, `event_type` (`varchar(50)`), `title` (`varchar(200)`), `message` (`text`), `related_entity_type` (`varchar(30)`), `related_entity_id` (`integer`), `is_read` (default `false`), `read_at` (`timestamptz`), `created_at` (`timestamptz`). Index `idx_notifications_user_created`. | **T03** CRUD & `notify(client, ...)`; **T06** tạo thông báo `offer_created`, `waitlist_empty` / `waitlist_no_candidate`. | `migrate.js` dòng 109–123; `data-model.md` §2.3 |
| `slots`, `doctors`, `specializations`, `patients`, `users` | Các bảng hiện có (không sửa schema). | **T04** kiểm tra tồn tại `specializationId`, `doctorId`, `patientId` và lấy tên hiển thị trong DTO; **T06** khóa `slots`, nối `doctors`/`specializations` lấy thông tin thông báo, lấy `users.id` của bệnh nhân và danh sách `users` có `role = 'staff'`. | `migrate.js` dòng 5–42 |

### 5.2. Chuyển trạng thái dữ liệu trong phạm vi task

| Thực thể | Chuyển đổi trạng thái | Điều kiện & hành động kèm theo | Căn cứ |
| --- | --- | --- | --- |
| `WaitingListEntry.status` | `(tạo mới) → 'waiting'` | **T04** `POST /api/waiting-list`. | `data-model.md` §2.1 |
| `WaitingListEntry.status` | `'waiting' → 'offered'` | **T06** trong transaction khi phát hành `AppointmentOffer` cho ứng viên. | `data-model.md` §2.1 |
| `WaitingListEntry.status` | `'waiting' / 'offered' → 'cancelled'` | **T04** `POST /api/waiting-list/:id/cancel` (từ chối `409` nếu đã `fulfilled` hoặc `cancelled`). | `data-model.md` §2.1; `contracts/waiting-list-api.md` §2.5 |
| `AppointmentOffer.status` | `(tạo mới) → 'pending'` | **T06** với `expires_at = now() + interval '<OFFER_TTL_MINUTES> minutes'`. | `data-model.md` §2.2 |
| `AppointmentOffer.status` | `'pending' → 'revoked'` | **T04** khi hủy entry đang `offered` (cập nhật `responded_at = now()`). | `data-model.md` §2.2; `02-task-breakdown.md` T04 |
| `Notification.is_read` | `false → true` | **T03** `POST /api/notifications/:id/read` (cập nhật `read_at = now()`). | `contracts/waiting-list-api.md` §4.2 |

### 5.3. DTO đầu vào / đầu ra (API Contracts)

| Endpoint / Hàm | DTO / Shape dữ liệu | Ghi chú đối chiếu | Căn cứ |
| --- | --- | --- | --- |
| `GET /api/notifications` | `{ data: [{ id, eventType, title, message, relatedEntityType, relatedEntityId, isRead, readAt, createdAt }] }` | Đổi tên cột sang `camelCase` trong SQL. Hỗ trợ `?unreadOnly=true|false`. | `contracts/waiting-list-api.md` §4.1 |
| `POST /api/notifications/:id/read` | `{ data: { id, isRead: true, readAt } }` | `403` nếu không phải chủ sở hữu, `404` nếu không tồn tại. | `contracts/waiting-list-api.md` §4.2 |
| `POST /api/waiting-list` | Input: `{ specializationId, doctorId?, preferredType?, desiredDateFrom?, desiredDateTo?, patientId?, priority?, priorityReason? }`. Output `201`: `{ data: { id, patientId, patientName, specializationId, specialization, doctorId, doctorName, preferredType, desiredDateFrom, desiredDateTo, priority, priorityReason, status, createdAt } }`. | `createdAt` trong ví dụ §2.1 là `"2026-11-26 23:20"` (khác ISO ở §3.1/§4.1) → `[CẦN XÁC NHẬN]` (mục 9.4). | `contracts/waiting-list-api.md` §2.1 |
| `GET /api/my-waiting-list` & `GET /api/waiting-list` | `{ data: [ ...WaitingListEntry ] }`. `GET /api/waiting-list` hỗ trợ filter `specializationId`, `doctorId`, `priority`, `status`. | `my-waiting-list` sắp `created_at desc`; `waiting-list` (staff) sắp `priority` (`urgent > high > normal`), `created_at asc`, `id asc`. | `contracts/waiting-list-api.md` §2.2, §2.3 |
| `PATCH /api/waiting-list/:id/priority` | Input: `{ priority, priorityReason? }`. Output: `{ data: { ...WaitingListEntry } }`. | Chỉ `staff`; `400` nếu thiếu/sai `priority`; `404` không tìm thấy; `409` nếu đã `fulfilled`/`cancelled`. | `contracts/waiting-list-api.md` §2.4 |
| `POST /api/waiting-list/:id/cancel` | `{ data: { ...WaitingListEntry, status: "cancelled" } }` | `403` nếu `patient` hủy của người khác; `404` không tìm thấy; `409` nếu đã `fulfilled`/`cancelled`. | `contracts/waiting-list-api.md` §2.5 |

---

## 6. Source code hoặc file hiện có cần xem xét

| # | File | Liên hệ | Hành động | Căn cứ |
| --- | --- | --- | --- | --- |
| 6.1 | `medbook/docker-compose.yml` | Khai báo env cho container `app`. | **Sửa** — thêm `OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`, `APP_TIMEZONE`. | `02-task-breakdown.md` T02 |
| 6.2 | `medbook/.env.example` | Tài liệu mẫu biến môi trường local. | **Cân nhắc cập nhật** cho đồng bộ với `docker-compose.yml` (`[CẦN XÁC NHẬN]` mục 9.1). | `.env.example` |
| 6.3 | `medbook/server.js` | Điểm gắn router `/api` và export `app`, `pool`, `migrateAndSeed` cho test. | **Sửa** — gắn `notifications.routes.js` và `waitingList.routes.js`. | `server.js`; `02-task-breakdown.md` T03, T04 |
| 6.4 | `medbook/src/repositories/waitingListRepository.js` | Đã có `findBestCandidateForSlot` (T05). | **Sửa (mở rộng)** — thêm CRUD cho T04 và khóa/cập nhật trạng thái cho T06; giữ nguyên `findBestCandidateForSlot`. | `waitingListRepository.js`; `03-next-batches-plan.md` |
| 6.5 | `medbook/src/repositories/slotRepository.js` | Mẫu `slotSelect`, `findForUpdate`, `findDetailedById`. | **Chỉ đọc / tái sử dụng** — **không sửa** (T07 mới sửa). | `slotRepository.js`; `03-next-batches-plan.md` |
| 6.6 | `medbook/src/repositories/userRepository.js`, `doctorRepository.js` | Tra cứu `users` (`patient_id`, `role = 'staff'`) và `doctors`/`specializations`. | **Xem xét / mở rộng** thêm hàm tra cứu nếu cần (mục 9.6). | `userRepository.js`; `doctorRepository.js` |
| 6.7 | `medbook/src/services/appointmentService.js` | Mẫu chuẩn viết service dùng `getClient()`, `begin`/`commit`/`rollback`, `finally { client.release() }`, `httpError`, kiểm tra quyền sở hữu `403`. | **Chỉ tham khảo**, **không sửa** (T07 mới sửa `bookAppointment`). | `appointmentService.js`; ADR-006 |
| 6.8 | `medbook/src/routes/appointments.routes.js` | Mẫu viết route chuẩn (3–5 dòng, `demoAuth`, `requireRole`, `try { ... } catch (error) { next(error); }`). | **Chỉ tham khảo**, **không sửa** (T08 mới gắn hook). | `appointments.routes.js`; ADR-006 |
| 6.9 | `medbook/src/db/migrate.js` | Kiểm tra tên cột, kiểu dữ liệu, `CHECK` và tên `UNIQUE INDEX` (`one_active_waiting_entry_per_patient_target`, `one_pending_offer_per_slot`). | **Chỉ đọc**, **không sửa**. | `migrate.js` |
| 6.10 | `medbook/tests/api.test.js` & `medbook/tests/waitlist.test.js` | `api.test.js` chứa 14 test cũ; `waitlist.test.js` chứa helper test T01+T05 (`addSlot`, `addSlotIn`, `addEntry`, `addOffer`). | **Chỉ đọc** `api.test.js` và chạy `npm test` kiểm tra không hồi quy; bổ sung test tích hợp cho T02/T03/T04/T06 (vị trí file test xem mục 9.8). | Constitution I; `02-task-breakdown.md` §1 |

---

## 7. Coding conventions và technical constraints

| # | Quy ước / ràng buộc | Liên hệ | Cách áp dụng | Căn cứ |
| --- | --- | --- | --- | --- |
| 7.1 | **0 dependency runtime mới**: chỉ dùng `express` (`^4.19.2`) và `pg` (`^8.12.0`). | Module config (T02), mọi service/repo mới (T03, T04, T06). | Không cài `dotenv`, `zod`, `joi`, `dayjs`/`luxon`... Validate env và ngày `YYYY-MM-DD` bằng JS thuần. | Constitution II; `package.json` |
| 7.2 | **Kiến trúc 3 tầng `route → service → repository`**, không nhảy tầng, service không gọi service khác. | Toàn bộ T03, T04, T06. | Route chỉ đọc `req` và gọi service; Service chứa validation, quyền sở hữu, quản lý transaction; Repository chỉ chứa SQL. `offerEngine` chỉ gọi xuống repository (`waitingListRepository`, `offerRepository`, `slotRepository`, `notificationRepository`, `userRepository`), không gọi service khác. | Constitution III; ADR-006; `plan.md` §Constitution Check |
| 7.3 | **SQL thuần tham số hóa `$1, $2, ...`**, không ORM/query builder, không nối chuỗi giá trị. | `notificationRepository`, `waitingListRepository`, `offerRepository`. | Mọi điều kiện lọc động (`GET /api/waiting-list`, `unreadOnly`) dùng mảng `params` và placeholder `$${params.length}` như `slotRepository.listAllUpcoming`. | Constitution IV; ADR-001 |
| 7.4 | **Đổi tên cột sang `camelCase` ngay trong SQL** bằng `AS "..."`, gom câu `SELECT` dùng chung thành helper. | `notificationRepository`, `waitingListRepository`, `offerRepository`. | Áp dụng thống nhất để không cần mapper JS riêng. | ADR-001 quy ước 2 & 3 |
| 7.5 | **Quản lý transaction & khóa dòng `FOR UPDATE`**: repository nhận `client` từ service/engine cho hàm chạy trong transaction. | `waitingListService.cancel` (khi hủy `offered`), `offerEngine.onSlotBecameAvailable`. | Luôn dùng `try { await client.query("begin"); ... await client.query("commit"); } catch (e) { await client.query("rollback"); throw e; } finally { client.release(); }`. | ADR-006; Constitution V; `appointmentService.js` |
| 7.6 | **Mọi so sánh thời gian chạy trong DB bằng `now()`**, kết hợp `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) khi quy đổi `slots.date + start_time`. | T02, T06. | Không lấy `new Date()` ở Node để tính `expires_at` hay kiểm tra lead time; dùng `now() + $n * interval '1 minute'` trong SQL. | `02-task-breakdown.md` T02; `RequirementReview.md` R-03 |
| 7.7 | **Thông báo lỗi tiếng Việt an toàn**: trả `400/403/404/409` bằng `httpError`, không lộ SQL, tên bảng, stack trace. | T03, T04. | Bắt lỗi unique constraint PG (`error.code === "23505"`) ở service để dịch sang `409` tiếng Việt rõ ràng (`one_active_waiting_entry_per_patient_target`), không để lọt lỗi `pg` thành `500`. | Constitution "Thông báo lỗi an toàn"; `contracts/waiting-list-api.md` §1, §2.1 |
| 7.8 | **ESLint & Node/PG version**: CommonJS cho backend, `semi: "always"`, `no-unused-vars` (`^_`), Node.js 20, PostgreSQL 16. | Toàn bộ file mới/sửa. | Chạy `npm run lint` sau khi code. | `.eslintrc.json`; `plan.md` §Technical Context |
| 7.9 | **Kiểm thử từ AC**: mỗi AC có test tích hợp trên HTTP thật + PostgreSQL thật, bao gồm test phân quyền `403`. | T03, T04, T06. | Chạy `npm test` (`node --test --test-concurrency=1 tests/*.test.js`). | Constitution VIII; `package.json` |

---

## 8. Dependencies và technical risks

### 8.1. Dependencies

| # | Dependency | Liên hệ | Căn cứ |
| --- | --- | --- | --- |
| D-1 | **T01 + T05 (đã hoàn thành)**: 3 bảng mới, index ràng buộc và `findBestCandidateForSlot` trong `waitingListRepository.js`. | Đầu vào trực tiếp của T03, T04, T06. | `03-next-batches-plan.md` §1 |
| D-2 | **PostgreSQL 16 & `DATABASE_URL`**: chạy test tích hợp trên DB thật (`localhost:55432` hoặc `db:5432` trong Docker). | Chạy `npm test`. | `pool.js`; `docker-compose.yml` |
| D-3 | **Phụ thuộc nội bộ lượt này**: `T06` phụ thuộc `T02` (config TTL, lead time, timezone) và `T03` (`notify(client, ...)`). `T04` mở rộng `waitingListRepository.js` và có thể dùng `offerRepository` (thu hồi offer khi hủy entry `offered`). | Thứ tự triển khai hợp lý trong lượt: `T02` → `T03` → `T04` → `T06`. | `02-task-breakdown.md` §1, §2 |
| D-4 | **T07–T12 (Lượt 2) phụ thuộc lượt này**: `T08` gọi `offerEngine.onSlotBecameAvailable`; `T10` nối tiếp hủy entry `offered` từ T04; `T11` dùng config từ T02 và `offerRepository`/`offerEngine` từ T06. | Giao diện hàm của T02, T03, T04, T06 cần ổn định cho Lượt 2. | `03-next-batches-plan.md` §3 |

### 8.2. Technical risks

| # | Rủi ro | Liên hệ | Hướng xử lý trong phạm vi | Căn cứ |
| --- | --- | --- | --- | --- |
| R-1 | **Lỗi `25P02` (current transaction is aborted) khi bắt `23505` trong transaction**: nếu `offerEngine.onSlotBecameAvailable` chèn `appointment_offers` và đụng `one_pending_offer_per_slot` (`23505`), transaction đã bị PostgreSQL đánh dấu lỗi; không thể tiếp tục `COMMIT` phần trước đó. | **T06** | Khi bắt `23505` trên `one_pending_offer_per_slot`, chạy `ROLLBACK` toàn bộ transaction (hủy cả bước chuyển `waiting → offered` và `INSERT notifications`) và trả về trạng thái "đã có offer / bỏ qua", không ném lỗi. | `02-task-breakdown.md` T06; PostgreSQL transaction semantics |
| R-2 | **Lệch `patients.id` và `users.id` khi gửi thông báo**: `waiting_list_entries` và `appointment_offers` lưu `patient_id` (`patients.id`), trong khi `notifications.user_id` tham chiếu `users.id`. | **T03**, **T06** (và **T04** nếu thông báo thu hồi) | Phải ánh xạ `patient_id → users.id` (`WHERE patient_id = $1`) trước khi gọi `notify`, tránh truyền nhầm `patientId` làm `userId` (sẽ sai người nhận hoặc lỗi FK). | `migrate.js` dòng 17, 111; `seed.js` |
| R-3 | **Lệch múi giờ `APP_TIMEZONE` trong Docker / local**: container Node/PG chạy UTC nhưng `slots.date + start_time` là giờ địa phương `Asia/Ho_Chi_Minh`. | **T02**, **T06** | T02 cấu hình `APP_TIMEZONE` mặc định `'Asia/Ho_Chi_Minh'`; T06 truyền `timezone` vào `findBestCandidateForSlot` (đã dùng `at time zone $3`). | `RequirementReview.md` R-03; `waitingListRepository.js` dòng 22 |
| R-4 | **Validate ngày `YYYY-MM-DD` giả**: chuỗi `"2026-02-31"` khớp regex `\d{4}-\d{2}-\d{2}` nhưng PostgreSQL ném lỗi `22008` (`date/time field value out of range`), dễ lọt thành `500`. | **T04** (`desiredDateFrom`, `desiredDateTo`) | Kiểm tra ngày hợp lệ thực sự trên lịch (sau regex, kiểm tra `Date` hoặc năm/tháng/ngày khớp lại) và trả `400` tiếng Việt. | `contracts/waiting-list-api.md` §2.1 |
| R-5 | **`POST /api/waiting-list` đồng thời từ cùng bệnh nhân**: hai request gửi cùng lúc vượt qua kiểm tra ở service trước khi insert. | **T04** | Bắt lỗi `23505` từ partial unique index `one_active_waiting_entry_per_patient_target` và trả `409` tiếng Việt. | Constitution V; `contracts/waiting-list-api.md` §2.1 |
| R-6 | **Chưa có bảo vệ T07 khi test T06**: vì T07 (`bookAppointment` chặn slot đang có offer `pending`) chưa làm ở lượt này, nên slot có offer `pending` do T06 tạo tạm thời chưa bị chặn ở API đặt lịch cũ. | **T06** | Đúng phạm vi tách lượt đã chốt trong `03-next-batches-plan.md` §2.4; không sửa `slotRepository`/`appointmentService` trong lượt này. | `03-next-batches-plan.md` §2.4, §3 Lượt 1 |

---

## 9. Assumptions, thông tin còn thiếu và câu hỏi cần Human xác nhận

| # | Nội dung | Vì sao quan trọng | Ai trả lời | Trạng thái |
| --- | --- | --- | --- | --- |
| 9.1 | **Tên file config (T02), hành vi khi env sai & cập nhật `.env.example`**: `02-task-breakdown.md` T02 chỉ ghi "module cấu hình dùng chung", `plan.md` không đặt tên file. Chưa rõ: (a) đặt ở `src/config/env.js` hay `src/config.js`; (b) khi biến môi trường sai định dạng (ví dụ `OFFER_TTL_MINUTES <= 0` hoặc `APP_TIMEZONE` không hợp lệ) thì throw lỗi lúc khởi động hay fallback mặc định; (c) có cập nhật `.env.example` cùng `docker-compose.yml` không? | T06 và T11 cùng import module này; hành vi lỗi ảnh hưởng test cấu hình US-07. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.2 | **Chữ ký hàm `notify(client, ...)` và mẫu nội dung thông báo (T03, T06)**: `02-task-breakdown.md` T03 nêu `notify(client, ...)` hỗ trợ chạy trong transaction của caller, nhưng chưa chốt chữ ký cụ thể (tham số object, tách `notifyUser` / `notifyStaff` hay gộp) và template `title`/`message` tiếng Việt cho `offer_created`, `offer_revoked`, `waitlist_empty`, `waitlist_no_candidate` (chỉ có 1 ví dụ `offer_created` ở `contracts/waiting-list-api.md` §4.1). | Giao diện dùng chung cho T06 (lượt này) và T08, T09, T11 (lượt sau). | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.3 | **Phân biệt `waitlist_empty` vs `waitlist_no_candidate` trong `onSlotBecameAvailable` (T06)**: `data-model.md` §2.3 và `03-requirement-review-notes.md` C-05 có 2 mã sự kiện (`waitlist_empty`: trống từ đầu; `waitlist_no_candidate`: tất cả từ chối/hết hạn). Trong T06, khi `findBestCandidateForSlot` trả `null`, engine có truy vấn `appointment_offers` của `slot_id` để phân biệt 2 mã này không? | Đảm bảo đúng `event_type` và thông điệp cho `staff` theo `C-05`. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.4 | **Định dạng `createdAt` của `WaitingListEntry` và ràng buộc ngày quá khứ (T04)**: `contracts/waiting-list-api.md` §2.1 minh họa `"createdAt": "2026-11-26 23:20"` (chuỗi `YYYY-MM-DD HH24:MI`), khác chuẩn ISO-8601 ở §3.1 (`my-offers`) và §4.1 (`notifications`). Ngoài ra, `desiredDateFrom` / `desiredDateTo` có bị từ chối nếu là ngày trong quá khứ không? | Tránh lệch hợp đồng API với frontend T13/T14 và test tích hợp. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.5 | **Thu hồi offer khi hủy entry đang `offered` (T04)**: `02-task-breakdown.md` T04 ghi "Hủy entry đang `offered` phải thu hồi offer — phần chuyển tiếp ứng viên làm ở T10." Cần chốt trong T04: khi thu hồi offer (`pending → revoked`), có tạo thông báo `offer_revoked` cho bệnh nhân luôn không? | Tránh thiếu thông báo hoặc đụng độ với T10. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.6 | **Nơi đặt các helper tra cứu `patients`, `specializations`, `doctors`, `users.byPatientId` (T04, T06)**: `userRepository.js` và `doctorRepository.js` hiện chưa có hàm tìm theo `id` / `patient_id`. Có bổ sung vào các repository tương ứng (`userRepository.js`, `doctorRepository.js`) hay đặt trong `waitingListRepository.js`? | Giữ đúng ranh giới repository theo ADR-006. | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.7 | **Nhánh `slot` sát giờ (`< 30` phút) / đã qua giờ trong `offerEngine.onSlotBecameAvailable` (T06)**: `findBestCandidateForSlot` (T05) gộp kiểm tra lead time vào SQL và trả `null` khi `< 30` phút. Nếu T06 chỉ gọi `findBestCandidateForSlot` mà thấy `null`, T06 sẽ tưởng "hết ứng viên" và gửi nhầm thông báo `waitlist_empty` cho `staff` dù thực tế slot không đủ điều kiện kích hoạt (`AC-03.4`). Cần chốt: `offerEngine` kiểm tra điều kiện lead time / tồn tại / `status = 'available'` của slot trước khi gọi `findBestCandidateForSlot` (theo `Activity2-…md` §4.2 bước 4). | Tránh gửi thông báo sai cho `staff` khi hủy slot sát giờ (`AC-03.4`). | Tech Lead | `[CẦN XÁC NHẬN]` |
| 9.8 | **File test tích hợp cho lượt này**: `04-architecture-blueprint.md` §2.2 ghi `tests/waiting-list.test.js`, nhưng thực tế Batch 1 đã tạo `medbook/tests/waitlist.test.js` (cùng `waitlistMigration.unit.test.js`, `waitingListRepository.unit.test.js`). | Thống nhất viết thêm test T02/T03/T04/T06 vào `medbook/tests/waitlist.test.js` (và unit test riêng nếu cần) để khớp hiện trạng repo. | Tech Lead | `[CẦN XÁC NHẬN]` |

---

## 10. Ngoài phạm vi task (để tránh lấn sang task khác)

- **T07**: Sửa `slotRepository.listAvailable` / `listAvailableByDoctor` và `appointmentService.bookAppointment` để ẩn/chặn slot đang có offer `pending`.
- **T08**: Bọc transaction `slotService.updateSlot`, gắn hook `offerEngine` sau commit ở `appointments.routes.js` và `doctors.routes.js`, và triển khai `offerEngine.onSlotBlocked`.
- **T09, T10, T12**: `offerService.js`, `offers.routes.js` (`acceptOffer`, `declineOffer`, `GET /api/my-offers`, `GET /api/offers`), và phần chuyển tiếp ứng viên khi hủy entry đang `offered` (T10).
- **T11**: `offerEngine.sweepExpiredOffers()`, `findExpiredPendingForUpdateSkipLocked`, `startSweeper()` / `stopSweeper()` trong `server.js`.
- **T13, T14, T15**: Giao diện frontend `public/`, test đồng thời `Promise.all` đầy đủ và bảng truy vết AC → test cuối cùng.

---

## 10b. Quyết định Human (2026-12-03) trước khi code

| Câu hỏi | Quyết định |
| --- | --- |
| 9.1 Module config (T02) | **Phương án A**: Tạo `medbook/src/config/env.js`, throw lỗi lúc khởi động nếu `OFFER_*` hoặc `APP_TIMEZONE` không hợp lệ; khai báo 4 env vào `docker-compose.yml` và đồng bộ `.env.example`. |
| 9.2 Chữ ký `notify` (T03) | **Phương án A**: Cung cấp `notifyUser(client, ...)` và `notifyStaff(client, ...)` (`client` tùy chọn, mặc định dùng `pool`) kèm mẫu tiêu đề/nội dung tiếng Việt chuẩn. |
| 9.3 `waitlist_empty` vs `waitlist_no_candidate` (T06) | **Phương án A**: Khi `findBestCandidateForSlot` trả `null`, kiểm tra `appointment_offers` của `slot_id` có `declined`/`expired` chưa để chọn đúng `waitlist_no_candidate` hay `waitlist_empty` theo `data-model.md` §2.3 & `C-05`. |
| 9.4 `createdAt` & ngày quá khứ (T04) | **Phương án A**: `createdAt` trả ISO-8601 (`timestamptz` chuẩn `pg`, đồng bộ §3.1/§4.1; cập nhật lại ví dụ §2.1 trong `contracts/waiting-list-api.md` khi code); không thêm luật chặn ngày quá khứ ngoài `YYYY-MM-DD` và `from <= to`. |
| 9.5 Hủy entry `offered` (T04) | **Phương án A**: Trong transaction của `waitingListService.cancel`, chuyển entry `offered → cancelled`, offer `pending → revoked`, và gửi luôn thông báo `offer_revoked` cho bệnh nhân qua `notifyUser(client, ...)`; phần chuyển tiếp ứng viên để T10. |
| 9.6 Vị trí helper tra cứu (T04, T06) | **Phương án A**: Đặt helper đọc theo đúng bảng/domain ở `userRepository.js` (`findByPatientId`, `listStaffIds`, `patientExists`) và `doctorRepository.js` (`findDoctorById`, `findSpecializationById`), không sửa hàm cũ. |
| 9.7 Check slot & lead time ở `offerEngine` (T06) | **Phương án A**: `offerEngine.onSlotBecameAvailable` khóa `slots` (`FOR UPDATE`), kiểm tra tồn tại, `status === 'available'`, chưa có `pending` offer, và lead time `>= OFFER_MIN_LEAD_MINUTES` theo `APP_TIMEZONE` **trước** khi gọi `findBestCandidateForSlot`; không thỏa thì return sớm, không gửi `waitlist_empty` (`AC-03.4`). |
| 9.8 File test tích hợp | **Phương án A**: Tiếp tục bổ sung test tích hợp T02/T03/T04/T06 vào `medbook/tests/waitlist.test.js` (kèm unit test riêng cho config/service nếu cần). |

---

## 11. Đối chiếu tài liệu đầu vào

| Tài liệu | Nội dung liên quan `T02 + T03 + T04 + T06` | Đã phản ánh ở mục |
| --- | --- | --- |
| `bai-nop/day3/02-task-breakdown.md` | Định nghĩa mục tiêu, phụ thuộc, thành phần của T02, T03, T04, T06 | 0, 4, 8, 10 |
| `bai-nop/day3/03-next-batches-plan.md` | Gom nhóm Lượt 1 (`T02 + T03 + T04 + T06`), ranh giới không sửa luồng cũ | 0, 4.5, 8.1, R-6 |
| `specs/001-waiting-list/spec.md` | `FR-001`..`FR-005`, `FR-007`, `FR-009`, `FR-012`..`FR-014`, Clarifications 2026-11-25 & 2026-12-02 | 1, 2 |
| `specs/001-waiting-list/contracts/waiting-list-api.md` | Hợp đồng `/api/waiting-list`, `/api/my-waiting-list`, `/api/notifications` | 4.8, 4.10, 5.3, 9.4 |
| `specs/001-waiting-list/data-model.md` | Schema & trạng thái `waiting_list_entries`, `appointment_offers`, `notifications` | 5.1, 5.2 |
| `specs/001-waiting-list/plan.md` & `day2/04-architecture-blueprint.md` | Kiến trúc Phương án B, phân lớp, vị trí file mới/sửa | 3.3, 4, 7.2 |
| `day2/UserStories.md`, `AcceptanceCriteria.md`, `BusinessRules.md` | `US-01`, `US-03`, `US-04`, `US-05`, `US-07`, `AC-01.1..01.4`, `AC-03.1..03.5`, `WL-BR-*` | 1, 2 |
| `day2/Activity2-Architecture-and-System-Design.md` | §4.2 bước 4–6b (`offerEngine` kiểm tra slot trước khi gọi matching), §5.1 rủi ro 2 & 5 | 2.5, 9.7 |
| `day2/03-requirement-review-notes.md` | `C-02` (env), `C-03` (bỏ `expired` khỏi entry), `C-05` (`waitlist_empty` vs `waitlist_no_candidate`), `G-01`, `G-05`, `G-06` | 2.2, 2.6, 9.3 |
| `.specify/memory/constitution.md`, `doc/adr/001`, `006` | Nguyên tắc I–VIII, SQL thuần `AS "camelCase"`, 3 tầng & transaction | 7 |
| `medbook/src/*` & `medbook/tests/*` | Hiện trạng `waitingListRepository.js` (T05), `migrate.js` (T01), `server.js`, `pool.js`, `validate.js`, `errors.js` | 4, 6, 8.2, 9.6, 9.8 |
