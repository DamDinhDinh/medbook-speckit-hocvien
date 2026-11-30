# Activity 2: AI-Driven Architecture and System Design — MedBook Waiting List

> **Đề bài:** `WB-2 1.docx` — Activity 2 (Bước 1 → Bước 5 & Deliverables trình bày 5 phút)  
> **Feature:** `001-waiting-list` (*Dynamic Appointment Rescheduling & Waiting List Management*)  
> **Nguồn đối chiếu:** `specs/001-waiting-list/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/waiting-list-api.md`), `bai-nop/day2/04-architecture-blueprint.md`, `03-requirement-review-notes.md`, `.specify/memory/constitution.md`

---

## Bước 1: Impact Analysis

### 1.1. Task-specific Context
- **Yêu cầu cốt lõi:** `US-01..US-05`, `FR-001..FR-014` (`WL-BR-01..WL-BR-14`), `SC-001..SC-005`.
- **Hệ thống hiện tại:** Node.js 20 + Express 4 + PostgreSQL 16 (SQL thuần, không ORM), 6 bảng (`patients`, `users`, `specializations`, `doctors`, `slots`, `appointments`), 16 REST API cũ, 14 integration test (`tests/api.test.js`).
- **Ràng buộc bất biến:** Constitution `I–VIII` (0 dependency runtime mới ngoài `express`/`pg`, không sửa 16 endpoint cũ, phân lớp `route → service → repository`, `FOR UPDATE` + `UNIQUE INDEX`, kiểm tra quyền sở hữu ở tầng service).

### 1.2. Impact Analysis Matrix

| Requirement | Module / Component Impact | Loại thay đổi | API / Data liên quan | Mức độ |
| --- | --- | :---: | --- | :---: |
| **US-01 / FR-001, FR-002** | `waitingList.routes.js`, `waitingListService.js`, `waitingListRepository.js` | **New** | `POST /api/waiting-list`, `GET /api/my-waiting-list`, `POST /api/waiting-list/:id/cancel`; bảng `waiting_list_entries` | **High** |
| **US-03 / FR-002, FR-012** | `waitingList.routes.js`, `waitingListService.js`, `staff.js` | **New / Extend** | `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`; cột `priority*` | **Medium** |
| **US-02 / FR-003..FR-006** | `appointmentService.js`, `slotService.js`, `appointments.routes.js`, `doctors.routes.js` | **Extend** | Hook sau commit từ `POST /api/appointments/:id/cancel`, `PUT /api/slots/:id`; bọc transaction `updateSlot` | **High** |
| **US-02 / FR-006** | `slotRepository.js`, `appointmentService.js` (`bookAppointment`) | **Extend** | `GET /api/slots/available`, `GET /api/doctors/:id/slots`, `POST /api/appointments` (ẩn/chặn slot đang có `pending` offer) | **High** |
| **US-02 / FR-004, FR-005, FR-008..FR-011** | `offerEngine.js`, `offerService.js`, `offerRepository.js`, `offers.routes.js`, `server.js` | **New** | `GET /api/my-offers`, `GET /api/offers`, `POST /api/offers/:id/accept`, `POST /api/offers/:id/decline`; bảng `appointment_offers`, sweeper `setInterval` | **High** |
| **US-04 / FR-013** | `notificationService.js`, `notificationRepository.js`, `notifications.routes.js` | **New** | `GET /api/notifications`, `POST /api/notifications/:id/read`; bảng `notifications` | **Medium** |
| **FR-014 (Bảo toàn cũ)** | `authService.js`, `doctorRepository.js`, `userRepository.js`, `tests/api.test.js` | **Reuse** | 16 endpoint hiện có & 6 bảng hiện có giữ nguyên hợp đồng | **Low** |
| **UI Bệnh nhân & Nhân viên** | `public/index.html`, `public/js/main.js`, `patient.js`, `staff.js` | **Extend** | Polling `/api/my-offers` & `/api/notifications`; giao diện danh sách chờ & thẻ đề xuất | **Medium** |

---

## Bước 2: Architecture Exploration

