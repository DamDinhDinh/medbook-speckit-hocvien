# QA Context — Dynamic Appointment Rescheduling & Waiting List Management (`001-waiting-list`)

> **Vai trò:** QA Lead  
> **Giai đoạn:** Chuẩn bị kiểm thử (Pre-QA) — *Không thiết kế test case chi tiết ở bước này*  
> **Hệ thống:** MedBook (Đặt lịch khám bệnh viện)  
> **Nguồn tham chiếu:**
> - **Business Context (Day 2):** [BusinessProblem.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/BusinessProblem.md), [BusinessRules.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/BusinessRules.md), [UserStories.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/UserStories.md), [AcceptanceCriteria.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/AcceptanceCriteria.md), [RequirementReview.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/RequirementReview.md), [04-architecture-blueprint.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/04-architecture-blueprint.md)
> - **Development Package (Day 3):** [02-task-breakdown.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/02-task-breakdown.md), [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md), [03-testing-package.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-testing-package.md), [batch-2/development-handoff.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/development-handoff.md), [batch-3/development-handoff.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/development-handoff.md), [batch-4/development-handoff.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/development-handoff.md), [batch-4/review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/review-report.md)

---

## 1. Feature Summary

- **Tên feature:** `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management.
- **Mục tiêu nghiệp vụ:** Tự động ghép bệnh nhân phù hợp nhất từ danh sách chờ vào khung giờ khám (`slot`) vừa trống đột xuất (do hủy lịch hoặc nhân viên mở lại slot), giảm thao tác gọi điện/điều phối thủ công của nhân viên y tế, tối ưu tỷ lệ lấp đầy lịch bác sĩ và đảm bảo công bằng, không trùng lịch.
- **Hiện trạng bàn giao từ Development:**
  - Toàn bộ 4 batch phát triển (`T01`–`T15`) đã được Human chốt **PASS – Ready for QA** (cập nhật cuối tại Batch 4, commit `9065e53`).
  - Các chỉ số tự động đã được Development báo cáo đạt: `npm run lint` (`0 errors, 0 warnings`), `114/114` unit tests (94 backend + 20 frontend dùng `MockElement` trong Node.js), `160/160` full suite trên PostgreSQL 16 thật (gồm `14/14` regression tests `tests/api.test.js` và `32/32` integration tests `tests/waitlist.test.js`).
  - **Khoảng trống lớn nhất trước QA:** Giao diện người dùng (`public/`) chưa từng được kiểm thử E2E trên trình duyệt thật (CSS, responsive, light/dark theme, tương tác DOM thật, đồng bộ polling & countdown thực tế).

---

## 2. QA Scope

### 2.1. In Scope (Trong phạm vi kiểm thử)
- **Quản lý danh sách chờ (`US-01`, `US-04`):**
  - Bệnh nhân tự đăng ký chờ (chuyên khoa bắt buộc, bác sĩ tùy chọn, hình thức `in_person`/`online`, khoảng ngày tùy chọn) và tự hủy yêu cầu đang `waiting`/`offered`.
  - Nhân viên (`staff`) xem/lọc danh sách chờ, tạo yêu cầu chờ hộ bệnh nhân, gán/đổi mức ưu tiên y tế (`normal` / `high` / `urgent` kèm lý do bắt buộc trên UI khi chọn `high`/`urgent`) và hủy yêu cầu.
- **Tự động điều phối & vòng đời đề xuất (`US-02`, `US-03`):**
  - Kích hoạt tự động khi slot chuyển về `available` do **hủy lịch** (`booked`/`confirmed` → `cancelled`) hoặc **nhân viên mở lại slot** (`booked` → `available`) với điều kiện còn `>= 30` phút trước giờ khám (`OFFER_MIN_LEAD_MINUTES`, múi giờ `Asia/Ho_Chi_Minh`).
  - Xếp hạng ứng viên theo `(priority DESC, created_at ASC, id ASC)`, loại trừ trùng lịch cá nhân và loại trừ ứng viên từng `declined`/`expired` trên cùng slot.
  - Tạm giữ slot khỏi danh sách công khai và chặn đặt trực tiếp (`409`) trong thời hạn `X = 15` phút (`OFFER_TTL_MINUTES`).
  - Bệnh nhân **Chấp nhận** (tạo lịch `booked` với `preferred_type`, đóng chờ `fulfilled`), **Từ chối** (chuyển tiếp người kế tiếp), hoặc **Hết hạn** qua sweeper định kỳ (`OFFER_SWEEP_INTERVAL_MS = 15000ms`).
  - Thu hồi offer (`revoked`) khi nhân viên chặn lại slot (`available` → `booked`) hoặc khi hủy yêu cầu chờ đang `offered`.
  - Kết thúc vòng điều phối khi hết ứng viên / hàng chờ trống (trả slot về `available` công khai và thông báo `staff`).
- **Thông báo in-app & cấu hình (`US-05`, `US-07`):**
  - Thông báo in-app qua bảng `notifications`, badge số chưa đọc, đánh dấu đã đọc, polling `15000ms` cho `patient` (`/api/my-offers`, `/api/notifications`) và `staff` (`/api/notifications`).
  - Kiểm thử tham số cấu hình qua biến môi trường (`OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`, `APP_TIMEZONE`).
- **Kiểm thử hồi quy & phi chức năng cốt lõi:**
  - Bảo toàn 16 endpoint cũ (`HT-API-01` → `HT-API-16`) và `14/14` ca kiểm thử tích hợp cũ (`tests/api.test.js`).
  - Tranh chấp đồng thời (`acceptOffer` vs `acceptOffer`, `acceptOffer` vs `bookAppointment`, `sweepExpiredOffers` vs `acceptOffer`/`declineOffer`, kích hoạt đồng thời trên cùng slot).
  - Phân quyền sở hữu (`403`), bảo mật XSS trên UI, thông báo lỗi tiếng Việt không lộ SQL/stack trace.
  - Kiểm thử E2E trên trình duyệt thật (UI bệnh nhân, UI nhân viên, responsive, light/dark theme).

### 2.2. Out of Scope (Ngoài phạm vi kiểm thử)
- Kênh thông báo ngoài hệ thống (SMS, Email, Push Notification).
- Tài khoản đăng nhập hoặc màn hình riêng cho Bác sĩ (`US-06` chỉ gián tiếp thông qua lấp đầy slot) và vai trò System Administrator (`US-07` chỉ cấu hình qua biến môi trường).
- Luồng đổi lịch trực tiếp từ lịch cũ sang lịch mới (bệnh nhân có lịch trùng giờ sẽ bị bỏ qua).
- Chặn đặt lịch trùng giờ trên luồng đặt lịch thường cũ (`POST /api/appointments` giữ nguyên hợp đồng theo Constitution I).
- Cơ chế xác thực production thay thế `X-Demo-User-Id` (demo auth giữ nguyên theo Constitution).

---

## 3. Components Under Test

### 3.1. Database & Configuration
- **Migration & Seed:** `medbook/src/db/migrate.js` (3 bảng mới `waiting_list_entries`, `appointment_offers`, `notifications`, `CHECK` constraints, 2 partial `UNIQUE INDEX`: `one_pending_offer_per_slot`, `one_active_waiting_entry_per_patient_target`), `medbook/src/db/seed.js` (`resetData`).
- **Config & Runtime:** `medbook/src/config/env.js`, `medbook/docker-compose.yml`, `medbook/.env.example`, `medbook/server.js` (mount routes, `startSweeper()`/`stopSweeper()`).

### 3.2. Backend (Routes → Services → Repositories)
- **Routes mới:** `medbook/src/routes/waitingList.routes.js`, `offers.routes.js`, `notifications.routes.js`.
- **Routes/Services/Repositories cũ có sửa đổi:**
  - `medbook/src/routes/appointments.routes.js` & `doctors.routes.js` (hook gọi `offerEngine` sau `COMMIT`).
  - `medbook/src/services/appointmentService.js` (`bookAppointment` kiểm tra pending offer `409`; `cancelAppointment`).
  - `medbook/src/services/slotService.js` (`updateSlot` / `updateSlotWithTransition` bọc transaction + `FOR UPDATE`).
  - `medbook/src/repositories/slotRepository.js` (`listAvailable`, `listAvailableByDoctor` loại trừ slot đang giữ offer `pending`).
- **Services & Repositories mới:**
  - `medbook/src/services/waitingListService.js`, `offerService.js`, `offerEngine.js`, `notificationService.js`.
  - `medbook/src/repositories/waitingListRepository.js`, `offerRepository.js`, `notificationRepository.js` (cùng helper mở rộng ở `userRepository.js`, `doctorRepository.js`).

### 3.3. Frontend (Vanilla JS SPA)
- `medbook/public/index.html` (markup 6 panel mới cho patient và staff).
- `medbook/public/js/main.js` (điều hướng `NAV`, `loadAll()`, `loadAfterLogin()` reset bộ lọc, `startPolling()`/`stopPolling()` chu kỳ `15000ms`).
- `medbook/public/js/views/patient.js` (`#patientOffersPanel`, đếm ngược `MM:SS`, `#patientWaitlistPanel`, `#patientNotificationsPanel`, role guard & chống stale state khi logout).
- `medbook/public/js/views/staff.js` (`#staffWaitlistPanel` lọc/tạo hộ/đổi ưu tiên kèm lý do/hủy, `#staffOffersPanel`, `#staffNotificationsPanel`).
- `medbook/public/js/ui.js`, `medbook/public/js/state.js`, `medbook/public/styles.css`.

