# Plan: 003-secure-auth

Ghi chú trung thực: spec và ADR-008 viết trước code; bản plan này tổng hợp lại sau khi code.

## Lớp
`secureAuth.routes` → `secureAuthService` → `authRepository`. Băm và sinh mã ở `utils/secrets.js`, ngưỡng ở `config/authPolicy.js`.
`middleware/demoAuth.js` là điểm duy nhất chọn chế độ, nên các route cũ không phải sửa.

## Dữ liệu
`users` thêm `password_hash`, `failed_logins`, `locked_until`. Bảng mới: `auth_challenges`, `auth_sessions`, `auth_events`, `mail_outbox`.

## Đồng thời
Đếm sai mật khẩu: khóa dòng `users`. Kiểm mã: khóa dòng challenge rồi khóa (mục đích, email). Lần sai được commit trước khi trả lỗi.

## Hợp đồng
Thân lỗi `{ error }`, thành công `{ data }`. `register`, `login`, `forgot` trả `{ challengeId, expiresInSeconds }`; hai bước `verify` trả `{ token }`.

## Rủi ro còn lại
Đăng ký, quên mật khẩu trả 429 khi xin lại sớm cho mọi email (không tố cáo email). Người lạ biết email có thể cố tình làm khóa tài khoản 15 phút.
Nâng cấp trên volume database cũ chưa được kiểm thử.