| Khía cạnh | Phương án A (Đồng bộ trong Service + lazy check) | Phương án B (Offer Engine in-process + PostgreSQL + Sweeper) | Phương án C (Message Broker + Worker riêng) |
| --- | --- | --- | --- |
| **Ý tưởng chính** | Nhúng logic chọn ứng viên và tạo offer trực tiếp trong `cancelAppointment` / `updateSlot`; kiểm tra hết hạn thụ động khi có request đọc. | Tách `offerEngine.js` chạy in-process; PostgreSQL là nguồn sự thật duy nhất (không state RAM); gọi Engine **sau commit** từ route + `setInterval` sweeper quét offer hết hạn. | Phát event ra Redis/BullMQ hoặc RabbitMQ; tách tiến trình `worker.js` riêng để điều phối, gửi offer và xử lý delay timeout. |
| **Reuse** | `appointmentService`, `slotService`, `slotRepository`, `appointmentRepository`. | Toàn bộ 16 API cũ, 6 bảng cũ, `pool.js` (`getClient()`), `demoAuth`, `requireRole`. | 16 API cũ, 6 bảng cũ. |
| **Extend / New** | Extend nặng `appointmentService` & `slotService`; thêm 3 bảng mới. | Extend nhẹ `slotRepository`, `slotService`, `appointmentService`, route; thêm `offerEngine`, 3 service/repo/route mới, `server.js` sweeper. | Thêm container broker + `worker.js` + thư viện queue; thêm 3 bảng mới. |
| **Integration Approach** | Gọi trực tiếp đồng bộ trong cùng transaction hủy/mở slot. | Route gọi `offerEngine` sau `COMMIT` (bọc `try/catch`); `server.js` chạy `setInterval` quét `FOR UPDATE SKIP LOCKED`. | Publish event sau commit; worker tiêu thụ bất đồng bộ. |
| **Requirement (US/AC/BR)** | Đáp ứng `WL-BR-01..07`, **không đáp ứng** `WL-BR-08/09` (timeout chủ động khi không có request). | Đáp ứng **100%** `WL-BR-01..14` và `Constitution I–VIII`. | Đáp ứng `WL-BR-01..13`, **vi phạm** `Constitution II` (thêm dependency runtime). |
| **Trade-off** | Đơn giản nhất nhưng không chủ động hết hạn, giữ lock lâu, dễ tạo vòng phụ thuộc service-service. | 0 dependency mới, restart không mất dữ liệu; đánh đổi độ trễ hết hạn tối đa 1 chu kỳ sweeper (`15s`) và phạm vi 1 instance `app`. | Chịu tải cao & retry tốt nhưng tăng mạnh độ phức tạp vận hành, phá `docker compose up` 2 container. |
| **Risk / Assumption** | Vi phạm `SC-002` nếu không có người gọi API để kích hoạt lazy expire. | Khe hở cực nhỏ nếu app crash đúng sau `COMMIT` trước khi gọi `offerEngine` (chấp nhận được, slot chỉ về `available` công khai). | Không chạy được trong ràng buộc chỉ dùng `express` + `pg`. |

---

## Bước 3: Architecture Evaluation and Decision

### 3.1. Trade-off Matrix (Tổng hợp từ `04-architecture-blueprint.md`)

| Tiêu chí | Trọng số | Phương án A | Phương án B | Phương án C |
| --- | :---: | :---: | :---: | :---: |
| Độ tin cậy (Reliability) | 25% | 1 (0.25) | **5 (1.25)** | 5 (1.25) |
| Bảo trì & Tuân thủ Constitution | 25% | 2 (0.50) | **5 (1.25)** | 1 (0.25) |
| Độ đơn giản triển khai | 20% | 4 (0.80) | **4 (0.80)** | 1 (0.20) |
| Hiệu năng | 15% | 3 (0.45) | **4 (0.60)** | 5 (0.75) |
| Khả năng mở rộng | 10% | 2 (0.20) | **3 (0.30)** | 5 (0.50) |
| Khả năng rollback | 5% | 2 (0.10) | **5 (0.25)** | 2 (0.10) |
| **Tổng điểm có trọng số** | **100%** | **2.30 / 5.00** | **4.45 / 5.00** | **3.05 / 5.00** |

