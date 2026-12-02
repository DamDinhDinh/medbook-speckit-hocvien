# Architecture Blueprint: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature**: `001-waiting-list` | **Ngày**: 2026-11-26  
**Nguồn tổng hợp**: `specs/001-waiting-list/plan.md`, `research.md`, `data-model.md`, `contracts/waiting-list-api.md`

---

## 1. Sơ đồ kiến trúc High-Level (Mermaid)

```mermaid
flowchart TB
  subgraph Client["Frontend (Vanilla JS SPA - public/)"]
    UI["patient.js / staff.js\n(index.html)"]
    Poller["main.js\n(Polling GET /api/my-offers & /api/notifications)"]
  end

  subgraph Server["Node.js 20 + Express 4 (medbook/server.js)"]
    MW["Middleware\ndemoAuth + requireRole"]

    subgraph Routes["Routes Layer"]
      R_Old["appointments.routes.js\ndoctors.routes.js\n(16 API cũ giữ nguyên)"]
      R_New["waitingList.routes.js\noffers.routes.js\nnotifications.routes.js"]
    end

    subgraph Services["Services Layer"]
      S_Old["appointmentService.js\nslotService.js"]
      S_New["waitingListService.js\nofferService.js\nnotificationService.js"]
      Engine["offerEngine.js\n(In-process, không state RAM)"]
    end

    Sweeper["Sweeper (setInterval)\nOFFER_SWEEP_INTERVAL_MS = 15000ms"]

    subgraph Repos["Repositories Layer (SQL thuần $1, $2...)"]
      Repo_Old["slotRepository.js\nappointmentRepository.js"]
      Repo_New["waitingListRepository.js\nofferRepository.js\nnotificationRepository.js"]
    end
  end

  subgraph DB["PostgreSQL 16"]
    T_Old["Bảng hiện có (giữ nguyên schema)\nslots, appointments,\npatients, users, doctors, specializations"]
    T_New["Bảng mới\nwaiting_list_entries,\nappointment_offers, notifications"]
  end

  UI -->|"HTTP + X-Demo-User-Id"| MW
  Poller -->|"HTTP Polling"| MW
  MW --> R_Old
  MW --> R_New

  R_Old --> S_Old
  R_Old -->|"Sau COMMIT & ngoài transaction\n(cancel / updateSlot)"| Engine
  R_New --> S_New
  R_New -->|"Sau COMMIT & ngoài transaction\n(decline / cancel offered)"| Engine

  Sweeper -->|"Định kỳ quét expired\n(FOR UPDATE SKIP LOCKED)"| Engine

  S_Old --> Repo_Old
  S_New --> Repo_New
  Engine -->|"Chỉ gọi Repository + getClient()"| Repo_Old
  Engine -->|"Chỉ gọi Repository + getClient()"| Repo_New

  Repo_Old --> T_Old
  Repo_New --> T_New
  Repo_Old -.->|"Kiểm tra pending offer\n(listAvailable / bookAppointment)"| T_New
```

---

## 2. Danh sách Component THÊM / SỬA trên codebase MedBook hiện có

### 2.1. Thành phần SỬA ĐỔI (tối thiểu, giữ nguyên 16 endpoint và 14 test cũ)

