# API Contracts: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature**: `001-waiting-list` | **Date**: 2026-11-26 (Updated: 2026-12-03 — thống nhất `createdAt` ISO-8601) | **Base URL**: `/api`

> **Nguyên tắc bất biến (Constitution I)**: Toàn bộ **16 endpoint hiện có** (`HT-API-01` → `HT-API-16`) giữ nguyên tuyệt đối đường dẫn, request, response và mã lỗi. Tài liệu này chỉ định nghĩa các **endpoint mới** bổ sung cho tính năng danh sách chờ, đề xuất khung giờ và thông báo trong ứng dụng.

---

## 1. Quy ước chung

- **Xác thực**: Header `X-Demo-User-Id: <userId>` qua middleware `demoAuth`.
- **Phân quyền**: `requireRole('patient')` hoặc `requireRole('staff')` ở route; kiểm tra quyền sở hữu bản ghi ở tầng **service** (trả `403 { "error": "Không đủ quyền" }`).
- **Định dạng phản hồi**:
  - Thành công: `200 OK` hoặc `201 Created` với `{ "data": ... }`.
  - Lỗi: `4xx` với `{ "error": "<thông báo tiếng Việt rõ ràng>" }`, không lộ SQL/tên bảng/stack trace.

---

## 2. Nhóm Endpoint Danh sách chờ (Waiting List)

### 2.1. `POST /api/waiting-list` — Đăng ký vào danh sách chờ

- **Quyền**: `patient` hoặc `staff` (đăng ký hộ bệnh nhân).
- **Quy tắc**: `WL-BR-01`, `WL-BR-02`, `FR-001`, `FR-002`.
- **Request Body**:
  ```json
  {
    "specializationId": 1,
    "doctorId": 1,
    "preferredType": "in_person",
    "desiredDateFrom": "2026-11-27",
    "desiredDateTo": "2026-11-30",
    "patientId": 2,
    "priority": "high",
    "priorityReason": "Triệu chứng đau ngực cần khám sớm"
  }
  ```
  - Nếu caller là `patient`: `patientId` luôn lấy từ `req.user.patientId`; `priority` luôn ép về `'normal'` (nếu bệnh nhân gửi `priority` khác `'normal'` → `403` hoặc bỏ qua? Quy ước chặt: nếu caller là `patient` mà cố gửi `priority` khác `normal` → `403 { "error": "Chỉ nhân viên mới được gán mức ưu tiên y tế" }`).
  - Nếu caller là `staff`: `patientId` bắt buộc trong body; `priority` mặc định `'normal'`, hợp lệ trong `['urgent', 'high', 'normal']`.
  - `specializationId` bắt buộc (nếu chọn `doctorId`, phải khớp chuyên khoa của bác sĩ đó).
- **Response `201 Created`**:
  ```json
  {
    "data": {
      "id": 10,
      "patientId": 1,
      "patientName": "Nguyễn Minh An",
      "specializationId": 1,
      "specialization": "Tim mạch",
      "doctorId": 1,
      "doctorName": "BS. Phạm Mạnh Hùng",
      "preferredType": "in_person",
      "desiredDateFrom": "2026-11-27",
      "desiredDateTo": "2026-11-30",
      "priority": "normal",
      "priorityReason": null,
      "status": "waiting",
      "createdAt": "2026-11-26T23:20:00.000Z"
    }
  }
  ```
- **Mã lỗi**:
  - `400`: Thiếu trường bắt buộc, định dạng ngày sai (`YYYY-MM-DD`), `desiredDateFrom > desiredDateTo`, `preferredType`/`priority` không hợp lệ, `doctorId` không thuộc `specializationId`.
  - `403`: Bệnh nhân tự gán mức ưu tiên y tế.
  - `404`: Không tìm thấy chuyên khoa / bác sĩ / bệnh nhân.
  - `409`: Bệnh nhân đã có yêu cầu chờ đang hoạt động cho cùng chuyên khoa/bác sĩ (`one_active_waiting_entry_per_patient_target`).

---

### 2.2. `GET /api/my-waiting-list` — Xem danh sách chờ của bệnh nhân đang đăng nhập