### 3.2. Phản biện độc lập (Architecture Reviewer)
- **Giả định cần lưu ý:** Phương án B giả định chỉ chạy **1 instance `app`** (đúng với mô hình `docker compose up` của MedBook); nếu mở rộng lên đa instance, nhiều sweeper chạy song song vẫn an toàn nhờ `FOR UPDATE SKIP LOCKED` ở DB, nhưng cần tách pool kết nối nếu tải cao.
- **Rủi ro còn bỏ sót:** Nếu `offerEngine.onSlotBecameAvailable()` lỗi ngay sau khi `cancelAppointment` đã `COMMIT`, slot ở trạng thái `available` công khai chứ không kẹt, nhưng bệnh nhân trong hàng chờ không nhận được đề xuất tự động.
- **Khi nào chọn Phương án C:** Khi vượt 500 sự kiện/phút, cần gửi SMS/Zalo/Email thật (cần retry/DLQ), hoặc chạy nhiều node tách worker.

### 3.3. Architecture Decision

| Nội dung | Quyết định của nhóm |
| --- | --- |
| **Phương án AI đề xuất cao nhất** | **Phương án B** (4.45 / 5.00) |
| **Phương án nhóm lựa chọn** | **Phương án B — Offer Engine in-process + PostgreSQL làm nguồn sự thật + Sweeper `setInterval`** |
| **Lý do lựa chọn** | Đáp ứng đầy đủ timeout chủ động (`FR-008`, `SC-002`), tuân thủ tuyệt đối Constitution `I–VIII` (0 dependency ngoài `express`/`pg`, giữ nguyên 16 API cũ, phân lớp chuẩn), phục hồi ngay sau restart vì không lưu timer trong RAM. |
| **Trade-off chấp nhận** | Độ trễ hết hạn tối đa bằng 1 chu kỳ sweeper (`OFFER_SWEEP_INTERVAL_MS = 15s`); lời gọi `offerEngine` sau commit bọc `try/catch` (nếu lỗi chỉ log, không làm hỏng HTTP `200` của hủy lịch/mở slot). |
| **Rủi ro còn lại** | Lệch múi giờ `UTC` vs `UTC+7` khi tính lead time 30 phút (giảm thiểu bằng `APP_TIMEZONE = Asia/Ho_Chi_Minh`); tranh chấp đồng thời giữa `acceptOffer`, `bookAppointment` và `sweeper` (giảm thiểu bằng `FOR UPDATE` + `UNIQUE INDEX`). |

---

## Bước 4: Component and Responsibility Design (Architecture Blueprint)

### 4.1. Structural View

| Component | Reuse / New / Extend | Responsibility | Requirement liên quan |
| --- | :---: | --- | --- |
| `appointments.routes.js` / `doctors.routes.js` | **Extend** | Giữ nguyên 16 API cũ; kích hoạt `offerEngine` sau khi `cancelAppointment` / `updateSlot` đã `COMMIT`. | `FR-003`, `FR-014` |
| `appointmentService.js` (`bookAppointment`) | **Extend** | Trong transaction `FOR UPDATE` trên `slots`, chặn đặt trực tiếp (`409`) nếu slot đang có `pending` offer. | `FR-006`, `FR-011` |
| `slotService.js` (`updateSlot`) | **Extend** | Bọc `updateSlot` trong transaction + `FOR UPDATE` (vá `HT-GAP-10`), trả cờ `becameAvailable` / `becameBlocked`. | `FR-003`, `Constitution V` |
| `slotRepository.js` | **Extend** | Loại trừ slot có `pending` offer khỏi `listAvailable` / `listAvailableByDoctor`. | `FR-006` |
| `waitingList.routes.js` / `waitingListService.js` / `waitingListRepository.js` | **New** | Đăng ký, xem, hủy yêu cầu chờ; nhân viên lọc danh sách & cập nhật mức ưu tiên y tế; kiểm tra quyền sở hữu ở service. | `FR-001`, `FR-002`, `FR-012` |
| `offerEngine.js` | **New** | Chọn ứng viên (`priority DESC, created_at ASC, id ASC`), loại trừ trùng giờ & đã từng `declined`/`expired` trên slot, kiểm tra lead time `>= 30` phút, tạo `AppointmentOffer` (`X = 15` phút), chạy `sweepExpiredOffers()`. | `FR-003..FR-005`, `FR-008..FR-010` |
| `offers.routes.js` / `offerService.js` / `offerRepository.js` | **New** | Polling `GET /api/my-offers`, xem danh sách `GET /api/offers`, xử lý `acceptOffer` (transaction + lock + conflict) và `declineOffer`. | `FR-007`, `FR-010`, `FR-011`, `FR-012` |
| `notifications.routes.js` / `notificationService.js` / `notificationRepository.js` | **New** | Tạo và đọc thông báo in-app cho `patient` & `staff`, đánh dấu đã đọc. | `FR-013` |
| `server.js` | **Extend** | Gắn 3 router mới + khởi động/dừng `offerEngine.startSweeper()`. | `FR-008` |