| Đường dẫn file | Nội dung sửa đổi |
| --- | --- |
| `medbook/server.js` | Gắn 3 router mới dưới `/api`; khởi động `offerEngine.startSweeper()` sau `listen()` và dừng khi tắt tiến trình (`SIGINT`/`SIGTERM`). |
| `medbook/src/db/migrate.js` | Bổ sung 3 bảng mới (`waiting_list_entries`, `appointment_offers`, `notifications`) cùng các `CHECK` constraint và `UNIQUE INDEX` / index phục vụ truy vấn; **không sửa** 6 bảng hiện có. |
| `medbook/src/db/seed.js` | Giữ nguyên tương thích; `resetData` bổ sung `TRUNCATE` 3 bảng mới. |
| `medbook/src/repositories/slotRepository.js` | Cập nhật `listAvailable` và `listAvailableByDoctor` loại trừ slot đang có `appointment_offers` ở trạng thái `pending` còn hạn; thêm helper kiểm tra pending offer. |
| `medbook/src/services/appointmentService.js` | `bookAppointment` kiểm tra trong transaction (sau khi khóa dòng `slots` bằng `FOR UPDATE`) nếu slot đang có offer `pending` thì trả `409`; `cancelAppointment` giữ nguyên transaction. |
| `medbook/src/services/slotService.js` | Bọc `updateSlot` trong transaction + `FOR UPDATE` (khắc phục khe hở `HT-GAP-10`), trả về trạng thái chuyển đổi để tầng route kích hoạt Offer Engine. |
| `medbook/src/routes/appointments.routes.js` | Sau khi `appointmentService.cancelAppointment` trả kết quả (đã `COMMIT`), gọi `offerEngine.onSlotBecameAvailable(result.slotId)`. |
| `medbook/src/routes/doctors.routes.js` | Sau khi `slotService.updateSlot` commit: nếu slot chuyển `booked → available` gọi `offerEngine.onSlotBecameAvailable(slotId)`; nếu `available → booked` gọi `offerEngine.onSlotBlocked(slotId)` để thu hồi offer `pending`. |
| `medbook/public/index.html` | Bổ sung khu vực UI cho Danh sách chờ, Đề xuất của tôi và Hộp thông báo. |
| `medbook/public/js/main.js` | Bổ sung polling `GET /api/my-offers` và hộp thông báo `GET /api/notifications`; lắng nghe sự kiện `medbook:reload`. |
| `medbook/public/js/views/patient.js` | UI đăng ký danh sách chờ, xem/hủy yêu cầu chờ, chấp nhận/từ chối đề xuất (`offer`). |
| `medbook/public/js/views/staff.js` | UI quản lý danh sách chờ, gán/điều chỉnh mức ưu tiên y tế, theo dõi các đề xuất điều phối. |

### 2.2. Thành phần THÊM MỚI

| Đường dẫn file | Vai trò |
| --- | --- |
| `medbook/src/repositories/waitingListRepository.js` | CRUD `waiting_list_entries`, truy vấn chọn ứng viên xếp hạng (`urgent > high > normal`, `created_at ASC`, `id ASC`) và kiểm tra xung đột lịch. |
| `medbook/src/repositories/offerRepository.js` | CRUD `appointment_offers`, `findPendingBySlotForUpdate`, `findExpiredPendingForUpdateSkipLocked`. |
| `medbook/src/repositories/notificationRepository.js` | Tạo và đọc thông báo trong `notifications`, đánh dấu đã đọc (`markAsRead`). |
| `medbook/src/services/offerEngine.js` | Điều phối in-process không giữ state RAM, chỉ gọi xuống các repository và `getClient()`, chạy `sweepExpiredOffers()` định kỳ. |
| `medbook/src/services/waitingListService.js` | Nghiệp vụ đăng ký, xem, đổi mức ưu tiên, hủy yêu cầu chờ và kiểm tra quyền sở hữu. |
| `medbook/src/services/offerService.js` | Xử lý `my-offers`, `GET /api/offers`, `acceptOffer` (transaction + kiểm tra xung đột + lock), `declineOffer`. |
| `medbook/src/services/notificationService.js` | Lấy danh sách thông báo, `markAsRead` và kiểm tra quyền sở hữu (`notification.user_id === req.user.id`). |
| `medbook/src/routes/waitingList.routes.js` | Định nghĩa endpoint `/api/waiting-list`, `/api/my-waiting-list`, `/api/waiting-list/:id/priority`, `/api/waiting-list/:id/cancel`. |
| `medbook/src/routes/offers.routes.js` | Định nghĩa endpoint `/api/my-offers`, `/api/offers`, `/api/offers/:id/accept`, `/api/offers/:id/decline`. |
| `medbook/src/routes/notifications.routes.js` | Định nghĩa endpoint `/api/notifications`, `/api/notifications/:id/read`. |
| `medbook/tests/waiting-list.test.js` | Test tích hợp HTTP thật + PostgreSQL thật theo tiêu chí chấp nhận (AC/SC), test đồng thời `Promise.all` và phân quyền `403`. |

*(Ghi chú theo `research.md`: phần giao diện danh sách chờ có thể đặt ở `public/js/views/waitingList.js` hoặc tích hợp trực tiếp vào `patient.js` / `staff.js` theo cấu trúc `plan.md`.)*