- **Quyền**: `patient` (`requireRole('patient')`).
- **Response `200 OK`**: `{ "data": [ ...WaitingListEntry ] }` (sắp theo `created_at desc`).

---

### 2.3. `GET /api/waiting-list` — Nhân viên xem toàn bộ danh sách chờ

- **Quyền**: `staff` (`requireRole('staff')`).
- **Query Params (tùy chọn)**: `specializationId`, `doctorId`, `priority`, `status`.
- **Response `200 OK`**: `{ "data": [ ...WaitingListEntry ] }` (sắp theo thứ tự ưu tiên y tế giảm dần → `created_at asc` → `id asc`).

---

### 2.4. `PATCH /api/waiting-list/:id/priority` — Nhân viên cập nhật mức ưu tiên y tế

- **Quyền**: `staff` (`requireRole('staff')`).
- **Quy tắc**: `WL-BR-02`, `FR-002`.
- **Request Body**:
  ```json
  {
    "priority": "urgent",
    "priorityReason": "Bệnh nhân cao tuổi, có chỉ định tái khám gấp"
  }
  ```
- **Response `200 OK`**: `{ "data": { ...WaitingListEntry } }`.
- **Mã lỗi**:
  - `400`: Thiếu hoặc sai `priority` (ngoài `urgent`, `high`, `normal`).
  - `403`: Không phải `staff`.
  - `404`: Không tìm thấy yêu cầu chờ.
  - `409`: Yêu cầu chờ đã kết thúc (`fulfilled`/`cancelled`), không thể đổi ưu tiên.

---

### 2.5. `POST /api/waiting-list/:id/cancel` — Hủy yêu cầu danh sách chờ

- **Quyền**: `patient` (chỉ hủy của chính mình) hoặc `staff` (hủy bất kỳ). Kiểm tra quyền sở hữu ở tầng **service**.
- **Response `200 OK`**: `{ "data": { ...WaitingListEntry, "status": "cancelled" } }`.
- **Tác dụng phụ (sau commit)**: Nếu yêu cầu đang ở trạng thái `offered` với một `AppointmentOffer` `pending`, chuyển offer đó sang `revoked` và gọi Offer Engine điều phối cho ứng viên kế tiếp.
- **Mã lỗi**: `403` (bệnh nhân hủy của người khác), `404`, `409` (yêu cầu đã `fulfilled` hoặc `cancelled`).

---

## 3. Nhóm Endpoint Đề xuất khung giờ (Appointment Offers)

### 3.1. `GET /api/my-offers` — Bệnh nhân polling nhận đề xuất khung giờ

- **Quyền**: `patient` (`requireRole('patient')`).
- **Quy tắc**: `FR-005`, `FR-013`.
- **Query Params (tùy chọn)**: `status` (mặc định trả tất cả hoặc lọc `pending`).
- **Response `200 OK`**:
  ```json
  {
    "data": [
      {
        "id": 5,
        "slotId": 2,
        "waitingEntryId": 10,
        "patientId": 1,
        "status": "pending",
        "expiresAt": "2026-11-26T16:35:00.000Z",
        "respondedAt": null,
        "createdAt": "2026-11-26T16:20:00.000Z",
        "doctorId": 1,
        "doctorName": "BS. Phạm Mạnh Hùng",
        "specialization": "Tim mạch",
        "room": "A-201",
        "date": "2026-11-27",
        "startTime": "08:30",
        "endTime": "09:00",
        "preferredType": "in_person"
      }
    ]
  }
  ```

---

### 3.2. `GET /api/offers` — Nhân viên theo dõi các đề xuất điều phối

- **Quyền**: `staff` (`requireRole('staff')`).
- **Query Params (tùy chọn)**: `status`, `slotId`.
- **Response `200 OK`**: `{ "data": [ ...AppointmentOffer ] }`.

---

### 3.3. `POST /api/offers/:id/accept` — Bệnh nhân chấp nhận đề xuất