### 4.2. Interaction View
**Luồng trọng tâm:** *Khi một appointment slot trở nên khả dụng, hệ thống lựa chọn bệnh nhân phù hợp, gửi offer và xử lý phản hồi.*

| Step | Actor / Comp. | Action | API / Event |
| :---: | --- | --- | --- |
| 1 | `Patient` / `Staff` | Gửi yêu cầu hủy lịch hoặc mở lại slot (`booked → available`). | `POST /api/appointments/:id/cancel` hoặc `PUT /api/slots/:id` |
| 2 | `appointmentService` / `slotService` | Chạy transaction `FOR UPDATE`: cập nhật `appointment = 'cancelled'` (nếu có) và `slots.status = 'available'`, rồi `COMMIT`. | Internal DB Transaction |
| 3 | `Route` → `offerEngine` | Sau `COMMIT` (bọc `try/catch`), kích hoạt điều phối bất đồng bộ. | `offerEngine.onSlotBecameAvailable(slotId)` |
| 4 | `offerEngine` | Kiểm tra slot `available`, chưa có `pending` offer, lead time `>= 30` phút (`APP_TIMEZONE`). | `slotRepository`, `offerRepository` |
| 5 | `offerEngine` → `waitingListRepository` | Truy vấn ứng viên `status = 'waiting'`, khớp chuyên khoa/bác sĩ/khoảng ngày, chưa từng `declined`/`expired` slot này, không trùng giờ lịch/`pending` offer khác, xếp hạng `(priority DESC, created_at ASC, id ASC)`. | SQL tham số hóa `$1, $2...` |
| 6a | `offerEngine` *(Main Flow)* | Nếu có ứng viên: khóa entry, chuyển `waiting → offered`, tạo `appointment_offers` (`pending`, `expires_at = now + 15m`), tạo `notifications` cho bệnh nhân. | `INSERT appointment_offers`, `INSERT notifications` |
| 6b | `offerEngine` *(Alt: Hết ứng viên)* | Nếu không có ứng viên: không tạo offer, slot giữ `available` công khai, tạo thông báo `waitlist_empty` / `waitlist_no_candidate` cho `staff`. | `INSERT notifications` |
| 7 | `Patient` (Frontend) | Polling nhận đề xuất mới và bấm **Chấp nhận** (hoặc **Từ chối**). | `GET /api/my-offers` → `POST /api/offers/:id/accept` (hoặc `/decline`) |
| 8a | `offerService` *(Main: Accept)* | Transaction `FOR UPDATE` (offer + slot): kiểm tra `user_id` sở hữu, `status = 'pending'`, `expires_at > now()`, không trùng lịch → tạo `appointments` (`booked`), `slots.status = 'booked'`, `offer = 'accepted'`, `entry = 'fulfilled'`, gửi thông báo 2 bên. | `HTTP 200 { data: ... }` |
| 8b | `offerService` *(Alt: Decline)* | Cập nhật `offer = 'declined'`, trả `entry = 'waiting'` → sau `COMMIT` gọi lại `offerEngine.onSlotBecameAvailable(slotId)` mời người kế tiếp. | `HTTP 200` → Step 4 |
| 8c | `Sweeper` *(Exception: Timeout)* | Mỗi 15s quét `expires_at <= now()` bằng `FOR UPDATE SKIP LOCKED` → chuyển `offer = 'expired'`, trả `entry = 'waiting'`, thông báo bệnh nhân, gọi lại bước 4 cho người kế tiếp. | `setInterval` (`15000ms`) |

### 4.3. Data & State View

| Entity | Reuse / Extend / New | Purpose | Requirement / Rule |
| --- | :---: | --- | --- |
| `slots`, `appointments`, `patients`, `users`, `doctors`, `specializations` | **Reuse** | Giữ nguyên schema & constraint cũ; `appointments` nhận bản ghi mới khi `acceptOffer`. | `FR-014`, `Constitution I` |
| `waiting_list_entries` | **New** | Lưu yêu cầu chờ (`waiting`, `offered`, `fulfilled`, `cancelled`), mức ưu tiên y tế, dấu vết `priority_updated_by`. Có `UNIQUE INDEX one_active_waiting_entry_per_patient_target`. | `WL-BR-01`, `WL-BR-02`, `WL-BR-04` |
| `appointment_offers` | **New** | Thực thể đề xuất độc lập (`pending`, `accepted`, `declined`, `expired`, `revoked`), `expires_at`. Có `UNIQUE INDEX one_pending_offer_per_slot` (`WHERE status = 'pending'`). | `WL-BR-05..09`, `WL-BR-11` |
| `notifications` | **New** | Lưu thông báo in-app cho `patient` & `staff` (`is_read`, `event_type`). | `WL-BR-13` |