### 3.4. Các luồng nghiệp vụ và Integration Points quan trọng

| # | Luồng nghiệp vụ / Integration Point | Điểm tích hợp cần xác minh |
| --- | --- | --- |
| **1** | **Hủy lịch / Mở lại slot → Offer Engine** | `appointments.routes.js` (`cancelAppointment`) & `doctors.routes.js` (`PUT /api/slots/:id`: `booked → available`) gọi `offerEngine.onSlotBecameAvailable(slotId)` **sau khi transaction đã `COMMIT`**, không nuốt lỗi hay rollback thao tác hủy/mở slot gốc. |
| **2** | **Tạm giữ slot giữa `offerEngine` và luồng đặt lịch công khai** | `appointmentoffers` (`pending`, `expires_at > now()`) ↔ `slotRepository.listAvailable` / `listAvailableByDoctor` (ẩn slot) ↔ `appointmentService.bookAppointment` (trả `409` khi đặt trực tiếp) ↔ `one_pending_offer_per_slot`. |
| **3** | **Chấp nhận đề xuất (`acceptOffer`) ↔ `appointments` & `slots` & `waiting_list_entries`** | Transaction khóa theo thứ tự `appointment_offers` → `slots` (`FOR UPDATE`), kiểm tra `expires_at > now()`, xung đột lịch cá nhân, tạo `appointments` (`preferred_type`), cập nhật `slots.status = 'booked'`, `waiting_list_entries.status = 'fulfilled'`, gửi thông báo 2 bên. |
| **4** | **Từ chối / Hủy entry `offered` / Chặn slot → Thu hồi & Chuyển tiếp** | `declineOffer` và `waitingListService.cancelEntryWithResult` gọi `offerEngine.onSlotBecameAvailable(slotId)` sau `COMMIT`; `PUT /api/slots/:id` (`available → booked`) gọi `offerEngine.onSlotBlocked(slotId)` chuyển offer sang `revoked` + thông báo. |
| **5** | **Sweeper định kỳ ↔ DB & Recovery sau restart** | `server.js` `setInterval` (`OFFER_SWEEP_INTERVAL_MS`) → `sweepExpiredOffers()` dùng `FOR UPDATE SKIP LOCKED`, đóng `expired`, trả entry về `waiting`, thông báo `offer_expired` và gọi `onSlotBecameAvailable(slotId)` sau `COMMIT`. |
| **6** | **Frontend Polling & Countdown ↔ Backend API** | `main.js` polling `15000ms` (`GET /api/my-offers`, `GET /api/notifications`) ↔ đồng hồ đếm ngược client (`patient.js`) ↔ kiểm tra hết hạn cứng `expires_at > now()` ở server (`409`) ↔ dọn timer khi logout/chuyển tài khoản. |