### 2.3. Thành phần giữ nguyên tuyệt đối

- **16 endpoint hiện có** (`HT-API-01` → `HT-API-16`) và **14 ca kiểm thử tích hợp** trong `medbook/tests/api.test.js`.
- **6 bảng hiện có** (`patients`, `users`, `specializations`, `doctors`, `slots`, `appointments`) không thay đổi cột hay `CHECK` constraint (`slots.status` giữ nguyên `'available' | 'booked'`; `appointments.status` giữ nguyên `'booked' | 'confirmed' | 'cancelled'`).

---

## 3. Quyết định công nghệ & Thiết kế chi tiết

1. **Ngăn xếp cố định, 0 dependency runtime mới**:
   - Giữ nguyên Node.js 20 (CommonJS backend, ES module frontend), `express` (`^4.19.2`), `pg` (`^8.12.0`), SQL thuần tham số hóa (`$1, $2, ...`), không ORM, không Redis/BullMQ/node-cron, vận hành một lệnh qua `docker compose up` (2 container `db` + `app`).
2. **Kiến trúc Offer Engine (Phương án B)**:
   - **Offer Engine in-process (`offerEngine.js`)**, **PostgreSQL là nguồn sự thật duy nhất (Single Source of Truth)**, không lưu timer hay hàng đợi trong RAM.
   - **Kích hoạt tức thì sau commit**: Route gọi `offerEngine` **sau khi transaction của service đã `COMMIT` và nằm ngoài transaction đó** (khi hủy lịch `cancelAppointment`, mở lại/chặn slot `updateSlot`, từ chối `declineOffer`, hoặc hủy yêu cầu chờ đang `offered`), đảm bảo mục tiêu phát hành `< 3 giây` (`SC-001`) và không tạo phụ thuộc service-gọi-service.
   - **Sweeper định kỳ (`setInterval`)**: Chạy trong `server.js` với chu kỳ `OFFER_SWEEP_INTERVAL_MS` (mặc định `15000` ms = 15 giây) để quét và xử lý offer quá hạn.
3. **`AppointmentOffer` (`appointment_offers`) là thực thể độc lập**:
   - Không thêm trạng thái mới vào `appointments.status` hay `slots.status`.
   - Khi có offer `pending`, slot vẫn giữ `slots.status = 'available'` nhưng được giữ riêng qua 3 lớp: (1) partial `UNIQUE INDEX one_pending_offer_per_slot`; (2) `listAvailable` / `listAvailableByDoctor` loại trừ slot đang có offer `pending`; (3) `bookAppointment` kiểm tra trong transaction sau `slots FOR UPDATE` và trả `409`.
4. **Thông báo in-app qua bảng `notifications` & HTTP Polling**:
   - Lưu thông báo cho cả bệnh nhân và nhân viên trong `notifications`; bệnh nhân polling `GET /api/my-offers` và `GET /api/notifications` (không dùng WebSocket/SSE).
5. **Chống đề xuất lặp lại & Kiểm tra xung đột lịch kép**:
   - Truy vấn chọn ứng viên loại trừ mọi `waiting_list_entries` có `patient_id` đã từng có `appointment_offers` ở trạng thái `declined` hoặc `expired` trên cùng `slot_id`.
   - Kiểm tra giao khoảng thời gian cùng ngày (`s2.date = s1.date AND s2.start_time < s1.end_time AND s2.end_time > s1.start_time`) với các `appointments` (`booked`, `confirmed`) và `appointment_offers` (`pending` còn hạn) của cùng bệnh nhân ở cả lúc chọn ứng viên và lúc `acceptOffer` trong transaction.
6. **Cấu hình môi trường & Bảo vệ lỗi**:
   - Biến môi trường: `OFFER_TTL_MINUTES` (mặc định `15`), `OFFER_MIN_LEAD_MINUTES` (mặc định `30`), `OFFER_SWEEP_INTERVAL_MS` (mặc định `15000`).
   - Chuẩn hóa validate đầu vào (số nguyên, ngày `YYYY-MM-DD`, enum) ở service/validator trước khi chạm DB; trả `400/403/404/409` bằng tiếng Việt rõ ràng, không lộ tên bảng/SQL/stack trace; kiểm tra quyền sở hữu bản ghi ở tầng service (`403`).
