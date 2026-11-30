# Business Problem & Context — Dynamic Appointment Rescheduling & Waiting List Management

> **Activity 1 — Bước 1:** Build Business Context  
> **Hệ thống:** MedBook (Đặt lịch khám bệnh viện)  
> **Nguồn tham chiếu:** `WB-2 1.docx`, `context/yeu-cau-chuc-nang-moi.md`, `context/boi-canh-chung/01-pham-vi-va-boi-canh.md`, `.specify/memory/constitution.md`

---

## 1. Tóm tắt bối cảnh nghiệp vụ

Hiện tại MedBook đã vận hành các chức năng cốt lõi: tìm bác sĩ theo chuyên khoa/tên, xem khung giờ trống (`available`), đặt lịch (`booked`), xác nhận (`confirmed`), hủy lịch (`cancelled`), và quản lý khung giờ làm việc của bác sĩ (`POST /api/slots`, `PUT /api/slots/:id`).

Khi một lịch hẹn bị hủy hoặc nhân viên mở lại khung giờ, slot trở về `available` nhưng hệ thống **không có danh sách chờ** và **không có cơ chế thông báo/đề xuất tự động**. Nhân viên y tế phải rà soát danh sách chờ ngoài hệ thống, gọi điện hoặc nhắn tin thủ công cho từng bệnh nhân.

---

## 2. Business Problem Canvas

| Nội dung | Kết quả |
| --- | --- |
| **Business Problem** *(Vấn đề nghiệp vụ hiện tại là gì?)* | Khi có khung giờ khám trống đột ngột (do bệnh nhân/nhân viên hủy lịch hoặc mở lại slot), nhân viên phải rà soát danh sách chờ, so sánh ưu tiên, liên hệ từng bệnh nhân và cập nhật lịch thủ công, gây chậm trễ và dễ bỏ trống slot. |
| **Pain Points** *(Khó khăn chính của bệnh nhân, nhân viên y tế và bác sĩ?)* | **Bệnh nhân:** Khó tiếp cận slot trống sớm, phải chờ đợi lâu mà không biết thứ tự hay cơ hội.<br>**Nhân viên y tế:** Tốn nhiều thời gian gọi điện/nhắn tin, dễ sai sót khi điều phối thủ công, quá tải giờ cao điểm.<br>**Bác sĩ:** Tỷ lệ lấp đầy lịch khám không ổn định, dễ bị trống giờ khám đột xuất *(lưu ý: bác sĩ chỉ là dữ liệu, không đăng nhập hệ thống)*. |
| **Business Goal** *(Bệnh viện muốn đạt được điều gì?)* | Xây dựng tính năng **Dynamic Appointment Rescheduling & Waiting List Management** nhằm tự động ghép bệnh nhân phù hợp nhất vào slot trống, giảm thao tác điều phối thủ công, tăng tỷ lệ sử dụng khung giờ khám và cải thiện trải nghiệm bệnh nhân. |
| **Stakeholders** *(Những bên nào bị ảnh hưởng?)* | - **Bệnh nhân (`patient`):** Đăng ký chờ, nhận/phản hồi đề xuất, nhận thông báo.<br>- **Nhân viên y tế (`staff`):** Quản lý danh sách chờ, gán mức ưu tiên y tế, theo dõi điều phối và nhận thông báo.<br>- **Bác sĩ (`doctors` — dữ liệu):** Lịch khám được lấp đầy ổn định hơn.<br>- **Quản lý vận hành / Product Owner & Tech Lead:** Phê duyệt quy tắc ưu tiên, SLA phản hồi và ràng buộc kỹ thuật. |
| **Expected Value** *(Giá trị mang lại?)* | Tự động phát hành đề xuất ngay khi slot trống (< 3 giây), đảm bảo công bằng theo mức ưu tiên y tế & thời gian chờ, loại bỏ trùng lịch và tranh chấp đồng thời, giảm tải cho nhân viên. |
| **In Scope** *(Phạm vi thay đổi)* | - Đăng ký và hủy yêu cầu trong danh sách chờ (bệnh nhân tự đăng ký & nhân viên đăng ký hộ).<br>- Nhân viên xem danh sách chờ và gán/cập nhật mức ưu tiên y tế.<br>- Tự động kích hoạt tìm ứng viên khi hủy lịch hoặc nhân viên mở lại slot (còn ≥ 30 phút trước giờ khám).<br>- Xếp hạng ứng viên (ưu tiên y tế → thời gian chờ → ID), loại trừ trùng lịch, giữ slot tạm thời và gửi đề xuất có thời hạn `X` phút.<br>- Chấp nhận / từ chối đề xuất, tự động hết hạn qua sweeper và chuyển sang người kế tiếp.<br>- Thông báo trong ứng dụng (in-app) cho bệnh nhân và nhân viên. |
| **Out of Scope** *(Chưa xử lý trong phiên bản này)* | - Gửi SMS, Email hoặc Push Notification ngoài hệ thống (chỉ dùng thông báo in-app).<br>- Tạo tài khoản đăng nhập cho Bác sĩ hoặc vai trò Admin (giữ nguyên 2 vai trò `patient`, `staff`).<br>- Đổi lịch trực tiếp từ lịch cũ sang lịch mới (bệnh nhân đang có lịch trùng giờ sẽ bị bỏ qua).<br>- Thêm thư viện runtime ngoài `express` và `pg` (không dùng message broker/Redis ngoài). |
| **Constraints** *(Các ràng buộc cần tuân thủ)* | - **Constitution I–VIII:** Không phá hợp đồng 16 endpoint cũ; giữ 14/14 test tích hợp cũ xanh; không thêm dependency runtime ngoài `express` và `pg`; kiến trúc `route → service → repository`; SQL thuần tham số hóa; đổi trạng thái slot trong transaction + khóa dòng + `UNIQUE INDEX`; kiểm tra quyền sở hữu ở tầng service; lỗi tiếng Việt ngắn gọn, không lộ SQL. |
| **Success Criteria** *(Tiêu chí thành công)* | - **SC-001:** 100% slot trống hợp lệ có ứng viên phù hợp được phát hành đề xuất trong < 3 giây.<br>- **SC-002:** 100% đề xuất quá hạn `X` phút được sweeper đóng và chuyển người kế tiếp (hoặc mở lại công khai nếu hết hàng chờ).<br>- **SC-003:** 0% trường hợp tạo trùng lịch hoạt động trên cùng một slot khi có tranh chấp đồng thời.<br>- **SC-004:** 100% sự kiện chính có thông báo in-app tiếng Việt rõ ràng.<br>- **SC-005:** 14/14 ca kiểm thử tích hợp hiện có tiếp tục đạt 100%. |

---

## 3. Human Checkpoint (Bước 1)

- [x] Business Context phản ánh đúng hiện trạng MedBook (`patient`, `staff`, không có Admin/Doctor login).
- [x] Ràng buộc kiến trúc từ `.specify/memory/constitution.md` đã được đưa vào `Constraints`.
- [x] Các điểm mơ hồ nghiệp vụ ban đầu được tách sang `01-clarification-questions.md` và `BusinessRules.md` để xác nhận.