---

## 4. Critical Business Rules

| Mã | Quy tắc nghiệp vụ | Điểm trọng yếu QA cần xác minh |
| --- | --- | --- |
| **WL-BR-01** | Đăng ký danh sách chờ | Bệnh nhân tự đăng ký hoặc nhân viên tạo hộ; bắt buộc chuyên khoa, bác sĩ tùy chọn, `preferred_type` (`in_person`/`online`), khoảng ngày hợp lệ (`YYYY-MM-DD`); chống trùng yêu cầu đang mở cùng mục tiêu (`409`). |
| **WL-BR-02** | Kiểm soát mức ưu tiên y tế | 3 mức `urgent > high > normal`. Bệnh nhân tự đăng ký luôn `normal` (chặn `patient` truyền `priority != 'normal'` với `403`); chỉ `staff` được gán/đổi mức ưu tiên. Khi gán/đổi lên `high` hoặc `urgent`, **cả UI và Backend (`waitingListService.js`) phải bắt buộc nhập `priorityReason`**. |
| **WL-BR-03** | Điều kiện kích hoạt & lead time | Chỉ kích hoạt khi hủy lịch (`booked`/`confirmed`) hoặc `staff` mở lại slot (`booked → available`) và slot còn `>= 30` phút (`OFFER_MIN_LEAD_MINUTES`) tính theo `Asia/Ho_Chi_Minh`. Tạo mới slot hoặc seed không kích hoạt. |
| **WL-BR-04** | Phù hợp & xếp hạng ứng viên | Khớp chuyên khoa (và bác sĩ nếu chỉ định), khoảng ngày nullable; xếp hạng `(priority DESC, created_at ASC, id ASC)` — không sort theo bảng chữ cái của chuỗi priority. Không lọc theo `preferred_type`. |
| **WL-BR-05** | Phát hành đề xuất & TTL | Tạo `appointment_offers` với `expires_at = now() + OFFER_TTL_MINUTES` (mặc định 15 phút) và thông báo in-app cho bệnh nhân. |
| **WL-BR-06** | Tạm giữ slot khi có đề xuất | Trong thời gian offer `pending` còn hạn, slot bị ẩn khỏi danh sách trống công khai và bị chặn đặt trực tiếp (`409`); chỉ trả về `available` công khai khi hết ứng viên phù hợp. |
| **WL-BR-07** | Bệnh nhân phản hồi đề xuất | Chấp nhận còn hạn → `accepted`, tạo lịch `booked` với `preferred_type`, đóng chờ `fulfilled`, thông báo 2 bên. Từ chối → `declined`, không mời lại đúng slot này (giữ chờ cho slot khác), mời người kế tiếp. |
| **WL-BR-08** | Hết hạn tự động qua sweeper | Quá `X` phút chưa phản hồi → sweeper chuyển `expired`, trả yêu cầu chờ về `waiting`, thông báo bệnh nhân và mời ứng viên kế tiếp. |
| **WL-BR-09** | Kết thúc khi hết ứng viên | Hàng chờ trống hoặc toàn bộ từ chối/hết hạn → slot về `available` công khai, gửi thông báo `waitlist_empty` / `waitlist_no_candidate` cho `staff`. |
| **WL-BR-10** | Xử lý xung đột lịch cá nhân | Bỏ qua ứng viên đã có lịch `booked`/`confirmed` hoặc offer `pending` còn hạn trùng giờ; kiểm tra lại ngay lúc bấm Chấp nhận (trùng → `409`, chuyển người kế tiếp). |
| **WL-BR-11** | An toàn tranh chấp đồng thời | Transaction + `FOR UPDATE` + `UNIQUE INDEX` (`one_active_appointment_per_slot`, `one_pending_offer_per_slot`); tối đa 1 lịch hẹn hoạt động trên 1 slot. |
| **WL-BR-12** | Kiểm tra quyền sở hữu ở service | Bệnh nhân chỉ xem/hủy yêu cầu và phản hồi đề xuất/đọc thông báo của chính mình (`403` nếu trái phép); `staff` quản lý toàn bộ. |
| **WL-BR-13** | Thông báo in-app | Lưu bảng `notifications`, hiển thị đúng người nhận (`patient`/`staff`), badge chưa đọc, đánh dấu đã đọc. Không SMS/email. |
| **WL-BR-14** | Bảo toàn hệ thống hiện có | 16 endpoint cũ và `14/14` test tích hợp cũ (`tests/api.test.js`) không bị phá vỡ hợp đồng request/response/status. |

