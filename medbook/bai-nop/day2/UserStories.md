# User Story Backlog — Dynamic Appointment Rescheduling & Waiting List Management

> **Activity 1 — Bước 3:** Xây dựng User Stories  
> **Nguồn:** `specs/001-waiting-list/spec.md`, `BusinessProblem.md`, `BusinessRules.md`, `context/boi-canh-chung/01-pham-vi-va-boi-canh.md`

---

## 1. User Story Backlog

| ID | Actor | User Story | Business Value | Assumption / Open Question |
| --- | --- | --- | --- | --- |
| **US-01** | **Patient** | **Là** Bệnh nhân, **tôi muốn** đăng ký vào danh sách chờ (theo chuyên khoa hoặc bác sĩ, hình thức khám) và tự hủy yêu cầu khi không còn nhu cầu, **để** có cơ hội được khám sớm ngay khi có khung giờ trống mà không phải tự canh đặt lại nhiều lần. | Tăng khả năng tiếp cận lịch khám cho bệnh nhân; tạo nguồn ứng viên sẵn có cho điều phối tự động (MVP — Must Have). | Assumption: Bệnh nhân tự đăng ký luôn có mức ưu tiên mặc định `normal` (`WL-BR-02`). |
| **US-02** | **Patient** | **Là** Bệnh nhân đang nhận đề xuất khung giờ trống, **tôi muốn** xem chi tiết đề xuất (bác sĩ, chuyên khoa, ngày giờ, hạn phản hồi) và chọn **Chấp nhận** hoặc **Từ chối**, **để** nhanh chóng giữ lịch khám phù hợp hoặc nhường cơ hội cho người khác. | Lấp đầy slot trống nhanh chóng, giảm tỷ lệ bỏ trống lịch khám và tránh nhân viên gọi điện thủ công (MVP — Must Have). | Assumption: Sau khi từ chối một slot, yêu cầu chờ vẫn giữ vị trí cho các slot khác nhưng không mời lại đúng slot đã từ chối. |
| **US-03** | **Medical Staff** | **Là** Nhân viên y tế, **tôi muốn** hệ thống tự động chọn ứng viên phù hợp nhất khi có slot trống (hủy lịch / mở lại slot), tự chuyển tiếp khi từ chối/hết hạn và ngăn chặn trùng lịch hoặc tranh chấp đồng thời, **để** giảm tải công việc điều phối thủ công mà vẫn đảm bảo công bằng và toàn vẹn dữ liệu. | Tự động hóa toàn bộ quy trình tìm — mời — luân chuyển — khóa slot, đảm bảo 0% trùng lịch hoạt động (MVP — Must Have). | Assumption: Thời hạn phản hồi mặc định `X = 15` phút (`OFFER_TTL_MINUTES`), lead time tối thiểu `30` phút (`WL-BR-03`). |
| **US-04** | **Medical Staff** | **Là** Nhân viên y tế, **tôi muốn** xem danh sách chờ theo bộ lọc, tạo yêu cầu chờ hộ bệnh nhân và gán/điều chỉnh mức ưu tiên y tế (`normal` / `high` / `urgent`), **để** hỗ trợ bệnh nhân đặt qua điện thoại/quầy và đảm bảo ca bệnh cần gấp được ưu tiên đúng chuyên môn. | Kiểm soát thẩm quyền gán ưu tiên y tế, hỗ trợ vận hành thực tế tại quầy tiếp nhận (MVP — Must Have). | Open Question (nhẹ): Có cần bắt buộc nhập lý do khi nâng mức ưu tiên hay tùy chọn? |
| **US-05** | **Patient & Medical Staff** | **Là** Bệnh nhân và Nhân viên y tế, **tôi muốn** nhận thông báo trong ứng dụng về các mốc sự kiện (có đề xuất mới, chấp nhận thành công, hết hạn, slot lấp đầy hoặc hết hàng chờ) và đánh dấu đã đọc, **để** nắm bắt trạng thái kịp thời ngay trên MedBook. | Khép kín vòng thông tin giữa bệnh nhân và nhân viên mà không cần tích hợp SMS/Email ngoài (MVP — Should Have / Must Have phần cốt lõi). | Assumption: Thông báo chỉ thực hiện in-app qua bảng `notifications` và polling (`WL-BR-13`). |
| **US-06** | **Doctor** | **Là** Bác sĩ, **tôi muốn** lịch khám trống do bệnh nhân hủy được lấp đầy tự động từ danh sách chờ, **để** giảm thời gian trống giữa các ca khám. | Tối ưu hiệu suất phòng khám và thời gian của bác sĩ. | **Lưu ý hiện trạng (`01-pham-vi-va-boi-canh.md`):** Trong MedBook, Bác sĩ chỉ là dữ liệu (không có tài khoản đăng nhập), nên giá trị này được hiện thực gián tiếp qua `US-03` và `US-04`, không xây màn hình/API riêng cho Bác sĩ. |
| **US-07** | **System Administrator** | **Là** Quản trị viên hệ thống, **tôi muốn** cấu hình thời hạn phản hồi `X` phút (`OFFER_TTL_MINUTES`) mà không phải sửa mã nguồn, **để** linh hoạt điều chỉnh SLA phản hồi theo tình hình vận hành bệnh viện. | Giảm chi phí vận hành và dễ tinh chỉnh tham số triển khai. | **Lưu ý hiện trạng:** MedBook chỉ có 2 vai trò `patient` và `staff` (không có vai trò `admin`). Tham số `OFFER_TTL_MINUTES` được cấu hình qua biến môi trường ở tầng triển khai, không tạo màn hình Admin UI. |

---

## 2. Human Checkpoint (Bước 3)

- [x] Mọi User Story đều rõ Actor, Hành động và Giá trị nghiệp vụ (không trộn chi tiết cài đặt).
- [x] Đã rà soát đủ 4 actor theo đề bài (`Patient`, `Medical Staff`, `Doctor`, `System Administrator`) và đối chiếu trung thực với hiện trạng MedBook (chỉ 2 vai trò đăng nhập).
- [x] Các User Story có thể kiểm thử độc lập và sẵn sàng cho Bước 4 (Acceptance Criteria).
