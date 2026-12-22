# Feature Specification: Đăng nhập an toàn, đăng ký và quên mật khẩu

**Feature**: `003-secure-auth` · **Created**: 2026-12-22 · **Phê duyệt đổi luật**: yêu cầu của chủ dự án ngày 2026-12-22 (xem ADR-008, Constitution 2.0.0)

## 1. User Stories

| ID | Actor | User story | MoSCoW |
| --- | --- | --- | --- |
| US-31 | Người dùng | Đăng nhập 2 bước: mật khẩu rồi mã 6 số | Must |
| US-32 | Bệnh nhân mới | Tự đăng ký bằng email + mật khẩu, xác nhận bằng mã | Must |
| US-33 | Người dùng | Quên mật khẩu: nhận mã và đặt mật khẩu mới | Must |
| US-34 | Người dùng | Đăng xuất, xem và thu hồi phiên, đổi mật khẩu | Should |
| US-35 | Nhân viên / người dùng | Xem nhật ký bảo mật | Should |

## 2. Business Rules

| Mã | Nội dung | Nguồn |
| --- | --- | --- |
| SA-BR-01 | `AUTH_MODE=secure`: chỉ chấp nhận `Authorization: Bearer <token>`; header `X-Demo-User-Id` và đăng nhập demo bị vô hiệu. | Yêu cầu chủ dự án |
| SA-BR-02 | Mật khẩu lưu dạng scrypt + salt riêng, không bao giờ lưu hay trả về bản rõ. | Đề xuất của AI (SHA-256 trần không đủ cho mật khẩu) |
| SA-BR-03 | Mật khẩu 10–128 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt, không chứa tên email. | `[CẦN XÁC NHẬN]` |
| SA-BR-04 | Mã xác nhận 6 chữ số sinh bằng bộ ngẫu nhiên mật mã; chỉ lưu HMAC-SHA256 của mã. | Yêu cầu chủ dự án |
| SA-BR-05 | Mã sống 5 phút, dùng một lần, sai quá 5 lần thì hủy; yêu cầu mã mới làm mã cũ mất hiệu lực. | `[CẦN XÁC NHẬN]` |
| SA-BR-06 | Đang có mã chưa dùng thì 60 giây mới được xin mã mới (cùng email, cùng mục đích). | `[CẦN XÁC NHẬN]` |
| SA-BR-07 | Sai mật khẩu 5 lần liên tiếp: khóa tài khoản 15 phút và báo cho chủ tài khoản. | `[CẦN XÁC NHẬN]` |
| SA-BR-08 | Không để lộ email có tồn tại hay không (đăng nhập, đăng ký, quên mật khẩu trả lời giống nhau). | Đề xuất của AI |
| SA-BR-09 | Đăng ký công khai chỉ tạo tài khoản `patient`; không nhận `role` từ client. | Kế thừa phân quyền |
| SA-BR-10 | Phiên là token ngẫu nhiên 256 bit, DB chỉ lưu SHA-256; hết hạn sau 8 giờ; thu hồi được. | Đề xuất của AI |
| SA-BR-11 | Đặt lại mật khẩu thu hồi mọi phiên và mở khóa; đổi mật khẩu thu hồi các phiên khác. | Đề xuất của AI |
| SA-BR-12 | Giới hạn số request xác thực theo IP mỗi phút. | Đề xuất của AI |
| SA-BR-13 | Ghi nhật ký sự kiện bảo mật, không ghi mật khẩu, mã hay token. Người dùng xem của mình, nhân viên xem tất cả. | Đề xuất của AI |
| SA-BR-14 | Mọi phản hồi có header bảo mật (CSP, chống nhúng khung, nosniff, no-referrer). | Đề xuất của AI |
| SA-BR-15 | Gửi mã qua hộp thư giả lập (chưa có SMTP vì cấm thêm thư viện). Chỉ đọc được khi `DEV_MAILBOX=true`. | Ràng buộc Constitution II |
| SA-BR-16 | Sai mã tổng cộng 10 lần trong 1 giờ (cùng email, cùng mục đích) thì mọi mã của mục đích đó bị từ chối, kể cả mã mới. | Thêm sau khi HARD-A05 phát hiện lỗ hổng |
| SA-BR-17 | Lỗi đọc request (JSON hỏng, quá lớn) trả thông báo chung, không lộ chi tiết kỹ thuật. | Thêm sau HARD-A09 |

## 3. Acceptance Criteria

| ID | US | Given | When | Then |
| --- | --- | --- | --- | --- |
| AC-31.1 | 31 | Đúng email + mật khẩu | Đăng nhập | Nhận `challengeId`, chưa có token; mã được gửi |
| AC-31.2 | 31 | Có challenge | Nhập đúng mã | Nhận token; gọi `/api/me` được |
| AC-31.3 | 31 | Sai mật khẩu hoặc email lạ | Đăng nhập | `401` cùng một thông báo |
| AC-31.4 | 31 | Đã sai 5 lần | Nhập đúng mật khẩu | `401` trong 15 phút |
| AC-31.5 | 31 | Mã sai / hết hạn / đã dùng | Xác nhận | `400`, không có token |
| AC-31.6 | 31 | Sai mã 5 lần | Nhập đúng mã | `400` |
| AC-31.7 | 31 | Chế độ secure | Gửi `X-Demo-User-Id` hoặc gọi đăng nhập demo | `401` / `403`; danh sách tài khoản demo rỗng |
| AC-32.1 | 32 | Email mới, mật khẩu đạt | Đăng ký rồi nhập mã | Tạo tài khoản bệnh nhân, đăng nhập luôn |
| AC-32.2 | 32 | Mật khẩu yếu hoặc dữ liệu sai | Đăng ký | `400` |
| AC-32.3 | 32 | Email đã tồn tại | Đăng ký | Phản hồi giống email mới, không tạo gì |
| AC-32.4 | 32 | Client gửi `role: staff` | Đăng ký | Vẫn là `patient` |
| AC-33.1 | 33 | Email có thật | Quên mật khẩu, nhập mã + mật khẩu mới | Mật khẩu cũ hỏng, mới dùng được, phiên cũ bị thu hồi |
| AC-33.2 | 33 | Email lạ | Quên mật khẩu | `200` như email thật |
| AC-33.3 | 33 | Vừa xin mã | Xin lại ngay | `429` |
| AC-34.1 | 34 | Đang đăng nhập | Đăng xuất | Token hết dùng được |
| AC-34.2 | 34 | Nhiều phiên | Thu hồi một phiên / tất cả | Phiên đó `401`; không thu hồi được phiên người khác |
| AC-34.3 | 34 | Đang đăng nhập | Đổi mật khẩu | Cần mật khẩu cũ; phiên khác bị thu hồi |
| AC-35.1 | 35 | Có sự kiện | Xem nhật ký | Người dùng thấy của mình; nhân viên thấy tất cả; bệnh nhân gọi toàn bộ bị `403` |

## 4. Ngoài phạm vi
Gửi email thật; HTTPS (đặt sau reverse proxy); CAPTCHA; ứng dụng authenticator (TOTP); đăng nhập mạng xã hội.

## 5. API mới
`GET /api/auth/config` · `POST /api/auth/{register,register/verify,login,login/verify,forgot,reset,logout,logout-all,change-password}` · `GET /api/auth/{sessions,activity,security-events,dev-mailbox}` · `POST /api/auth/sessions/:id/revoke`