---

## 5. Acceptance Criteria to Verify

### 5.1. `US-01` — Bệnh nhân đăng ký danh sách chờ & tự hủy yêu cầu
- **AC-01.1 (Happy Path):** Bệnh nhân đăng ký hợp lệ → tạo bản ghi `waiting`, `priority = 'normal'`, trả `201`; chống trùng yêu cầu đang mở cùng chuyên khoa/bác sĩ (`409`).
- **AC-01.2 (Alternative / Hủy yêu cầu):** Bệnh nhân hủy yêu cầu đang `waiting` hoặc `offered` của chính mình → chuyển `cancelled`, không còn được xét cho slot mới (nếu đang `offered` thì thu hồi offer và kích hoạt mời người kế tiếp).
- **AC-01.3 (Exception — Phân quyền):** Bệnh nhân A hủy bản ghi chờ của bệnh nhân B (hoặc xem/sửa trái quyền) → từ chối `403` tiếng Việt, dữ liệu B không đổi.
- **AC-01.4 (Exception — Dữ liệu):** Thiếu chuyên khoa, chuyên khoa/bác sĩ không tồn tại, hoặc khoảng ngày không hợp lệ → `400`/`404` tiếng Việt, không lộ thông tin SQL.

### 5.2. `US-02` — Bệnh nhân phản hồi đề xuất khung giờ trống
- **AC-02.1 (Happy Path — Accept):** Offer `pending` còn hạn, không trùng lịch → trong transaction tạo lịch `booked`, slot `booked`, offer `accepted`, entry `fulfilled`, gửi thông báo in-app cho bệnh nhân + nhân viên.
- **AC-02.2 (Alternative — Decline):** Từ chối offer `pending` → `declined`, không mời lại đúng slot đó (entry giữ `waiting` cho slot khác), tự động mời ứng viên phù hợp kế tiếp.
- **AC-02.3 (Timeout — Hết hạn):** Bấm Chấp nhận khi `expires_at <= now()` → từ chối `409` tiếng Việt; sweeper đóng `expired`, thông báo bệnh nhân và chuyển sang người kế tiếp.
- **AC-02.4 (Conflict — Xung đột lịch cá nhân):** Bệnh nhân có lịch khác trùng giờ trước khi bấm Chấp nhận → từ chối `409`, đóng offer của người này, chuyển sang ứng viên kế tiếp.
- **AC-02.5 (Conflict — Đồng thời):** Hai request tác động cùng slot (`accept` vs `accept`, `accept` vs `bookAppointment`, `sweeper` vs `accept`/`decline`) → tối đa 1 lịch hẹn hoạt động, request còn lại bị từ chối an toàn (`409`).

