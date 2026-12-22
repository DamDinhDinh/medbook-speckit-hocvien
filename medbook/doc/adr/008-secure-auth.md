# ADR-008: Xác thực thật (2 bước) bên cạnh chế độ demo

- **Trạng thái:** Chấp nhận · **Ngày:** 2026-12-22 · **Người yêu cầu:** chủ dự án
- **Thay thế một phần:** ADR-002

## Bối cảnh
Cần đăng nhập mật khẩu + mã 6 số, đăng ký, quên mật khẩu. Constitution 1.0.0 cấm thay xác thực demo, và Constitution I cấm phá 16 endpoint cũ cùng test của chúng.

## Quyết định
`AUTH_MODE=demo|secure`. Mặc định trong code là `demo` (giữ hợp đồng và test cũ); `docker-compose.yml` đặt `secure`.
Chỉ dùng `node:crypto`: scrypt cho mật khẩu, HMAC-SHA256 cho mã, SHA-256 cho token.

## Đã loại
- Thay hẳn xác thực demo: làm đỏ test cũ.
- `bcrypt`, `jsonwebtoken`, `nodemailer`: vi phạm Constitution II. JWT còn khó thu hồi.

## Hệ quả
- Chạy `npm start` không đặt `AUTH_MODE` thì vẫn là chế độ demo không an toàn (app in cảnh báo).
- Chưa gửi email thật; `DEV_MAILBOX=true` lộ mã cho bất kỳ ai gọi được app, chỉ dùng để demo.
- Giới hạn theo IP nằm trong bộ nhớ, mất khi khởi động lại.
