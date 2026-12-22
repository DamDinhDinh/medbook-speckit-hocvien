# API mới (chỉ thêm, không đổi endpoint cũ)

Mọi endpoint cần `X-Demo-User-Id`. Thành công `{data}`, lỗi `{error}`.

| Method | Đường dẫn | Vai trò | Body | Kết quả | Lỗi |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/appointments/:id/reschedule-options` | chủ lịch, staff | | 200 danh sách giờ đổi được | 400 403 404 409 |
| POST | `/api/appointments/:id/reschedule` | chủ lịch, staff | `{slotId, type?, reason?}` | 200 lịch mới | 400 403 404 409 |
| POST | `/api/appointments/:id/earlier-request` | chủ lịch | `{sameDoctor?}` | 201 yêu cầu chờ | 400 403 404 409 |
| GET | `/api/my-reschedules` | patient | | 200 lịch sử của mình | 403 |
| GET | `/api/reschedules` | staff | | 200 toàn bộ lịch sử | 403 |

Hủy yêu cầu khám sớm: dùng lại `POST /api/waiting-list/:id/cancel`. Chấp nhận / từ chối: dùng lại `/api/offers/:id/accept|decline`.