- **Quyền**: `patient` (`requireRole('patient')`); kiểm tra quyền sở hữu `offer.patient_id === req.user.patientId` trong **service** (`403`).
- **Quy tắc**: `FR-007`, `FR-010`, `FR-011`.
- **Xử lý giao dịch**:
  1. `BEGIN` → khóa dòng `appointment_offers` (`FOR UPDATE`) → khóa dòng `slots` (`FOR UPDATE`).
  2. Kiểm tra: tồn tại (`404`), đúng chủ sở hữu (`403`), `offer.status === 'pending'` và `expires_at > now()` (`409` `"Đề xuất đã hết hạn hoặc không còn hiệu lực"`), `slot.status === 'available'` (`409` `"Khung giờ không còn khả dụng"`).
  3. Kiểm tra xung đột lịch của bệnh nhân (`409` `"Bạn đã có lịch hẹn khác trùng khung giờ này"`).
  4. Tạo bản ghi `appointments` (`status = 'booked'`, `type = waiting_entry.preferred_type`), cập nhật `slots.status = 'booked'`, cập nhật `appointment_offers.status = 'accepted'`, `appointment_id`, `responded_at = now()`, cập nhật `waiting_list_entries.status = 'fulfilled'`.
  5. Tạo thông báo xác nhận cho bệnh nhân và nhân viên.
  6. `COMMIT`.
- **Response `200 OK`**:
  ```json
  {
    "data": {
      "offer": { "id": 5, "status": "accepted", "appointmentId": 12 },
      "appointment": { "id": 12, "slotId": 2, "status": "booked", "type": "in_person" }
    }
  }
  ```
- **Mã lỗi**: `403`, `404`, `409` (hết hạn, đã phản hồi, slot đã có người đặt, trùng lịch).

---

### 3.4. `POST /api/offers/:id/decline` — Bệnh nhân từ chối đề xuất

- **Quyền**: `patient` (`requireRole('patient')`); kiểm tra quyền sở hữu trong **service**.
- **Quy tắc**: `FR-007`, `FR-009`.
- **Xử lý**:
  1. Trong transaction: cập nhật `appointment_offers` có điều kiện (`where id = $1 and status = 'pending' and expires_at > now()`) → `declined`, trả `waiting_list_entries.status = 'waiting'`.
  2. **Sau commit và ngoài transaction**: gọi `offerEngine.onSlotBecameAvailable(slotId)` để phát hành đề xuất ngay cho ứng viên phù hợp kế tiếp (hoặc trả slot về công khai + thông báo nhân viên nếu hết hàng chờ).
- **Response `200 OK`**: `{ "data": { "id": 5, "status": "declined" } }`.
- **Mã lỗi**: `403`, `404`, `409` (đề xuất không còn ở trạng thái chờ phản hồi).

---

## 4. Nhóm Endpoint Thông báo trong ứng dụng (Notifications)

### 4.1. `GET /api/notifications` — Lấy hộp thông báo của tài khoản hiện tại

- **Quyền**: Mọi người dùng đã đăng nhập (`patient` hoặc `staff`).
- **Query Params (tùy chọn)**: `unreadOnly=true|false`.
- **Response `200 OK`**:
  ```json
  {
    "data": [
      {
        "id": 1,
        "eventType": "offer_created",
        "title": "Có khung giờ khám trống phù hợp",
        "message": "BS. Phạm Mạnh Hùng (Tim mạch) trống khung giờ 08:30–09:00 ngày 2026-11-27. Vui lòng phản hồi trước 16:35.",
        "relatedEntityType": "offer",
        "relatedEntityId": 5,
        "isRead": false,
        "readAt": null,
        "createdAt": "2026-11-26T16:20:00.000Z"
      }
    ]
  }
  ```

### 4.2. `POST /api/notifications/:id/read` — Đánh dấu một thông báo đã đọc

- **Quyền**: Mọi người dùng đã đăng nhập; kiểm tra `notification.user_id === req.user.id` ở **service** (`403` nếu không phải chủ sở hữu).
- **Response `200 OK`**: `{ "data": { "id": 1, "isRead": true, "readAt": "..." } }`.
- **Mã lỗi**: `403`, `404`.
