# Quickstart Validation Guide: Waiting List & Offer Engine

**Feature**: `001-waiting-list` | **Date**: 2026-11-26

Hướng dẫn kiểm chứng nhanh tính năng **Quản lý linh hoạt danh sách chờ** sau khi triển khai theo [plan.md](./plan.md), [data-model.md](./data-model.md) và [contracts/waiting-list-api.md](./contracts/waiting-list-api.md).

---

## 1. Điều kiện tiên quyết

- Docker & Docker Compose (hoặc Node.js 20 + PostgreSQL 16 cục bộ).
- Không có dependency runtime mới trong `package.json` (chỉ `express` và `pg`).
- Biến môi trường mặc định:
  - `PORT=4300`
  - `DATABASE_URL=postgres://medbook:medbook@localhost:55432/medbook`
  - `OFFER_TTL_MINUTES=15` (khi test có thể rút ngắn ví dụ `OFFER_TTL_MINUTES=1` hoặc cập nhật `expires_at` trong DB test)
  - `OFFER_MIN_LEAD_MINUTES=30`
  - `OFFER_SWEEP_INTERVAL_MS=15000` (test có thể đặt `1000` để sweeper quét mỗi giây)

---

## 2. Lệnh khởi chạy và kiểm thử cơ bản

```bash
cd medbook

# 1. Khởi động DB + App bằng một lệnh (Docker Compose)
docker compose up --build

# Hoặc chạy cục bộ với PostgreSQL 16 đang chạy:
npm run db:migrate
npm run db:seed
npm run lint
npm test
```

**Kết quả kỳ vọng trước khi chấp nhận hoàn thành**:
- `npm run lint` thoát mã `0` (không lỗi ESLint).
- Toàn bộ **14 ca kiểm thử tích hợp hiện có** trong `tests/api.test.js` đạt 100%.
- Các ca kiểm thử tích hợp mới cho Waiting List / Offer Engine / Concurrency / Ownership đạt 100%.

---

## 3. Kịch bản kiểm chứng End-to-End (E2E)

### Kịch bản 1: Hủy lịch → Tự động gửi đề xuất theo thứ tự ưu tiên → Bệnh nhân chấp nhận (SC-001, FR-004, FR-005, FR-007)
1. Đăng nhập bệnh nhân 3 (`X-Demo-User-Id: 4`), gọi `POST /api/waiting-list` đăng ký chuyên khoa `1` (Tim mạch) → `priority = 'normal'`.
2. Đăng nhập nhân viên 2 (`X-Demo-User-Id: 2`), gọi `POST /api/waiting-list` tạo hộ cho bệnh nhân 4 với `specializationId = 1`, `priority = 'urgent'`.
3. Đăng nhập bệnh nhân 1 (`X-Demo-User-Id: 1`), hủy lịch hẹn đang có trên slot `2` (thuộc BS. Phạm Mạnh Hùng, Tim mạch, đảm bảo slot còn `>= 30` phút) qua `POST /api/appointments/1/cancel`.
4. **Kiểm chứng**:
   - `POST /api/appointments/1/cancel` trả `200` với hợp đồng cũ không đổi.
   - Trong `< 3 giây`, bệnh nhân 4 (`urgent`) polling `GET /api/my-offers` thấy 1 đề xuất `pending` cho slot `2`.
   - `GET /api/slots/available` **không** hiển thị slot `2` cho người ngoài; bệnh nhân khác gọi `POST /api/appointments` đặt slot `2` bị từ chối `409`.
   - Bệnh nhân 4 gọi `POST /api/offers/:id/accept` → `200`, tạo lịch hẹn `booked`, slot `2` thành `booked`, `GET /api/notifications` của bệnh nhân 4 và nhân viên có thông báo xác nhận.

### Kịch bản 2: Từ chối đề xuất & Hết hạn qua Sweeper → Luân chuyển & Mở lại công khai (SC-002, FR-008, FR-009)
1. Có 2 bệnh nhân A (`urgent`) và B (`normal`) trong danh sách chờ khớp slot `S`.
2. Hủy lịch trên slot `S` → A nhận offer `pending`.
3. A gọi `POST /api/offers/:id/decline` → offer của A thành `declined`; **ngay sau đó** B nhận offer `pending` cho slot `S` qua `GET /api/my-offers`.
4. Chờ hết hạn `OFFER_TTL_MINUTES` (hoặc chạy với TTL ngắn trong test) không cho B phản hồi → Sweeper tự động chuyển offer của B sang `expired`, gửi thông báo hết hạn cho B, và vì không còn ứng viên nào khác (A đã từ chối nên không đề xuất lại), slot `S` xuất hiện trở lại trong `GET /api/slots/available` và nhân viên nhận thông báo danh sách chờ không có người nhận.

### Kịch bản 3: Tranh chấp đồng thời & Xung đột lịch (SC-003, FR-010, FR-011)
1. Khi bệnh nhân đang có offer `pending` trên slot `S`:
   - Gửi đồng thời 2 request `POST /api/offers/:id/accept` bằng `Promise.all` → đúng **1** request thành công `200`, request còn lại nhận `409` tiếng Việt rõ ràng; bảng `appointments` chỉ có **1** lịch hẹn hoạt động trên slot `S`.
2. Nếu bệnh nhân đã có lịch hẹn `booked`/`confirmed` trùng khung giờ với slot `S`, hệ thống bỏ qua bệnh nhân đó khi chọn ứng viên; nếu bệnh nhân đặt trùng lịch *sau khi* đã nhận offer rồi mới bấm `accept`, `POST /api/offers/:id/accept` trả `409`.

### Kịch bản 4: Nhân viên chặn slot khi đang có offer & Kiểm tra phân quyền (FR-012)
1. Khi slot `S` đang có offer `pending`, nhân viên gọi `PUT /api/slots/:id` với `{ "status": "booked" }` → offer `pending` tự động chuyển `revoked`, bệnh nhân nhận thông báo slot không còn khả dụng.
2. Bệnh nhân A gọi `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`, hoặc `POST /api/waiting-list/:id/cancel` / `POST /api/offers/:id/accept` của bệnh nhân B → đều nhận `403 { "error": "Không đủ quyền" }`.