---

## Bước 5: Design Review

### 5.1. Security & Reliability Review (Top Risk Review)

| Tình huống rủi ro | Tác động | Mitigation đề xuất | Human cần quyết định? |
| --- | --- | --- | :---: |
| **1. Hai bệnh nhân chấp nhận cùng một slot gần như đồng thời** *(hoặc 1 người accept lúc người khác đặt trực tiếp)* — *[Bắt buộc]* | **High:** Nguy cơ tạo 2 lịch hẹn hoạt động trên 1 slot hoặc làm sai lệch trạng thái `slots`. | Bọc `acceptOffer` & `bookAppointment` trong transaction + `FOR UPDATE` trên `slots` và `appointment_offers`; `UNIQUE INDEX one_active_appointment_per_slot` & `one_pending_offer_per_slot` chặn ở tầng DB; request thua nhận `409` tiếng Việt. | ☐ *(Đã khóa theo Constitution V)* |
| **2. Notification gửi thất bại nhưng offer vẫn đang đếm thời gian** — *[Bắt buộc]* | **Medium:** Bệnh nhân không thấy thông báo trong hộp thư nên lỡ hạn `15` phút và mất lượt. | Tạo `appointment_offers` và `notifications` trong **cùng một transaction DB** của `offerEngine` (cả 2 cùng thành công hoặc cùng rollback); đồng thời UI bệnh nhân polling trực tiếp `GET /api/my-offers` độc lập với bảng `notifications`. | ☐ *(Đã xử lý triệt để bằng cùng transaction)* |
| **3. Bệnh nhân chấp nhận offer sau khi offer đã hết hạn** *(hoặc đúng ranh giới sweeper chạy)* — *[Bắt buộc]* | **High:** Race condition giữa `acceptOffer` và `sweepExpiredOffers` khiến bệnh nhân nhận nhầm slot đã chuyển cho người khác. | `acceptOffer` khóa dòng offer (`FOR UPDATE`) và kiểm tra điều kiện `status = 'pending' AND expires_at > now()`; nếu quá hạn (dù sweeper chưa kịp quét) vẫn từ chối `409` *"Đề xuất đã hết hạn"*. Sweeper dùng `FOR UPDATE SKIP LOCKED` để không đụng độ. | ☐ *(Đã khóa logic DB)* |
| **4. Giả mạo `X-Demo-User-Id` xem/thao tác offer hoặc yêu cầu chờ của người khác** *(Security & Privacy)* | **High:** Bệnh nhân A chấp nhận/từ chối offer hoặc hủy chờ của bệnh nhân B. | Tầng `service` bắt buộc kiểm tra `entry.patient_id === req.user.patientId` / `offer.patient_id === req.user.patientId` / `notification.user_id === req.user.id`, sai trả `403`. | ☐ *(Constitution bắt buộc)* |
| **5. Lệch múi giờ `UTC` vs `UTC+7` khi tính `>= 30` phút trước giờ khám** *(Failure Handling)* | **High:** Slot bị bỏ qua hoặc mời nhầm do lệch 7 giờ. | Cấu hình biến `APP_TIMEZONE=Asia/Ho_Chi_Minh` khi ghép `slots.date + start_time` so với `now()`. | ☑ *(Chốt trong env triển khai)* |

### 5.2. Requirement Traceability Review

