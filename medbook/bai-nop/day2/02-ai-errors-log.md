# Nhật ký rà soát lỗi & thiếu sót của AI (`spec.md`)

> **Bước 6 theo `HUONG-DAN-DAY-DU.md`** — Dùng làm bằng chứng đối chiếu ở Day 4  
> **Đối tượng rà soát:** `specs/001-waiting-list/spec.md`  
> **Nguồn đối chiếu:** `context/boi-canh-chung/01-pham-vi-va-boi-canh.md`, `02-quy-tac-nghiep-vu.md`, `08-khoang-trong.md`, `.specify/memory/constitution.md`

---

## 1. Kiểm tra cấu trúc User Story & Acceptance Criteria trong `spec.md`

| Hạng mục kiểm tra | Kết quả | Chi tiết đối chiếu `spec.md` |
| --- | :---: | --- |
| **Role / Action / Benefit** | ⚠️ Đạt một phần | Cả 4 User Story (US-1 → US-4) đều nêu được vai trò (`patient`, `staff`), hành động và giá trị nghiệp vụ dạng đoạn văn, nhưng chưa viết theo mẫu chuẩn `Là [actor], tôi muốn [hành động], để [giá trị]`. |
| **AC Given–When–Then** | ✅ Đạt | US-1 (4 AC), US-2 (6 AC), US-3 (4 AC), US-4 (2 AC) — tổng 16 AC đều có đủ cấu trúc `Given ... When ... Then ...` kiểm thử được. |
| **Happy Path vs Edge Case** | ✅ Đạt | Đã phủ đủ Happy Path (đăng ký chờ, nhận/chấp nhận đề xuất, gán ưu tiên, thông báo) và đủ 5 edge case trọng tâm (danh sách chờ trống, tất cả từ chối, hết hạn, xung đột lịch, hai người cùng nhận đồng thời) cùng mục `## Edge Cases`. |

---

## 2. Danh sách chỗ AI viết SAI hoặc THIẾU so với `context/boi-canh-chung`

| ID | Lỗi / Thiếu sót trong `spec.md` | Vì sao sai / thiếu (Đối chiếu `context/boi-canh-chung`) | Mức độ | Đã sửa chưa |
| --- | --- | --- | :---: | :---: |
| **ERR-01** | `FR-010 (WL-BR-10)` & US-2 AC-5 mặc định có khái niệm "xung đột lịch trùng giờ" nhưng **không nêu rõ** luồng đặt lịch thường hiện tại của MedBook **chưa chặn** trùng giờ. | `08-khoang-trong.md` (`HT-GAP-03` — High): `POST /api/appointments` hiện cho phép cùng 1 bệnh nhân đặt 2 slot trùng giờ ở 2 bác sĩ khác nhau. Nếu AI Implement hiểu nhầm là đã có sẵn hàm kiểm tra trùng giờ để tái sử dụng thì sẽ bỏ sót logic lọc & kiểm tra khi chấp nhận đề xuất. | **High** | Chưa sửa `spec.md` |
| **ERR-02** | `FR-003` (ngưỡng `< 30` phút trước giờ khám) và `FR-005` (hạn `X = 15` phút) **thiếu quy ước múi giờ** khi so sánh thời gian slot với hiện tại. | `08-khoang-trong.md` (`HT-GAP-23` — Medium): PostgreSQL và Node chạy **UTC**, trong khi `slots.date` và `start_time` không lưu múi giờ và do `staff` nhập theo giờ địa phương (UTC+7). So sánh thẳng với `now()` UTC sẽ lệch 7 giờ. | **High** | Chưa sửa `spec.md` |
| **ERR-03** | US-2 & `FR-003` dùng chung cụm *"hủy lịch hẹn"* để kích hoạt danh sách chờ, **chưa làm rõ** có áp dụng cho lịch đã xác nhận (`confirmed`) hay chỉ lịch `booked`. | `08-khoang-trong.md` (`HT-GAP-19` — Low) & `02-quy-tac-nghiep-vu.md` (`HT-BR-09`): Hệ thống hiện tại cho phép bệnh nhân hủy cả lịch `confirmed`. Cần chốt rõ phạm vi kích hoạt để tránh mở rộng ngoài ý muốn hoặc thiếu ca kiểm thử. | **Medium** | Chưa sửa `spec.md` |
| **ERR-04** | `FR-003` & `FR-006` yêu cầu móc vào sự kiện *"nhân viên mở lại slot"* (`PUT /api/slots/:id`) nhưng **chưa cảnh báo** endpoint này hiện không nằm trong transaction. | `08-khoang-trong.md` (`HT-GAP-10` — Medium) & `02-quy-tac-nghiep-vu.md` (`HT-BR-15`): `slotService.js` kiểm tra `countActiveBySlot` rồi `update` tách rời; nếu hook Offer Engine vào đây mà không bọc transaction + `FOR UPDATE` sẽ vi phạm Constitution V. | **Medium** | Chưa sửa `spec.md` |
| **ERR-05** | `FR-001` cho phép bệnh nhân chọn hình thức khám (`in_person` / `online`), nhưng **thiếu quy tắc rõ ràng** về việc có lọc theo hình thức khám khi ghép slot hay không. | `02-quy-tac-nghiep-vu.md` (`HT-BR-06`, `HT-GAP-09`): Trong bảng `slots` hiện tại **không có** cột hình thức khám (`type` chỉ có trên `appointments` khi bệnh nhân đặt). Nếu đặc tả không nêu rõ, AI dễ tự chế cột `slots.type` không cần thiết. | **Low** | Chưa sửa `spec.md` |
| **ERR-06** | `spec.md` dùng thuật ngữ *"từ chối với lỗi không đủ quyền"* (US-3 AC-4) hoặc *"thông báo tiếng Việt rõ ràng"* (US-2 AC-6) nhưng **chưa bám mã HTTP & định dạng lỗi chuẩn** của MedBook. | `02-quy-tac-nghiep-vu.md` (`HT-BR-03`, Quy ước phản hồi) & `08-khoang-trong.md` (`HT-GAP-06`): MedBook chuẩn hóa `403 { "error": "Không đủ quyền" }`, `409` cho xung đột slot, và cấm lộ message PostgreSQL. | **Low** | Chưa sửa `spec.md` |
| **ERR-07** | `FR-007` & mục `Assumptions` nói *"yêu cầu chờ vẫn giữ vị trí cho các slot khác"* sau khi từ chối, nhưng US-1 AC-3 lại ghi mơ hồ *"được xử lý theo quy tắc giữ/thoát hàng chờ (xem Assumption)"* — chưa đồng bộ câu chữ trong cùng `spec.md`. | Tự mâu thuẫn nhẹ trong `spec.md` giữa US-1 AC-3 (nói còn lửng "giữ/thoát") và `FR-007` / `Assumptions` (đã chốt giữ vị trí cho slot khác, chỉ chặn mời lại đúng slot vừa từ chối). | **Low** | Chưa sửa `spec.md` |

---

## 3. Ghi chú cho bước tiếp theo (Bước 7 `HUONG-DAN-DAY-DU.md`)

- Hiện trạng file này chỉ ghi nhận các phát hiện, **chưa sửa `spec.md`**.
- Sau khi bạn duyệt và đánh dấu `Accepted` các mục đồng ý (đặc biệt `ERR-01`, `ERR-02`, `ERR-03`), có thể chạy `/speckit-specify` (Bước 7) để cập nhật vào `specs/001-waiting-list/spec.md` trước khi sang `/speckit-plan`.
