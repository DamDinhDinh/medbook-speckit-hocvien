# Research: Quản lý linh hoạt danh sách chờ (Waiting List) & Offer Engine

**Feature**: `001-waiting-list` | **Date**: 2026-11-26 | **Constitution**: `medbook/.specify/memory/constitution.md`

---

## 1. Bối cảnh kỹ thuật và ràng buộc bất biến

- **Ngăn xếp cố định (Constitution II & Ràng buộc kỹ thuật)**: Node.js 20, Express 4 (`^4.19.2`), PostgreSQL 16 (`pg ^8.12.0`), SQL thuần tham số hóa (`$1, $2, ...`), frontend HTML/CSS/JS thuần (ES module, không build step). **Không thêm bất kỳ dependency runtime nào ngoài `express` và `pg`**.
- **Vận hành một lệnh (Constitution II)**: Khởi chạy bằng `docker compose up` (hoặc `npm start` với PostgreSQL 16). Không có tiến trình worker tách biệt hay message broker ngoài trong `docker-compose.yml`.
- **Bảo toàn hợp đồng cũ (Constitution I)**: 16 endpoint hiện có và 14 ca kiểm thử tích hợp (`tests/api.test.js`) phải giữ nguyên 100%.
- **Kiến trúc phân lớp (Constitution III)**: `route → service → repository`; service không gọi service khác; service không chạm HTTP `req`/`res`.
- **Đồng thời & nhất quán (Constitution V)**: Mọi thao tác đổi `slots.status` phải nằm trong transaction với `FOR UPDATE`; chuyển trạng thái đơn lẻ dùng cập nhật có điều kiện (`UPDATE ... WHERE status = ... RETURNING`); ràng buộc sống còn được bảo vệ bằng `UNIQUE INDEX` ở PostgreSQL.

---

## 2. Đánh giá 3 phương án kiến trúc cho Offer Engine

Bài toán cốt lõi của Offer Engine:
1. Khi một slot chuyển về `available` (do hủy lịch `POST /api/appointments/:id/cancel` hoặc nhân viên mở lại `PUT /api/slots/:id`) và còn tối thiểu 30 phút trước giờ khám, chọn ứng viên phù hợp nhất (`urgent > high > normal`, `created_at ASC`, `id ASC`), kiểm tra không trùng lịch và chưa từng từ chối slot đó, rồi phát hành đề xuất (`AppointmentOffer`) với thời hạn `OFFER_TTL_MINUTES` (mặc định 15 phút).
2. Khi đề xuất hết hạn (`expires_at <= now()`) mà bệnh nhân chưa phản hồi, tự động đóng đề xuất (`expired`), thông báo cho bệnh nhân và luân chuyển sang ứng viên kế tiếp (hoặc trả slot về công khai nếu hết ứng viên).
3. Đảm bảo an toàn đồng thời khi nhiều yêu cầu chấp nhận / đặt trực tiếp / hết hạn xảy ra cùng lúc.

### Phương án A: Xử lý đồng bộ hoàn toàn trong `appointmentService` / `slotService`

- **Cách tiếp cận**: Nhúng trực tiếp logic tìm ứng viên và tạo `AppointmentOffer` vào bên trong `appointmentService.cancelAppointment` và `slotService.updateSlot` (cùng transaction hoặc ngay sau khi đổi trạng thái slot). Không có tiến trình nền hay bộ quét định kỳ; việc hết hạn được kiểm tra lười (lazy check) khi có request HTTP mới đọc vào slot hoặc offer.
- **Component thêm/sửa trên codebase hiện có**:
  - Sửa `src/services/appointmentService.js` (`cancelAppointment`) và `src/services/slotService.js` (`updateSlot`) để gọi trực tiếp logic chọn ứng viên và chèn `appointment_offers`.
  - Thêm `src/repositories/waitingListRepository.js`, `src/repositories/offerRepository.js`, `src/repositories/notificationRepository.js`.
  - Thêm kiểm tra hết hạn lười trong các endpoint đọc/đặt (`slotRepository`, `offerService`).
