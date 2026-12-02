# Requirement Clarification Log & Business Rules

> **Activity 1 — Bước 2:** Requirement Clarification  
> **Nguồn câu hỏi:** `bai-nop/day2/01-clarification-questions.md`  
> **Nguồn quyết định:** `specs/001-waiting-list/spec.md` (mục *Clarifications — Session 2026-11-25*) & `.specify/memory/constitution.md`

---

## 1. Requirement Clarification Log

| ID | Thông tin còn thiếu | Câu hỏi cần làm rõ | Stakeholder | Câu trả lời / Quyết định | Status |
| --- | --- | --- | --- | --- | --- |
| **Q1** | Thời hạn phản hồi `X` phút & ngưỡng sát giờ khám | `X` là bao nhiêu phút? Nếu slot còn quá sát giờ khám thì có kích hoạt hàng chờ không? | Product Owner / Quản lý vận hành | `X = 15` phút mặc định (cấu hình qua `OFFER_TTL_MINUTES`). Không tạo đề xuất nếu slot bắt đầu trong dưới `30` phút. | Answered |
| **Q2** | Định nghĩa và thẩm quyền gán mức độ ưu tiên y tế | Có mấy mức ưu tiên y tế? Ai có quyền gán/thay đổi mức ưu tiên? | Đại diện chuyên môn y tế | 3 mức: `urgent > high > normal`. Bệnh nhân tự đăng ký mặc định `normal`; chỉ nhân viên (`staff`) được gán hoặc điều chỉnh `urgent`/`high`/`normal`. | Answered |
| **Q3** | Thứ tự xếp hạng "bệnh nhân phù hợp nhất" | 3 tiêu chí (*ưu tiên y tế*, *thời gian chờ*, *phù hợp chuyên khoa/bác sĩ*) ưu tiên theo thứ tự nào, hòa điểm xử lý ra sao? | Product Owner & Chuyên môn y tế | Lọc đúng chuyên khoa (và đúng bác sĩ nếu bệnh nhân chỉ định). Sau đó xếp: (1) Mức ưu tiên y tế giảm dần (`urgent > high > normal`) → (2) Thời gian vào hàng chờ tăng dần → (3) `id` tăng dần. | Answered |
| **Q4** | Sự kiện kích hoạt quy trình danh sách chờ | Tạo mới slot hoặc dữ liệu seed có kích hoạt tự động không, hay chỉ hủy lịch / mở lại slot? | Product Owner / Quản lý vận hành | Chỉ kích hoạt khi slot chuyển về `available` do **hủy lịch** hoặc **nhân viên mở lại slot**. Tạo slot mới hoặc chạy seed không kích hoạt. | Answered |
| **Q5** | Xử lý khi bệnh nhân có lịch hẹn trùng giờ | Nếu ứng viên đầu bảng đã có lịch hẹn trùng khung giờ với slot trống thì xử lý thế nào? | Product Owner | Bỏ qua ứng viên đang có lịch trùng giờ (giữ nguyên yêu cầu chờ cho slot khác) và xét người kế tiếp; đồng thời kiểm tra lại khi bấm Chấp nhận. | Answered |
| **Q6** | Hành vi khi từ chối hoặc hết hạn phản hồi | Khi bệnh nhân từ chối hoặc hết hạn `X` phút thì xử lý hàng chờ và chuyển tiếp ra sao? | Product Owner / Quản lý vận hành | Chuyển sang người kế tiếp; hết hạn xử lý qua sweeper quét định kỳ. Bệnh nhân đã từ chối không được đề xuất lại đúng slot đó, nhưng yêu cầu chờ vẫn giữ cho slot khác. | Answered |
| **Q7** | Kênh thông báo & các bên nhận thông báo | Trong phạm vi MedBook (`express` + `pg`), thông báo gửi qua kênh nào và cho ai? | Tech Lead & Product Owner | Thông báo trong ứng dụng (in-app notification, bệnh nhân polling `GET /api/my-offers`), không SMS/email. Gửi cho bệnh nhân và nhân viên (`staff`). | Answered |
| **Q8** | Phạm vi khớp chuyên khoa vs bác sĩ & hình thức khám | Bệnh nhân có bắt buộc chọn bác sĩ cụ thể không, và có khớp hình thức khám (`in_person` / `online`) không? | Product Owner | Bệnh nhân chọn chuyên khoa (bắt buộc) và bác sĩ (tùy chọn; để trống = mọi bác sĩ cùng chuyên khoa). Ghi nhận hình thức khám mong muốn khi đăng ký. | Answered |
| **Q9** | Giữ chỗ tạm thời cho slot đang chờ phản hồi | Trong `X` phút chờ bệnh nhân phản hồi, người ngoài có đặt trực tiếp mất slot đó được không? | Tech Lead & Product Owner | Slot được tạm giữ riêng cho bệnh nhân đang nhận đề xuất trong `X` phút (ẩn/khóa đặt với người ngoài) cho đến khi hết hàng chờ mới mở `available` công khai. | Answered |
| **Q10** | Kết thúc vòng điều phối khi hết ứng viên | Nếu danh sách chờ trống hoặc tất cả ứng viên đều từ chối/hết hạn thì slot về trạng thái nào? | Product Owner / Quản lý vận hành | Kết thúc vòng điều phối, slot giữ trạng thái `available` công khai bình thường và gửi thông báo cho nhân viên. | Answered |