### 5.3. `US-03` — Tự động điều phối khi slot trống & kết thúc vòng đề xuất
- **AC-03.1 (Happy Path):** Hủy lịch (`booked`/`confirmed`) hoặc `staff` mở lại slot (`>= 30` phút) → xếp hạng đúng `(priority DESC, created_at ASC, id ASC)`, tạo 1 offer `pending`, tạm giữ slot và gửi thông báo.
- **AC-03.2 (Alternative — Hàng chờ trống):** Không có ứng viên khớp → không tạo offer, slot giữ `available` công khai, gửi thông báo `waitlist_empty` cho `staff`.
- **AC-03.3 (Alternative — Tất cả từ chối/hết hạn):** Toàn bộ N ứng viên từ chối/hết hạn → kết thúc vòng điều phối, slot mở `available` công khai và thông báo `waitlist_no_candidate` cho `staff`.
- **AC-03.4 (Exception — Sát giờ / Đã qua giờ):** Slot còn `< 30` phút hoặc đã qua giờ → không kích hoạt điều phối danh sách chờ.
- **AC-03.5 (Exception — Nhân viên chặn slot):** Slot đang có offer `pending` bị `staff` chặn (`available → booked`) → offer chuyển `revoked`, thông báo in-app cho bệnh nhân.

