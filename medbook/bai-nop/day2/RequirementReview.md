# Requirement Review & Gap Analysis

> **Activity 1 — Bước 5:** Requirement Review và Gap Analysis  
> **Đối tượng rà soát:** `BusinessProblem.md`, `BusinessRules.md`, `UserStories.md`, `AcceptanceCriteria.md`, `specs/001-waiting-list/spec.md`  
> **Đối chiếu hệ thống thật:** `context/boi-canh-chung/01-pham-vi-va-boi-canh.md`, `02-quy-tac-nghiep-vu.md`, `08-khoang-trong.md`, `.specify/memory/constitution.md`

---

## 1. Requirement Review Report

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
| --- | --- | --- | --- | --- | :---: |
| **R-01** | Conflict / Lệch tài liệu (`HT-GAP-21`) | Đề bài `WB-2 1.docx` mô tả hiện trạng MedBook có *Đổi lịch*, *Thông báo lịch khám*, vai trò *Admin*, *Thông báo cho bác sĩ* và *Luật chống đặt trùng giờ* — nhưng kiểm tra code thật (`08-khoang-trong.md` §2) cho thấy **6/20 mục này không tồn tại**. | **High** | Xác định rõ trong `BusinessProblem.md` và `UserStories.md` rằng đây là chức năng/ràng buộc **mới hoặc ngoài phạm vi**, không giả định tái sử dụng từ hệ thống cũ. *(Đã cập nhật trong tài liệu Activity 1).* | ☐ (Đã rõ) |
| **R-02** | Missing (`HT-GAP-03`) | Hệ thống hiện tại **chưa chặn** bệnh nhân đặt 2 lịch trùng giờ qua luồng đặt lịch thường (`POST /api/appointments`). Vì vậy quy tắc chống trùng giờ (`WL-BR-10`) chỉ bảo vệ được luồng danh sách chờ nếu không bổ sung kiểm tra tương ứng hoặc giữ phạm vi riêng. | **High** | Trong phạm vi tính năng mới: bắt buộc lọc bỏ ứng viên có lịch trùng giờ ở bước chọn và bước chấp nhận đề xuất (`WL-BR-10`), giữ nguyên hợp đồng `POST /api/appointments` theo Constitution I (hoặc chốt thêm nếu muốn chặn cả đặt thường). | ☑ |
| **R-03** | Risk / Technical Gap (`HT-GAP-23`) | PostgreSQL & Node chạy **UTC**, trong khi `slots.date` và `start_time`/`end_time` không lưu múi giờ và nhân viên nhập theo giờ địa phương (UTC+7). Nếu so sánh trực tiếp với `now()` UTC, phép tính lead time `30` phút (`WL-BR-03`) và hạn `15` phút (`WL-BR-05`) có thể lệch 7 giờ. | **High** | Chốt quy ước múi giờ chuẩn cho dữ liệu `slots` (ví dụ quy đổi nhất quán theo `Asia/Ho_Chi_Minh` / `TZ` khi tính `expires_at` và lead time `30` phút) trước khi sang Activity 2. | ☑ |
| **R-04** | Risk (`HT-GAP-10`) | Endpoint `PUT /api/slots/:id` hiện tại kiểm tra `countActiveBySlot` rồi `update slots` tách rời **không có transaction**. Khi tính năng mới hook vào hành động "mở lại slot", dễ xảy ra khe hở đồng thời nếu bệnh nhân khác đặt xen giữa. | **Medium** | Bắt buộc bọc thao tác chuyển trạng thái slot trong transaction + `FOR UPDATE` theo Constitution V trước khi kích hoạt Offer Engine. | ☐ (Theo Constitution V) |
| **R-05** | Ambiguous (`HT-GAP-19`) | Bệnh nhân hiện hủy được cả lịch đã xác nhận (`confirmed`). Cần làm rõ việc bệnh nhân hủy lịch `confirmed` có kích hoạt danh sách chờ giống hủy lịch `booked` không. | **Medium** | Mặc định kích hoạt cho **mọi** lần hủy lịch hợp lệ (`booked` hoặc `confirmed`) làm slot chuyển sang `available`, miễn còn `>= 30` phút trước giờ khám. | ☑ |
| **R-06** | Ambiguous (`US-01`, `WL-BR-08`) | Chưa chốt rõ: (a) một bệnh nhân được đăng ký tối đa bao nhiêu yêu cầu chờ đang hoạt động cùng lúc; (b) bệnh nhân từ chối hoặc hết hạn bao nhiêu lần thì bị tạm dừng/thoát hàng chờ hay giữ mãi. | **Medium** | Đề xuất mặc định cho MVP: không giới hạn cứng số yêu cầu khác chuyên khoa (nhưng không trùng chuyên khoa + bác sĩ đang `waiting`), và giữ yêu cầu chờ cho các slot khác khi từ chối đúng 1 slot. | ☑ |
| **R-07** | Missing (NFR — Bảo mật & Audit) | Hiện trạng (`01-pham-vi-va-boi-canh.md`) chưa có bảng audit thao tác; xác thực demo dùng header `X-Demo-User-Id` giả mạo được (`HT-GAP-12`). | **Medium** | Tuân thủ ràng buộc kỹ thuật trong Constitution: không đổi cơ chế demo auth, bù lại **mọi kiểm tra quyền sở hữu** phải nằm ở tầng service (`WL-BR-12`) và lưu dấu vết người nâng mức ưu tiên y tế trên bản ghi chờ. | ☐ (Theo Constitution) |
| **R-08** | Missing (Khớp hình thức khám) | `WL-BR-01` cho phép bệnh nhân chọn hình thức khám (`in_person` / `online`), nhưng `WL-BR-04` chưa nêu rõ việc ghép ứng viên có bắt buộc khớp hình thức khám với yêu cầu chờ hay không (vì `slots` hiện tại không phân biệt `in_person`/`online`, chỉ `appointments.type` có). | **Low** | Lưu ý cho Activity 2: `slots` dùng chung cho cả 2 hình thức khám (`02-quy-tac-nghiep-vu.md`), nên `appointments.type` khi chấp nhận đề xuất lấy theo hình thức bệnh nhân đã đăng ký trong yêu cầu chờ. | ☐ (Đã khớp hiện trạng) |

---

## 2. Kết luận sẵn sàng chuyển sang Activity 2

- **Điểm mạnh:** Các quy tắc cốt lõi (`WL-BR-01` → `WL-BR-14`), Acceptance Criteria cho 3 US trọng tâm, và ràng buộc bất biến (Constitution I–VIII) đã nhất quán.
- **Việc cần Human chốt trước/đầu Activity 2 (3 mục `☑` chính):**
  1. Quy ước múi giờ so sánh `slots.date + start_time` với `now()` (`R-03`).
  2. Hủy lịch `confirmed` có kích hoạt hàng chờ như `booked` không (`R-05`).
  3. Có giới hạn số yêu cầu chờ đang hoạt động / số lần hết hạn của một bệnh nhân không (`R-06`).