- **Hạn chế chí tử**:
  - **Không xử lý được timeout chủ động**: Nếu không có request nào chạm vào slot sau khi hết `X` phút, đề xuất `pending` vẫn treo mãi, không tự động chuyển sang bệnh nhân B và không tự động mở lại slot công khai khi hết hàng chờ (vi phạm **FR-008**, **FR-009**, **SC-002**).
  - **Vi phạm Constitution III & kéo dài lock transaction**: Nếu chạy trong cùng transaction hủy lịch/mở slot, transaction giữ khóa dòng `slots` lâu hơn và trộn lẫn nghiệp vụ hủy lịch với điều phối danh sách chờ; nếu `appointmentService` và `slotService` đều tự nhúng logic điều phối sẽ trùng lặp code hoặc tạo phụ thuộc chéo.

### Phương án B: Offer Engine in-process, DB là nguồn sự thật, Sweeper `setInterval` quét offer hết hạn

- **Cách tiếp cận**:
  - Tách **Offer Engine** (`src/services/offerEngine.js`) làm thành phần điều phối độc lập chạy in-process trong tiến trình Node.js của Express.
  - **PostgreSQL là nguồn sự thật duy nhất (Single Source of Truth)**: Offer Engine **không giữ state trong bộ nhớ** (không lưu timer `setTimeout` theo từng offer, không giữ hàng đợi trên RAM). Mọi trạng thái nằm trong các bảng `waiting_list_entries`, `appointment_offers`, `notifications`, `slots`.
  - **Kích hoạt tức thì (Event-driven in-process, sau commit)**: Sau khi transaction hủy lịch (`cancelAppointment`) hoặc mở lại slot (`updateSlot`) đã `COMMIT` thành công và **ngoài transaction** của service gọi nó, route/hook gọi `offerEngine.dispatchForSlot(slotId)` để phát hành đề xuất đầu tiên ngay lập tức (< 3 giây, đạt **SC-001**). Tương tự, khi bệnh nhân từ chối đề xuất (`declineOffer`), sau khi commit trạng thái `declined`, gọi `offerEngine.dispatchForSlot(slotId)` để chuyển ngay cho người kế tiếp.
  - **Sweeper định kỳ (`setInterval`)**: Khởi động cùng `server.js` (ví dụ mỗi `OFFER_SWEEP_INTERVAL_MS`, mặc định `15000` ms = 15 giây). Mỗi chu kỳ sweeper truy vấn DB tìm các `appointment_offers` có `status = 'pending' AND expires_at <= now()`, khóa dòng từng offer trong transaction riêng (`FOR UPDATE SKIP LOCKED`), cập nhật sang `expired` có điều kiện, tạo thông báo hết hạn cho bệnh nhân, rồi gọi `dispatchForSlot(slotId)` để chuyển sang ứng viên kế tiếp hoặc kết thúc vòng điều phối.
  - **Chỉ gọi xuống repository**: Offer Engine chỉ gọi các hàm repository (`slotRepository`, `waitingListRepository`, `offerRepository`, `appointmentRepository`, `notificationRepository`) và `getClient()` từ `src/db/pool.js`; không gọi service khác.
  - **Thông báo in-app**: Lưu vào bảng `notifications` và bệnh nhân polling `GET /api/my-offers` (cùng hộp thông báo).