7. **Ngưỡng nâng cấp lên Phương án C (Broker + Worker riêng)**:
   - Chỉ cân nhắc khi được phép sửa đổi Constitution II và xuất hiện một trong các điều kiện: tải điều phối vượt ngưỡng single-process (> 500 sự kiện/phút hoặc thời gian quét sweeper > `OFFER_SWEEP_INTERVAL_MS`), tích hợp kênh thông báo ngoài độ trễ cao (SMS/Zalo/Email/Push cần retry/DLQ), hoặc chạy đa instance cần tách DB pool background job khỏi HTTP pool.

---

## 4. Trade-off Analysis

Ba phương án kiến trúc đã được đánh giá trong `research.md`:
- **Phương án A (Đồng bộ trong Service + lazy check)**: Nhúng logic chọn ứng viên và tạo offer trực tiếp vào `cancelAppointment` / `updateSlot`. **Loại** vì không xử lý được timeout chủ động khi không có request đến sau (vi phạm `FR-008`, `FR-009`, `SC-002`), kéo dài lock dòng `slots` và trộn lẫn nghiệp vụ giữa các service.
- **Phương án B (Offer Engine in-process + PostgreSQL + Sweeper `setInterval`)**: **Được chọn** vì xử lý chủ động hết hạn, 0 dependency mới, tuân thủ phân lớp, restart không mất dữ liệu và giữ nguyên 100% hợp đồng cũ.
- **Phương án C (Message Broker + Worker riêng)**: Tách `worker.js` và thêm Redis/BullMQ hoặc RabbitMQ. **Loại** vì vi phạm trực tiếp nguyên tắc không thêm dependency runtime (Constitution II) và phá vỡ kiến trúc vận hành một lệnh `docker compose up` (2 container `db` + `app`).

### Ma trận so sánh có trọng số (thang điểm 1–5)

| Tiêu chí | Trọng số | Phương án A (Đồng bộ trong Service) | Điểm × TS (A) | Phương án B (In-process Engine + DB + Sweeper) | Điểm × TS (B) | Phương án C (Broker + Worker riêng) | Điểm × TS (C) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Độ tin cậy (Reliability)** *(không mất timeout, đồng thời, phục hồi sau restart)* | **25%** | 1 | 0.25 | 5 | 1.25 | 5 | 1.25 |
| **Khả năng bảo trì & Tuân thủ Constitution** *(phân lớp, 0 dependency mới)* | **25%** | 2 | 0.50 | 5 | 1.25 | 1 | 0.25 |
| **Độ phức tạp triển khai (Simplicity)** *(điểm cao = đơn giản)* | **20%** | 4 | 0.80 | 4 | 0.80 | 1 | 0.20 |
| **Hiệu năng (Performance)** *(độ trễ < 3s, tải DB)* | **15%** | 3 | 0.45 | 4 | 0.60 | 5 | 0.75 |
| **Khả năng mở rộng (Scalability)** | **10%** | 2 | 0.20 | 3 | 0.30 | 5 | 0.50 |
| **Khả năng rollback (Rollback)** *(tắt/gỡ tính năng an toàn)* | **5%** | 2 | 0.10 | 5 | 0.25 | 2 | 0.10 |
| **Tổng điểm có trọng số** | **100%** | | **2.30 / 5.00** | | **4.45 / 5.00** | | **3.05 / 5.00** |

---

## 5. Rủi ro chính & Cách giảm thiểu