### 5.4. Nhóm Story bổ sung (`US-04`, `US-05`, `US-07`, `FR-014`)
- **US-04 (Staff Management):** Nhân viên lọc danh sách chờ (`specializationId`, `doctorId`, `priority`, `status`), tạo yêu cầu chờ hộ, gán/đổi ưu tiên (`urgent`/`high`/`normal` — **cả UI và API Backend phải bắt buộc `priorityReason` khi gán `high`/`urgent`**), theo dõi bảng đề xuất.
- **US-05 (In-app Notifications):** Bệnh nhân & nhân viên nhận thông báo đúng sự kiện qua polling `15000ms`, hiển thị badge chưa đọc, đánh dấu đã đọc (`POST /api/notifications/:id/read`).
- **US-07 (Config):** Thay đổi `OFFER_TTL_MINUTES`, `OFFER_MIN_LEAD_MINUTES`, `OFFER_SWEEP_INTERVAL_MS`, `APP_TIMEZONE` có hiệu lực đúng và báo lỗi lúc khởi động nếu cấu hình sai.
- **FR-014 / SC-005 (Regression):** Toàn bộ 16 API cũ và các luồng UI đặt/hủy lịch cũ hoạt động bình thường.

---

## 6. High-Risk Areas

| Mức ưu tiên | Khu vực rủi ro | Mô tả & Nguyên nhân |
| :---: | --- | --- |
| **P0 (Rất cao)** | **Kiểm thử UI E2E trên trình duyệt thật (Chưa từng chạy)** | Toàn bộ 20 frontend unit tests ở Batch 4 dùng `MockElement` trong Node.js. Chưa kiểm chứng thực tế trên trình duyệt: CSS layout, Light/Dark theme, responsive, XSS rendering, lỗi stale state khi chuyển tài khoản (`patient` ↔ `staff`), và tương tác DOM thật. |
| **P0 (Rất cao)** | **Tranh chấp đồng thời & thứ tự khóa (`FOR UPDATE`)** | Các kịch bản race condition (`acceptOffer` vs `bookAppointment`, `acceptOffer` vs `acceptOffer`, `sweepExpiredOffers` vs `acceptOffer`/`declineOffer`, 2 kích hoạt đồng thời trên 1 slot, `PUT /api/slots/:id` vs `acceptOffer`) nếu sai thứ tự khóa có thể gây deadlock hoặc double booking. |
| **P0 (Rất cao)** | **Lệch múi giờ (`UTC` vs `Asia/Ho_Chi_Minh`)** | `slots.date` + `start_time` lưu giờ địa phương trong khi PostgreSQL/Node chạy UTC. Sai lệch quy đổi sẽ làm hỏng mốc lead time `30` phút (`WL-BR-03`), lọc slot đã qua giờ, và giao khoảng thời gian gần nửa đêm. *(Lưu ý: Batch 3 từng ghi nhận `IT-12` về timezone fail sẵn từ Lượt 1, sau đó Batch 4 báo cáo `160/160` pass — QA cần xác minh kỹ các ca biên múi giờ).* |
| **P1 (Cao)** | **Đồng bộ đồng hồ đếm ngược UI & Sweeper (`15s` lag)** | Khi đồng hồ UI về `00:00` nhưng chu kỳ sweeper (`15000ms`) chưa chạy tới, người dùng có thể thấy trạng thái trễ hoặc bấm Chấp nhận đúng ranh giới hết hạn. Cần xác minh backend trả `409` chuẩn và UI tự dừng timer, hiển thị thông báo tiếng Việt rõ ràng. |
| **P1 (Cao)** | **Rò rỉ timer & stale state khi Logout / Chuyển tài khoản** | `main.js` (`pollingTimer`) và `patient.js` (`offerCountdownTimer`) dùng `setInterval`. Nếu logout giữa lúc request `await api(...)` đang bay hoặc đăng nhập lại tài khoản khác, có nguy cơ rò rỉ timer, ghi đè DOM hoặc giữ bộ lọc bác sĩ cũ (`RV-01`, `RV-02`). |
| **P1 (Cao)** | **Hồi quy hệ thống MedBook hiện có (`WL-BR-14`)** | Các file lõi `slotRepository.js`, `appointmentService.js`, `slotService.js`, `appointments.routes.js`, `doctors.routes.js` đã bị chỉnh sửa ở Batch 3 để gắn hook và giữ slot. Cần đảm bảo 16 API cũ và luồng đặt lịch thường không bị ảnh hưởng. |
| **P1 (Cao)** | **Thiếu validate `priorityReason` ở Backend (`waitingListService.js`)** | Theo quyết định đã chốt, Backend phải validate bắt buộc `priorityReason` khi gán/đổi mức `high`/`urgent` giống UI (`staff.js`). Hiện tại `waitingListService.js` chưa bắt buộc trường này khi gọi API trực tiếp. |
| **P2 (Trung bình)** | **Khả năng phục hồi khi restart server (`Issue 4`)** | `shutdown()` trong `server.js` chưa đợi tick `sweepExpiredOffers()` đang chạy dở kết thúc trước khi thoát; kiểm tra ở mức **smoke test** sau restart không bị treo offer quá hạn vĩnh viễn. |
| **P2 (Trung bình)** | **Bệnh nhân giữ nhiều offer `pending` cùng lúc (`C-2`)** | Đã được PO/Human chấp nhận: bệnh nhân có nhiều entry khác chuyên khoa/bác sĩ được phép nhận đồng thời nhiều offer `pending` ở các khung giờ không trùng nhau. Cần xác minh không gây nhầm lẫn luồng trên UI. |