- **Component thêm/sửa trên codebase hiện có**:
  - **Thêm mới**:
    - `src/db/migrate.js` (bổ sung bảng `waiting_list_entries`, `appointment_offers`, `notifications` và các `UNIQUE INDEX`).
    - `src/repositories/waitingListRepository.js`, `src/repositories/offerRepository.js`, `src/repositories/notificationRepository.js`.
    - `src/services/waitingListService.js`, `src/services/offerService.js`, `src/services/notificationService.js`, `src/services/offerEngine.js`.
    - `src/routes/waitingList.routes.js`, `src/routes/offers.routes.js`, `src/routes/notifications.routes.js`.
    - `public/js/views/waitingList.js` (hoặc tích hợp vào `patient.js` / `staff.js` + polling `GET /api/my-offers` trong `main.js`).
  - **Sửa tối thiểu (không đổi hợp đồng 16 API cũ)**:
    - `server.js`: gắn 3 router mới dưới `/api`, khởi động `offerEngine.startSweeper()` sau `listen()` và dừng khi tắt tiến trình (`SIGINT`/`SIGTERM`).
    - `src/routes/appointments.routes.js`: sau khi `appointmentService.cancelAppointment` trả kết quả (đã commit), gọi `offerEngine.onSlotBecameAvailable(result.slotId)`.
    - `src/routes/doctors.routes.js` & `src/services/slotService.js`: dùng transaction + `FOR UPDATE` trong `updateSlot` (khắc phục khe hở `HT-GAP-10`), sau commit nếu slot chuyển từ `booked → available` gọi `offerEngine.onSlotBecameAvailable(slotId)`, nếu `available → booked` gọi `offerEngine.onSlotBlocked(slotId)` để thu hồi offer đang `pending`.
    - `src/repositories/slotRepository.js` & `src/services/appointmentService.js`: `listAvailable` / `listAvailableByDoctor` loại trừ slot đang có `appointment_offers` `pending` còn hạn; `bookAppointment` kiểm tra trong transaction (sau `slots FOR UPDATE`) nếu có offer `pending` thì trả `409`.

### Phương án C: Message Broker + Worker riêng

- **Cách tiếp cận**: Tách Offer Engine và bộ đếm timeout thành một worker process độc lập giao tiếp qua message broker (Redis/BullMQ, RabbitMQ hoặc Kafka). Khi hủy lịch/mở slot, API server đẩy event `slot.available` hoặc delayed job (`delay = OFFER_TTL_MINUTES`) vào broker; worker tiêu thụ event, chạy logic chọn ứng viên và xử lý hết hạn.
- **Component thêm/sửa trên codebase hiện có**:
  - Thêm service `redis` (hoặc `rabbitmq`) và `worker` vào `docker-compose.yml`.
  - Thêm thư viện client (`bullmq`, `ioredis` hoặc `amqplib`) vào `package.json`.
  - Thêm `worker.js` làm entrypoint thứ hai, tách cấu hình môi trường, retry/DLQ, healthcheck cho broker & worker.
  - Sửa `appointments.routes.js` / `doctors.routes.js` để publish event (hoặc thêm bảng Outbox để tránh mất event khi crash giữa DB commit và broker publish).
- **Lý do loại**:
  - **Vi phạm trực tiếp Constitution II**: Thêm dependency runtime ngoài `express` và `pg` (`bullmq`/`ioredis`/`amqplib`).
  - **Vi phạm cam kết "một lệnh chạy"**: Phá vỡ kiến trúc đơn giản của `docker compose up` (2 container `db` + `app`), tăng chi phí vận hành, cấu hình CI/CD và debug cho bản demo giảng dạy.

---

## 3. Ma trận so sánh trade-off có trọng số

Thang điểm từ **1** (kém nhất) đến **5** (tốt nhất). Trọng số phản ánh mức độ ưu tiên theo MedBook Constitution:

| Tiêu chí | Trọng số | Phương án A (Đồng bộ trong Service) | Điểm × TS (A) | Phương án B (In-process Engine + DB + Sweeper) | Điểm × TS (B) | Phương án C (Broker + Worker riêng) | Điểm × TS (C) |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Độ tin cậy (Reliability)** *(không mất timeout, an toàn đồng thời, phục hồi sau restart)* | **25%** | 1 *(không xử lý được timeout tự động)* | 0.25 | 5 *(DB là nguồn sự thật, `FOR UPDATE SKIP LOCKED`, restart không mất offer)* | 1.25 | 5 *(retry/DLQ tốt nhưng cần Outbox nếu không sẽ lệch DB-broker)* | 1.25 |
| **Khả năng bảo trì & Tuân thủ Constitution** *(phân lớp, không thêm dependency)* | **25%** | 2 *(trộn logic điều phối vào service cũ, khó tách)* | 0.50 | 5 *(0 dependency mới, tách biệt Offer Engine, gọi sau commit)* | 1.25 | 1 *(vi phạm Constitution II, thêm broker & worker)* | 0.25 |
| **Độ phức tạp triển khai (Simplicity)** *(điểm cao = đơn giản)* | **20%** | 4 *(ít file nhưng vá víu lazy-check)* | 0.80 | 4 *(gọn trong 1 repo Node.js, 1 bảng offer + sweeper)* | 0.80 | 1 *(thêm container, queue, serialization, Outbox)* | 0.20 |
| **Hiệu năng (Performance)** *(độ trễ phát hành < 3s, tải DB)* | **15%** | 3 *(tăng thời gian giữ lock ở API hủy lịch)* | 0.45 | 4 *(API hủy lịch trả về ngay, dispatch chạy sau commit, sweeper nhẹ)* | 0.60 | 5 *(tách tải CPU/IO sang worker riêng)* | 0.75 |
| **Khả năng mở rộng (Scalability)** | **10%** | 2 *(khó mở rộng)* | 0.20 | 3 *(chạy nhiều instance cần `SKIP LOCKED`, đủ cho phòng khám vừa)* | 0.30 | 5 *(scale worker ngang độc lập)* | 0.50 |
| **Khả năng rollback (Rollback)** *(gỡ bỏ / tắt tính năng an toàn)* | **5%** | 2 *(sửa sâu vào transaction service cũ)* | 0.10 | 5 *(tắt sweeper + bỏ hook sau commit, bảng mới độc lập)* | 0.25 | 2 *(dính hạ tầng docker-compose & broker)* | 0.10 |
| **Tổng điểm có trọng số** | **100%** | | **2.30 / 5.00** | | **4.45 / 5.00** | | **3.05 / 5.00** |

---

## 4. Quyết định kiến trúc (Decision)

- **Decision**: **CHỌN Phương án B — Offer Engine in-process, PostgreSQL làm nguồn sự thật, Sweeper `setInterval` quét offer hết hạn.**
- **Rationale**:
  1. **Khắc phục điểm chết của Phương án A**: Đáp ứng đầy đủ cơ chế hết hạn sau `OFFER_TTL_MINUTES` (FR-008) và tự động luân chuyển / mở lại slot công khai (FR-009) mà không phụ thuộc vào request đến sau.
  2. **Tuân thủ tuyệt đối Constitution II & IV**: Chỉ sử dụng `express` và `pg`, SQL thuần tham số hóa, chạy bằng một lệnh `docker compose up` duy nhất.
  3. **An toàn giao dịch & phục hồi sau sự cố**: Vì mọi trạng thái (`appointment_offers.expires_at`, `status`) nằm trong PostgreSQL và **không giữ state trong bộ nhớ**, nếu container `app` khởi động lại giữa chừng, chu kỳ sweeper đầu tiên sau khi khởi động sẽ tự động quét và xử lý toàn bộ offer quá hạn mà không mất dữ liệu.
  4. **Tách biệt ranh giới**: `Offer Engine` được gọi **sau commit và ngoài transaction** của `appointmentService.cancelAppointment` / `slotService.updateSlot`, chỉ gọi xuống repository, không tạo vòng phụ thuộc giữa các service (Constitution III) và không làm chậm hay rollback thao tác hủy lịch nếu bước điều phối gặp lỗi tạm thời (sweeper hoặc lần kích hoạt sau vẫn có thể xử lý).
  5. **Độ trễ thấp & đúng hợp đồng**: `AppointmentOffer` là entity độc lập (`appointment_offers`), không làm biến dạng `appointments` hay `slots.status` enum; thông báo in-app qua `GET /api/my-offers` không cần WebSocket/SSE hay thư viện ngoài.

### Điều kiện khi nào nên chuyển sang Phương án C (Broker + Worker riêng)

