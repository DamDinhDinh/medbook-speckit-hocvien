# Prioritized Backlog (MoSCoW) & Tóm Tắt Deliverables

> **Activity 1 — Bước 6:** Prioritization  
> **Nguồn:** `UserStories.md`, `RequirementReview.md`, `.specify/memory/constitution.md`

---

## 1. Prioritized Backlog (MoSCoW)

| User Story | Mô tả ngắn | AI đề xuất | Human quyết định | Lý do |
| --- | --- | --- | --- | --- |
| **US-01** | Bệnh nhân tự đăng ký danh sách chờ & hủy yêu cầu chờ của mình | **Must Have** | **Must Have** | Đầu vào bắt buộc để có dữ liệu hàng chờ; không có US-01 thì luồng tự động không hoạt động được. |
| **US-02** | Bệnh nhân xem và phản hồi đề xuất (Chấp nhận / Từ chối) | **Must Have** | **Must Have** | Điểm chốt nghiệp vụ để biến đề xuất thành lịch hẹn thật (`booked`) hoặc chuyển tiếp cho người khác. |
| **US-03** | Tự động điều phối khi slot trống, sweeper hết hạn, chống trùng giờ & đồng thời | **Must Have** | **Must Have** | Giá trị cốt lõi của bài toán (*Dynamic Rescheduling*); bắt buộc có để giải quyết vấn đề thủ công và đảm bảo Constitution V. |
| **US-04** | Nhân viên xem danh sách chờ, tạo hộ và gán mức ưu tiên y tế | **Must Have** | **Must Have** | Bệnh nhân không thể tự gán mức `urgent`/`high` (`WL-BR-02`), nên cần giao diện/API cho `staff` ngay trong MVP để tiêu chí ưu tiên y tế có ý nghĩa. |
| **US-05** | Thông báo in-app cho bệnh nhân & nhân viên, đánh dấu đã đọc | **Should Have** | **Must Have** *(cơ bản)* / **Should Have** *(đánh dấu đã đọc)* | Đề xuất mới bắt buộc phải hiển thị được cho bệnh nhân (`GET /api/my-offers`) để thao tác ở `US-02`; phần hộp thông báo đầy đủ + đánh dấu đã đọc có thể làm gọn ở MVP. *(Human điều chỉnh phần hiển thị đề xuất lên Must Have để khép kín luồng MVP).* |
| **US-06** | Luồng/màn hình riêng cho Bác sĩ theo dõi slot lấp đầy | **Won't Have** *(Current Release)* | **Won't Have** *(Current Release)* | Hiện trạng MedBook không có tài khoản đăng nhập cho Bác sĩ (`01-pham-vi-va-boi-canh.md`). |
| **US-07** | Màn hình Admin cấu hình tham số hệ thống | **Won't Have** *(Current Release)* | **Won't Have** *(Current Release)* | MedBook không có vai trò Admin; tham số `OFFER_TTL_MINUTES` cấu hình qua biến môi trường là đủ cho MVP. |

---

## 2. Câu hỏi thảo luận (Theo WB-2)

1. **AI và Human có lựa chọn mức ưu tiên khác nhau không?**  
   Có ở `US-05` (Thông báo): AI xếp toàn bộ `US-05` là *Should Have*, nhưng Human tách phần hiển thị/nhận biết đề xuất mới cho bệnh nhân và thông báo kết quả cho nhân viên vào *Must Have* (mức tối thiểu), còn tính năng quản lý hộp thông báo nâng cao (lọc/đánh dấu đã đọc hàng loạt) giữ ở *Should Have*.
2. **Quyết định ưu tiên nào phụ thuộc vào giá trị nghiệp vụ mà AI khó tự xác định?**  
   Thẩm quyền gán mức ưu tiên y tế (`US-04`): về mặt kỹ thuật có thể để bệnh nhân tự chọn, nhưng về nghiệp vụ bệnh viện bắt buộc phải do `staff` kiểm soát để tránh lạm dụng mức `urgent`.

---

## 3. Tóm tắt Deliverables trình bày (5 phút — Activity 1)

1. **Business Problem:** Giảm thao tác gọi điện/nhắn tin thủ công của nhân viên khi slot trống đột ngột; tự động ghép đúng bệnh nhân theo ưu tiên y tế & thời gian chờ; giữ nguyên 16 endpoint và 14 test cũ.
2. **Requirement Clarification:** 3 câu hỏi trọng yếu đã chốt — `X = 15` phút + lead time `30` phút (`Q1`), 3 mức ưu tiên do `staff` gán (`Q2`), tạm giữ slot khỏi đặt công khai trong `X` phút (`Q9`).
3. **Requirement Package:** 4 User Stories MVP (`US-01` → `US-04` + phần lõi `US-05`), kèm AC Given–When–Then đủ Happy Path, Từ chối, Timeout, Xung đột lịch và Tranh chấp đồng thời.
4. **Requirement Review:** 3 phát hiện High (`R-01` đề bài WB-2 lệch hiện trạng code ở 6/20 mục; `R-02` luồng đặt thường chưa chặn trùng giờ; `R-03` rủi ro múi giờ UTC vs UTC+7 khi tính `15`/`30` phút).
5. **Prioritized Backlog:** MVP gồm `US-01`, `US-02`, `US-03`, `US-04` và phần nhận đề xuất/thông báo cốt lõi của `US-05`; loại bỏ `US-06` (Doctor login) và `US-07` (Admin UI) khỏi bản phát hành hiện tại.
