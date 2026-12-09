# Hướng dẫn chạy MedBook & Demo tính năng Danh sách chờ (`001-waiting-list`)

## 1. Khởi chạy hệ thống

Yêu cầu: Docker Desktop đang chạy.

```bash
cd medbook
docker compose up -d --build
```

- Ứng dụng (API + UI): `http://localhost:4300`
- PostgreSQL: cổng `55432` (tự động migrate & seed dữ liệu mẫu ở lần khởi động đầu tiên)
- Dừng container (giữ dữ liệu): `docker compose down`
- Xóa sạch volume & khởi chạy lại: `docker compose down -v && docker compose up -d --build`

## 2. Reset dữ liệu & chuẩn bị Demo nhanh

Sử dụng script [`reset_demo.py`](./reset_demo.py) (chạy từ thư mục gốc repo hoặc trong `medbook/`):

- **Reset DB + nạp 3 bệnh nhân vào danh sách chờ Tim mạch (`normal`, `high`, `urgent`) + kích hoạt sẵn đề xuất cho `nam@medbook.local`:**
  ```bash
  python3 medbook/reset_demo.py
  ```
- **Chỉ reset DB + nạp danh sách chờ (tự thao tác đặt/hủy trên UI để kích hoạt đề xuất):**
  ```bash
  python3 medbook/reset_demo.py --no-trigger
  ```

## 3. Tài khoản Demo

Mật khẩu chung cho mọi tài khoản: **`demo123`**

| Vai trò | Email | Ghi chú trong kịch bản |
| --- | --- | --- |
| Nhân viên | `mai.staff@medbook.local` | Xem danh sách chờ, xác nhận/hủy lịch, quản lý slot |
| Bệnh nhân | `an@medbook.local` | Đặt & hủy `slot 3` (`09:00–09:30` ngày mai) để kích hoạt điều phối |
| Bệnh nhân | `nam@medbook.local` | Đang chờ mức `urgent` (nhận đề xuất đầu tiên) |
| Bệnh nhân | `nhi@medbook.local` | Đang chờ mức `high` (nhận đề xuất khi `nam` từ chối) |
| Bệnh nhân | `huy@medbook.local` | Đang chờ mức `normal` |

## 4. Kịch bản Demo End-to-End trên UI

1. **Xem danh sách chờ (`mai.staff@medbook.local`):**
   - Đăng nhập tại `http://localhost:4300`, kiểm tra danh sách chờ khoa **Tim mạch** gồm 3 bệnh nhân với 3 mức ưu tiên: `normal` (Huy), `high` (Nhi), `urgent` (Nam).
2. **Kích hoạt điều phối tự động:**
   - Chạy `python3 medbook/reset_demo.py` (hoặc đăng nhập `an@medbook.local`, đặt slot `09:00–09:30` ngày mai của **BS. Phạm Mạnh Hùng** rồi bấm **Hủy** trong **Lịch của tôi**).
   - Hệ thống tự động chọn `nam@medbook.local` (`urgent`) và khóa giữ slot trong `15` phút (`OFFER_TTL_MINUTES`). Người khác tìm khung giờ này sẽ không thấy trống để đặt.
3. **Từ chối & luân chuyển (`nam@medbook.local`):**
   - Đăng nhập `nam@medbook.local` → mục **Đề xuất khung giờ** hiển thị slot `09:00–09:30` ngày mai kèm bộ đếm ngược.
   - Bấm **Từ chối** → đề xuất đóng lại và tự động chuyển ngay sang người phù hợp kế tiếp (`nhi@medbook.local`).
4. **Chấp nhận & hoàn tất (`nhi@medbook.local`):**
   - Đăng nhập `nhi@medbook.local` → mục **Đề xuất khung giờ** → bấm **Chấp nhận**.
   - Hệ thống tạo lịch hẹn mới trong **Lịch của tôi**, chuyển slot sang `booked`, đóng yêu cầu chờ và gửi thông báo cho bệnh nhân lẫn nhân viên.

## 5. Kiểm thử & Lint

```bash
cd medbook
npm test
npm run lint
```