Chỉ cân nhắc nâng cấp từ Phương án B lên Phương án C khi hệ thống thực tế xuất hiện ít nhất một trong các điều kiện sau (và được phê duyệt sửa đổi Constitution II):
1. **Tải điều phối vượt ngưỡng single-process**: Số lượng slot hủy/mở lại hoặc số offer hết hạn vượt quá năng lực xử lý của 1 tiến trình Node.js / 1 chu kỳ sweeper (ví dụ > 500 sự kiện điều phối/phút hoặc độ trễ quét sweeper > `OFFER_SWEEP_INTERVAL_MS`).
2. **Tích hợp kênh thông báo bất đồng bộ ngoài hệ thống**: Yêu cầu gửi SMS, Zalo, Email hoặc Push Notification qua nhà cung cấp bên thứ ba có độ trễ cao và cần cơ chế retry/exponential backoff + Dead Letter Queue (DLQ) tách khỏi luồng HTTP.
3. **Triển khai đa instance (Horizontal Scaling)**: Chạy nhiều bản sao API server đằng sau load balancer và muốn tách riêng pool kết nối DB cho background job khỏi pool phục vụ HTTP request, đồng thời cần phân phối job tập trung thay vì mỗi instance chạy sweeper riêng (dù `FOR UPDATE SKIP LOCKED` vẫn hỗ trợ chạy nhiều instance ở quy mô nhỏ).

---

## 5. Các quyết định thiết kế chi tiết khác (Phase 0 Resolutions)

| Chủ đề | Quyết định | Lý do & Tham chiếu |
| --- | --- | --- |
| **Thực thể đề xuất (`AppointmentOffer`)** | Bảng độc lập `appointment_offers` (tương ứng khái niệm `SlotOffer` trong spec), không thêm trạng thái mới vào `appointments.status` hay `slots.status`. | Giữ nguyên schema và hợp đồng `appointments` (`booked`, `confirmed`, `cancelled`) và `slots` (`available`, `booked`) cho 16 API cũ. |
| **Cơ chế khóa slot khi có đề xuất `pending`** | Khi `appointment_offers` có bản ghi `status = 'pending'` (còn hạn) cho `slot_id`: (1) `UNIQUE INDEX` một offer `pending` trên mỗi `slot_id`; (2) `listAvailable` & `listAvailableByDoctor` loại trừ slot đang có offer `pending`; (3) `bookAppointment` kiểm tra trong transaction sau `slots FOR UPDATE` và trả `409` nếu slot đang có offer `pending`. | Đáp ứng FR-006 mà không làm gãy constraint `slots.status in ('available', 'booked')` và cho phép nhân viên vẫn chặn slot (`PUT /api/slots/:id` -> `booked`) để thu hồi offer. |
| **Chống đề xuất lặp lại cùng slot** | Truy vấn chọn ứng viên loại trừ mọi `waiting_list_entries` có `patient_id` đã từng có `appointment_offers` ở trạng thái `declined` hoặc `expired` trên cùng `slot_id` (hoặc `declined` theo FR-007/Edge Case). | Đáp ứng Edge Case "Từ chối lặp lại trên cùng slot" và tránh vòng lặp vô tận khi quay vòng hết hạn. |
| **Xung đột lịch của bệnh nhân** | Kiểm tra giao khoảng thời gian cùng ngày (`s2.date = s1.date AND s2.start_time < s1.end_time AND s2.end_time > s1.start_time`) với các `appointments` có `status IN ('booked', 'confirmed')` của `patient_id` (và các `appointment_offers` `pending` còn hạn khác của cùng `patient_id`). Thực hiện ở cả lúc chọn ứng viên lẫn lúc `acceptOffer` trong transaction. | Đáp ứng FR-010 (kiểm tra kép ở lúc phát hành và lúc chấp nhận). |
| **Cấu hình môi trường** | `OFFER_TTL_MINUTES` (mặc định `15`), `OFFER_MIN_LEAD_MINUTES` (mặc định `30`), `OFFER_SWEEP_INTERVAL_MS` (mặc định `15000`). | Cho phép kiểm thử nhanh trong test tích hợp (ví dụ đặt `OFFER_TTL_MINUTES` nhỏ hoặc cập nhật `expires_at` trong DB) mà không hardcode. |
| **Bảo vệ lỗi 500 & thông báo tiếng Việt** | Các endpoint mới chuẩn hóa validate đầu vào (kiểu số nguyên, ngày `YYYY-MM-DD`, enum) ở service/validator trước khi chạm DB, trả 400/403/404/409 tiếng Việt rõ ràng, không lộ tên bảng/SQL. | Tuân thủ Constitution (Ràng buộc kỹ thuật bổ sung — Thông báo lỗi an toàn). |