---

## 2. Business Rules đã chốt (`WL-BR-*`)

| Mã | Tên quy tắc | Nội dung quy tắc | Nguồn quyết định | Thành phần chịu trách nhiệm |
| --- | --- | --- | --- | --- |
| **WL-BR-01** | Đăng ký danh sách chờ | Bệnh nhân tự đăng ký hoặc nhân viên đăng ký hộ với chuyên khoa, bác sĩ (tùy chọn), hình thức khám (`in_person`/`online`), khoảng ngày (tùy chọn). | Product Owner (2026-11-25) | `waitingListService` |
| **WL-BR-02** | Kiểm soát mức ưu tiên y tế | 3 mức `urgent > high > normal`. Bệnh nhân tự đăng ký mặc định `normal`; chỉ `staff` được gán/đổi mức ưu tiên. | Human / Chuyên môn y tế (2026-11-25) | `waitingListService` |
| **WL-BR-03** | Điều kiện kích hoạt & lead time | Chỉ kích hoạt khi slot về `available` do hủy lịch hoặc `staff` mở lại slot, và giờ bắt đầu slot còn `>= 30` phút. Tạo mới/seed không kích hoạt. | Human / PO (2026-11-25) | `offerService` / `appointmentService` / `slotService` |
| **WL-BR-04** | Phù hợp & xếp hạng ứng viên | Khớp chuyên khoa (và bác sĩ nếu chỉ định); xếp hạng theo `(priority DESC, created_at ASC, id ASC)`. | Human / PO (2026-11-25) | `offerService` |
| **WL-BR-05** | Phát hành đề xuất & TTL | Tạo `SlotOffer` với thời hạn `X = 15` phút (`OFFER_TTL_MINUTES`), gửi thông báo in-app cho bệnh nhân. | Human / PO (2026-11-25) | `offerService` |
| **WL-BR-06** | Tạm giữ slot khi có đề xuất | Trong `X` phút chờ phản hồi, slot được giữ riêng (ẩn/khóa đặt công khai); chỉ về `available` công khai khi hết ứng viên phù hợp. | PO / Human (2026-11-25) | `offerService` & `slotRepository` |
| **WL-BR-07** | Bệnh nhân phản hồi đề xuất | Chấp nhận (còn hạn) → tạo lịch `booked`, đóng yêu cầu chờ `fulfilled`, thông báo 2 bên. Từ chối → đóng đề xuất `declined`, không mời lại slot này, chuyển người kế tiếp. | Human / PO (2026-11-25) | `offerService` |
| **WL-BR-08** | Hết hạn tự động qua sweeper | Quá `X` phút chưa phản hồi → sweeper chuyển đề xuất sang `expired`, thông báo bệnh nhân và mời ứng viên kế tiếp. | Human / PO (2026-11-25) | `offerSweeper` |
| **WL-BR-09** | Kết thúc khi hết ứng viên | Danh sách chờ trống hoặc tất cả từ chối/hết hạn → slot về `available` công khai, thông báo cho `staff`. | Human / PO (2026-11-25) | `offerService` |
| **WL-BR-10** | Xử lý xung đột lịch | Bỏ qua ứng viên đã có lịch hoạt động (`booked`/`confirmed`) trùng khung giờ; kiểm tra lại ngay lúc chấp nhận đề xuất. | Human / PO (2026-11-25) | `offerService` |
| **WL-BR-11** | An toàn tranh chấp đồng thời | Chấp nhận đề xuất / đổi trạng thái slot thực hiện trong transaction + `FOR UPDATE` + `UNIQUE INDEX`; tối đa 1 lịch hoạt động/slot. | Constitution V (2026-11-25) | `offerService` & DB schema |
| **WL-BR-12** | Kiểm tra quyền sở hữu ở service | Bệnh nhân chỉ xem/hủy yêu cầu và phản hồi đề xuất của chính mình; `staff` quản lý toàn bộ. Kiểm tra ở tầng service. | Constitution III & Tech Constraint (2026-11-25) | `waitingListService` & `offerService` |
| **WL-BR-13** | Thông báo trong ứng dụng | Lưu và cung cấp thông báo in-app (polling `GET /api/my-offers` & hộp thông báo); hỗ trợ đánh dấu đã đọc. Không SMS/email. | Human / PO (2026-11-25) | `notificationService` |
| **WL-BR-14** | Bảo toàn hệ thống hiện có | Giữ nguyên request/response/status của 16 endpoint cũ và 14/14 test tích hợp cũ đạt 100%. | Constitution I (2026-11-25) | Toàn bộ hệ thống |