---

## 7. Recommended Testing Strategy

Dựa trên kiến trúc (Node.js + Express + PostgreSQL 16 + Vanilla JS SPA) và hiện trạng bàn giao từ Development, đề xuất chiến lược kiểm thử 3 lớp bổ trợ nhau:

1. **API & Contract Testing (Mức độ: Bắt buộc — Trọng tâm Backend & Bảo mật)**
   - **Mục tiêu:** Xác minh toàn bộ endpoint mới (`/api/waiting-list`, `/api/my-waiting-list`, `/api/offers`, `/api/my-offers`, `/api/notifications`) và 16 endpoint cũ (`WL-BR-14`).
   - **Trọng tâm:** Validate input (`400`/`404`), phân quyền sở hữu ở tầng service (`403` khi `patient` tác động dữ liệu người khác hoặc gán priority), thông báo lỗi tiếng Việt không lộ SQL/stack trace, và kiểm tra hợp đồng JSON trả về (`expiresAt` ISO-8601 UTC, cấu trúc DTO).

2. **Integration & Concurrency Testing (Mức độ: Bắt buộc — Trọng tâm DB, Engine & Thời gian)**
   - **Mục tiêu:** Xác minh tương tác giữa Routes ↔ Services ↔ `offerEngine` ↔ PostgreSQL 16 thật (chạy tuần tự `--test-concurrency=1` khi dùng chung DB, và dùng `Promise.all` bên trong từng ca tranh chấp).
   - **Trọng tâm:**
     - Thuật toán xếp hạng `(priority DESC, created_at ASC, id ASC)`, lọc trùng lịch cá nhân, loại trừ `declined`/`expired` đúng slot, múi giờ `Asia/Ho_Chi_Minh` và mốc `30` phút.
     - Tranh chấp đồng thời (`acceptOffer` vs `acceptOffer`, `acceptOffer` vs `bookAppointment`, `sweeper` vs `accept`/`decline`, `PUT /api/slots/:id` vs `acceptOffer`).
     - Sweeper hết hạn (dùng cấu hình rút ngắn `OFFER_TTL_MINUTES=1`, `OFFER_SWEEP_INTERVAL_MS=5000` đã được phê duyệt) & kiểm tra mức **smoke test** khả năng phục hồi sau khi restart container `app`.