| Requirement / US | Component chịu trách nhiệm | Status | Notes |
| --- | --- | :---: | --- |
| **US-01 / FR-001, FR-012** (Đăng ký/xem/hủy chờ) | `waitingList.routes.js`, `waitingListService.js`, `waitingListRepository.js` | **Có** | Đủ CRUD + kiểm tra quyền sở hữu `403`. |
| **US-03 / FR-002** (Gán & đổi ưu tiên y tế) | `waitingListService.js` (`PATCH /api/waiting-list/:id/priority`), `staff.js` | **Có** | Khóa quyền `staff`, lưu `priority_updated_by`. |
| **US-02 / FR-003, FR-004, FR-005** (Kích hoạt, chọn & gửi offer) | `appointments.routes.js`, `doctors.routes.js`, `slotService.js`, `offerEngine.js` | **Có** | Cần đồng bộ bỏ `'expired'` khỏi `WaitingListEntry.status` ở `data-model.md`. |
| **US-02 / FR-006** (Giữ slot riêng trong `X` phút) | `slotRepository.js`, `appointmentService.js`, `offerRepository.js` | **Có** | 3 lớp bảo vệ: query lọc + `FOR UPDATE` + `UNIQUE INDEX`. |
| **US-02 / FR-007, FR-010, FR-011** (Accept/Decline, conflict, concurrency) | `offerService.js`, `offers.routes.js`, `waitingListRepository.js` | **Có** | Kiểm tra trùng giờ kép (lúc chọn & lúc accept). |
| **US-02 / FR-008, FR-009** (Sweeper timeout & hết hàng chờ) | `server.js`, `offerEngine.js` | **Có** | Chu kỳ 15s (`OFFER_SWEEP_INTERVAL_MS`). |
| **US-04 / FR-013** (Thông báo in-app) | `notificationService.js`, `notificationRepository.js`, `notifications.routes.js` | **Có** | Polling `my-offers` + `notifications`. |
| **FR-014** (Giữ nguyên 16 API & 14 test cũ) | `tests/api.test.js`, toàn bộ route/bảng cũ | **Có** | Không sửa schema/endpoint cũ. |

- **Missing Requirements / AC / Business Rules:** Không có (tất cả `FR-001..FR-014` và `US-01..US-04` đều đã ánh xạ).
- **Unused Components:** Không có component dư thừa.
- **Improvement Suggestions:** Đồng bộ xóa giá trị `'expired'` trong enum `WaitingListEntry.status` ở `data-model.md` và `contracts/waiting-list-api.md` (như ghi nhận ở `03-requirement-review-notes.md` `C-03`) trước khi sang buổi Implement.

---

## Tóm tắt Deliverables trình bày (5 phút — Activity 2)

1. **Requirement Impact (30s):** 3 vùng ảnh hưởng chính là `appointmentService`/`slotService` (hook sau commit + transaction `updateSlot`), `slotRepository` (ẩn slot đang có offer), và bổ sung cụm module mới `OfferEngine` + `WaitingList` + `Notifications`. Tái sử dụng toàn bộ 6 bảng, 16 API cũ và middleware auth.
2. **Architecture Decision (1.5p):** Chọn **Phương án B (4.45/5.00)** — `offerEngine` chạy in-process, PostgreSQL làm nguồn sự thật, `setInterval` sweeper 15s. Lý do: 0 dependency ngoài `express`/`pg`, restart không mất state, xử lý timeout chủ động. Chấp nhận trade-off độ trễ sweeper tối đa 15s và scope 1 instance.
3. **Interaction Flow (1p):** Hủy lịch/mở slot (`COMMIT`) → `offerEngine` chọn ứng viên hạng cao nhất không trùng giờ → khóa entry & tạo `pending` offer 15 phút + thông báo cùng transaction → bệnh nhân `accept` trong transaction `FOR UPDATE` → tạo `appointments`, khóa `slots = 'booked'`, thông báo 2 bên (hoặc `decline`/sweeper `expired` → mời người kế tiếp).
4. **AI Review Findings:** AI phát hiện các rủi ro đồng thời (2 người accept cùng lúc, accept ngay ngưỡng hết hạn), lệch múi giờ `UTC`/`UTC+7`, và thiếu transaction ở `PUT /api/slots/:id`. Nhóm đồng ý và đã khóa toàn bộ bằng `FOR UPDATE` + `UNIQUE INDEX` + `APP_TIMEZONE` + transaction.
5. **Đủ ngữ cảnh cho AI Developer chưa?** **Đã đủ** để sang buổi sau chạy `/speckit-tasks` → `/speckit-implement`: đã có Constitution, Spec + Clarifications, Plan, Data Model SQL, API Contracts, và Architecture Blueprint; chỉ cần đồng bộ enum `WaitingListEntry.status` (bỏ `'expired'`) và chốt 3 câu hỏi vận hành nhỏ ở `README.md` §2.