| Rủi ro | Mô tả kịch bản | Biện pháp giảm thiểu trong thiết kế |
| --- | --- | --- |
| **1. Hai người / hai request cùng `accept` (hoặc `accept` đụng đặt lịch trực tiếp `bookAppointment`)** | Hai bệnh nhân (hoặc cùng bệnh nhân bấm đúp) cùng gọi `POST /api/offers/:id/accept`, hoặc một người đặt trực tiếp `POST /api/appointments` đúng lúc người được đề xuất bấm chấp nhận, gây nguy cơ double booking. | • `acceptOffer` mở transaction `BEGIN`, khóa dòng `appointment_offers` (`FOR UPDATE`) rồi khóa dòng `slots` (`FOR UPDATE`), sau đó mới kiểm tra `offer.status === 'pending'`, `expires_at > now()`, `slot.status === 'available'` và xung đột lịch bệnh nhân (trả `409` nếu không thỏa).<br>• `bookAppointment` khóa dòng `slots` bằng `FOR UPDATE` và kiểm tra không có offer `pending` trước khi tạo lịch (trả `409`).<br>• Tầng DB chốt chặn bằng `UNIQUE INDEX` `one_active_appointment_per_slot` và `one_pending_offer_per_slot`. |
| **2. Sweeper chạy song song (trùng chu kỳ / đa instance) hoặc đụng `accept` / `decline`** | Hai lượt sweeper chạy chồng nhau cùng quét một offer quá hạn, hoặc sweeper đóng `expired` đúng lúc bệnh nhân gửi `accept` / `decline`. | • Sweeper truy vấn bằng `FOR UPDATE SKIP LOCKED` (`findExpiredPendingForUpdateSkipLocked`) trong transaction riêng cho từng offer, khiến các lượt quét song song tự bỏ qua dòng đang bị khóa.<br>• `declineOffer` và `expireOffer` dùng cập nhật có điều kiện (`UPDATE ... WHERE status = 'pending' RETURNING`); `acceptOffer` khóa dòng và kiểm tra cứng `expires_at > now()` trong DB.<br>• `one_pending_offer_per_slot` ngăn phát hành 2 offer `pending` cùng lúc cho 1 slot nếu có kích hoạt đồng thời. |
| **3. Nhân viên chặn/mở slot (`PUT /api/slots/:id`) tranh chấp với `acceptOffer` / `bookAppointment`** | Khe hở thiếu khóa dòng khi cập nhật trạng thái slot (`HT-GAP-10`). | • Bọc `slotService.updateSlot` trong transaction + `FOR UPDATE`.<br>• Nếu chuyển `available → booked`, gọi `offerEngine.onSlotBlocked(slotId)` sau commit để chuyển offer `pending` sang `revoked` và thông báo cho bệnh nhân. |
| **4. Crash hoặc khởi động lại container `app` làm mất timeout** | Offer đang `pending` bị treo vĩnh viễn nếu đếm giờ bằng `setTimeout` trong RAM. | • Offer Engine không giữ bất kỳ state nào trong RAM; toàn bộ `expires_at` lưu tại PostgreSQL.<br>• Chu kỳ sweeper đầu tiên sau khi server khởi động lại tự động quét và đóng các offer quá hạn để luân chuyển tiếp. |
| **5. Lỗi ở bước điều phối Offer Engine làm hỏng giao dịch hủy lịch / mở slot** | Nếu gộp điều phối vào transaction hủy lịch, lỗi điều phối sẽ rollback luôn việc hủy lịch hoặc giữ khóa `slots` quá lâu. | • Gọi `offerEngine` **sau commit và ngoài transaction** từ tầng route; thao tác hủy lịch/mở slot trả kết quả ngay, còn lỗi điều phối tạm thời sẽ được sweeper hoặc lần kích hoạt sau xử lý. |
| **6. Đề xuất lặp lại vô tận hoặc bệnh nhân bị trùng lịch** | Bệnh nhân từ chối/hết hạn lại được đề xuất đúng slot cũ, hoặc nhận 2 lịch trùng giờ. | • Truy vấn ứng viên loại trừ `patient_id` đã từng có offer `declined` hoặc `expired` trên `slot_id`.<br>• Kiểm tra xung đột lịch kép (lúc chọn ứng viên và lúc `acceptOffer` trong transaction).<br>• `UNIQUE INDEX one_active_waiting_entry_per_patient_target` ngăn đăng ký trùng yêu cầu chờ đang mở. |
| **7. Độ trễ hết hạn khi dùng Sweeper định kỳ** | Offer không đổi sang `expired` tức thời đúng giây `expires_at` nếu chu kỳ quét chưa tới. | • Độ trễ luân chuyển tối đa bằng `OFFER_SWEEP_INTERVAL_MS` (mặc định 15 giây).<br>• Do `acceptOffer` luôn kiểm tra `expires_at > now()` trong transaction, bệnh nhân không thể chấp nhận offer quá hạn kể cả khi sweeper chưa kịp quét (`409`). |