3. **End-to-End (E2E) Testing trên Trình duyệt thật (Mức độ: Bắt buộc — Ưu tiên cao nhất cho giai đoạn QA)**
   - **Mục tiêu:** Lấp khoảng trống chưa kiểm thử trình duyệt thật từ Development. Kiểm thử khép kín từ thao tác người dùng trên UI → API → PostgreSQL → Polling/UI cập nhật lại.
   - **Trọng tâm:**
     - Luồng 2 vai trò song song (2 trình duyệt / tab riêng biệt cho `patient` và `staff`): Bệnh nhân đăng ký chờ → Nhân viên nâng ưu tiên kèm lý do → Hủy lịch/Mở lại slot → Bệnh nhân thấy thẻ đề xuất + đếm ngược `MM:SS` qua polling `15s` → Chấp nhận / Từ chối / Hết hạn → Hộp thông báo & badge chưa đọc cập nhật ở cả 2 bên.
     - Kịch bản thao tác lỗi/biên trên UI: Logout giữa chừng, chuyển tài khoản `patient` ↔ `staff`, đếm ngược về `00:00` rồi bấm Chấp nhận (`toast` lỗi `409`), kiểm tra hiển thị Light/Dark theme và responsive.

---

## 8. Open Questions & Confirmed Decisions

### 8.1. Các điểm đã được xác nhận (Confirmed Decisions)
1. **Giữ nhiều offer `pending` cùng lúc (`C-2`):** **Chấp nhận** — Bệnh nhân có nhiều yêu cầu chờ khác chuyên khoa/bác sĩ có thể nhận đồng thời nhiều offer `pending` ở các khung giờ không trùng nhau.
2. **Giới hạn số yêu cầu chờ & ngưỡng từ chối/hết hạn liên tiếp (`R-06`):** **Chấp nhận** — Chưa áp giới hạn cứng số yêu cầu chờ đang hoạt động (ngoài ràng buộc không trùng mục tiêu) và chưa áp ngưỡng tự động tạm dừng khi từ chối/hết hạn liên tiếp.
3. **Validate `priorityReason` trên Backend (`waitingListService.js`):** **Bắt buộc ở cả BE và UI** — Backend phải validate giống nghiệp vụ UI (`staff.js`), bắt buộc `priorityReason` khi gán/đổi lên `high`/`urgent`. *(Lưu ý: `waitingListService.js` hiện tại chưa bắt buộc khi gọi API trực tiếp — cần Dev bổ sung trước hoặc QA ghi nhận defect khi test API).*
4. **Cấu hình thời gian cho E2E Testing:** **Được phép** dựng môi trường test E2E với `OFFER_TTL_MINUTES` (ví dụ `1` phút) và `OFFER_SWEEP_INTERVAL_MS` (ví dụ `5000ms`) rút ngắn để kiểm thử luồng timeout thực tế trên UI thay vì chờ 15 phút.
5. **Kiểm thử phục hồi sau restart (`Issue 4`):** Chỉ kiểm tra ở mức **smoke test** đối với kịch bản `docker compose restart app` đúng lúc offer sắp/đang hết hạn.
6. **Trình duyệt & kích thước màn hình mục tiêu (E2E):** **Đã chốt** — Google Chrome thật trên 2 độ phân giải: Desktop (`1440x900`) và Mobile (`390x844`), kiểm thử cả 2 giao diện **Light** và **Dark**.
7. **Quy chuẩn Evidence E2E (Quyết định từ Human):**
   - Thực thi lại E2E testing kèm **chụp ảnh màn hình theo thứ tự từng bước** (`01-...`, `02-...`).
   - Tổ chức thư mục `evidence/` phân cấp theo `<role>/<viewport>/<test-case>/`: tách riêng `patient/` và `staff/`, trong mỗi role tách `desktop/` (`1440x900`) và `mobile/` (`390x844`), và trong mỗi viewport tách thư mục theo từng test case (`QA-E2E-xx`).
   - Bắt buộc có E2E và evidence cho **cả 2 vai trò `patient` và `staff`** trên cả Desktop và Mobile.

### 8.2. Điểm còn mở (Đã giải quyết)
- ~~**Trình duyệt mục tiêu & độ phân giải màn hình (Desktop/Mobile):**~~ Đã chốt ở mục `8.1.6` (Google Chrome, `1440x900` Desktop & `390x844` Mobile).
