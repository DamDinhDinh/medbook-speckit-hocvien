# Requirement Review Notes: Quản lý linh hoạt danh sách chờ (Waiting List)

**Ngày rà soát**: 2026-11-26  
**Phạm vi đối chiếu**: `specs/001-waiting-list/spec.md`, `plan.md`, `data-model.md`, `contracts/waiting-list-api.md`, `research.md`, `checklists/requirements.md`, `checklists/waiting-list.md` và `.specify/memory/constitution.md` (Nguyên tắc I–VIII).

---

## 1. Mâu thuẫn giữa User Story / Acceptance Criteria / Tài liệu liên quan

| ID | Mức độ | Mô tả mâu thuẫn | Vị trí | Đề xuất sửa |
| --- | :---: | --- | --- | --- |
| **C-01** | **High** | **Thứ tự xếp hạng ứng viên không nhất quán**: `spec.md` (`Clarifications` & `FR-004`) chốt `priority → created_at → id`; nhưng `checklists/requirements.md` (Notes) ghi `Mức ưu tiên y tế cao nhất → Khớp đúng bác sĩ trước chuyên khoa → FIFO`. | `spec.md §FR-004`, `checklists/requirements.md` | Giữ đúng quyết định đã chốt trong `spec.md` (`priority → created_at → id`), ghi chú rõ trong `FR-004` rằng `doctor_id` là điều kiện lọc bắt buộc khi có chọn bác sĩ, không dùng để ưu tiên trước chuyên khoa; đồng bộ lại ghi chú ở `checklists/requirements.md`. |
| **C-02** | **High** | **Nguồn cấu hình thời hạn phản hồi `X` phút mâu thuẫn**: `spec.md §FR-005` và `plan.md` dùng biến môi trường `OFFER_TTL_MINUTES` (mặc định 15 phút), nhưng `checklists/requirements.md` (Notes) ghi "nhân viên được phép thay đổi trên giao diện quản trị" dù `US3` và `contracts/` không có UI/API này. | `spec.md §FR-005`, `checklists/requirements.md` | Xác nhận giữ cấu hình qua biến môi trường `OFFER_TTL_MINUTES` (không có UI quản trị `X` phút trong phạm vi tính năng này), ghi rõ trong `spec.md §FR-005`. |
| **C-03** | **High** | **Trạng thái `expired` của `WaitingListEntry` mồ côi**: `data-model.md §2.1` và `contracts §2.4` liệt kê `WaitingListEntry.status` có `'expired'`, nhưng bảng chuyển trạng thái không có luồng nào chuyển `WaitingListEntry` sang `'expired'` (khi offer hết hạn thì entry về `'waiting'`). | `spec.md §Key Entities`, `data-model.md §2.1`, `contracts §2.4` | Loại bỏ `'expired'` khỏi `WaitingListEntry.status` (chỉ giữ `'waiting'`, `'offered'`, `'fulfilled'`, `'cancelled'`), vì `'expired'` thuộc vòng đời `AppointmentOffer`. |
| **C-04** | **High** | **Phạm vi chặn đề xuất lại trên cùng slot**: `spec.md` (`Clarifications`, `FR-007`, `Edge Cases`) chỉ nêu bệnh nhân đã **từ chối** (`declined`) không được đề xuất lại đúng slot đó; trong khi `data-model.md §2.2` nêu chặn cả **từ chối và hết hạn** (`declined`/`expired`). | `spec.md §FR-007`, `data-model.md §2.2` | Thống nhất trong `spec.md §FR-007` & `§Edge Cases`: cả `declined` và `expired` trên một `slot` đều không được đề xuất lại chính `slot` đó (tránh lặp vô hạn với người không phản hồi). |
| **C-05** | **Medium** | **Phân tách thông báo hết hàng chờ**: `data-model.md §2.3` tách 2 mã sự kiện `waitlist_empty` và `waitlist_no_candidate`, trong khi `spec.md §FR-009` và `US4.2` gộp chung một mô tả. | `spec.md §FR-009`, `data-model.md §2.3` | Giữ 2 mã sự kiện trong `data-model.md` vì giúp thông báo nhân viên rõ ngữ cảnh hơn (không có ai từ đầu vs tất cả từ chối/hết hạn); làm rõ nhẹ trong `spec.md` khi cần. |

---

## 2. Khoảng trống yêu cầu (Gap Analysis)

| ID | Mức độ | Mô tả khoảng trống | Vị trí | Đề xuất sửa |
| --- | :---: | --- | --- | --- |
| **G-01** | **Critical** | **Thiếu quy ước múi giờ (Timezone)**: `slots.date` và `slots.start_time` lưu theo giờ địa phương phòng khám (`UTC+7` / `Asia/Ho_Chi_Minh`), trong khi PostgreSQL và Node.js chạy `UTC`. Nếu so sánh trực tiếp với `now()`, điều kiện lead time `>= 30 phút` (`FR-003`) sẽ sai lệch 7 giờ. *(Từng nêu ở `RequirementReview.md` R-03 nhưng chưa đưa vào `spec.md`/`plan.md`)*. | `spec.md §FR-003`, `plan.md §Technical Context` | Bổ sung quy ước múi giờ `Asia/Ho_Chi_Minh` (`APP_TIMEZONE`, mặc định `Asia/Ho_Chi_Minh`) vào `spec.md` và `plan.md`; mọi phép tính lead time và hiển thị giờ trong thông báo đều quy đổi theo múi giờ này. |
| **G-02** | **High** | **Thiếu quy tắc lọc `desired_date_from..to` và làm rõ `preferred_type` trong `FR-004`**: `FR-001` cho phép chọn khoảng ngày mong muốn và hình thức khám (`in_person`/`online`), nhưng `FR-004` bỏ sót điều kiện lọc theo khoảng ngày và không nói rõ `preferred_type` có dùng để lọc slot hay không. | `spec.md §FR-001`, `spec.md §FR-004` | Bổ sung vào `FR-004`: nếu có `desired_date_from` thì `slot.date >= desired_date_from`; nếu có `desired_date_to` thì `slot.date <= desired_date_to`; ghi rõ `slots` dùng chung cho 2 hình thức nên không lọc `preferred_type`, chỉ dùng để gán `appointments.type` khi `accept`. |
| **G-03** | **High** | **Thiếu ràng buộc loại trừ entry đang `offered` và xung đột giữa các `pending` offer**: `FR-004` chưa nêu rõ chỉ xét `WaitingListEntry.status = 'waiting'` (tránh 1 entry nhận 2 offer cùng lúc); `FR-010` mới kiểm tra lịch hẹn `booked`/`confirmed`, chưa nêu loại trừ bệnh nhân đang giữ một `pending` offer khác trùng khung giờ (dù `Edge Cases` có nhắc). | `spec.md §FR-004`, `spec.md §FR-010` | Bổ sung điều kiện `status = 'waiting'` vào `FR-004` và bổ sung kiểm tra xung đột với `pending` offer đang giữ vào `FR-010`. |
| **G-04** | **High** | **Thiếu đặc tả vòng đời `revoked` trong Functional Requirements**: `Edge Cases`, `data-model.md §2.2` và `contracts §2.5` có trạng thái `revoked` (khi nhân viên chặn slot hoặc hủy entry đang `offered`), nhưng `Requirements (FR-001..FR-014)` chưa quy định rõ hành vi thu hồi và thông báo. | `spec.md §FR-007..FR-009`, `plan.md §Project Structure` | Bổ sung hành vi `revoked` vào `FR-009` (hoặc `FR-007`) của `spec.md` và cập nhật `plan.md` bổ sung điều phối tiếp khi hủy entry đang `offered`. |
| **G-05** | **Medium** | **Chưa chốt đối tượng nhận thông báo phía nhân viên**: `FR-013` và `data-model.md §2.3` chưa nêu rõ thông báo `waitlist_*` gửi cho tất cả tài khoản `staff` đang hoạt động hay một nhân viên cụ thể. | `spec.md §FR-013`, `data-model.md §2.3` | Quy ước gửi cho toàn bộ tài khoản có `role = 'staff'` (vì MedBook chỉ có vài tài khoản nhân viên quầy và không gán nhân viên phụ trách cố định cho từng slot). |
| **G-06** | **Medium** | **Chưa chốt phản hồi API khi `patient` tự gửi `priority != 'normal'`**: `contracts §2.1` đặt câu hỏi mở rồi tự quy ước `403`, nhưng `spec.md §FR-002` chưa nêu rõ từ chối `403` hay bỏ qua. | `spec.md §FR-002`, `contracts §2.1` | Chốt từ chối `403` với thông báo tiếng Việt rõ ràng khi bệnh nhân gửi mức ưu tiên khác `'normal'`. |

---

## 3. Đối chiếu kiến trúc đã chọn (`Phương án B: Offer Engine in-process + PostgreSQL + setInterval Sweeper`)

| ID | Mức độ | Vấn đề khả thi / Rủi ro kiến trúc | Phân tích & Đề xuất |
| --- | :---: | --- | --- |
| **A-01** | **High** | **Khe hở sau commit khi gọi `offerEngine.onSlotBecameAvailable()`**: `plan.md` gọi `offerEngine` **sau commit và ngoài transaction** của `cancelAppointment` / `updateSlot`. Nếu `offerEngine` gặp lỗi tạm thời (hoặc app restart đúng tích tắc sau commit), slot trở về `available` công khai nhưng không có `pending` offer và sweeper hiện tại cũng không quét lại vì sweeper chỉ quét `appointment_offers`. | **Khả thi**, nhưng cần: (1) bọc lời gọi `offerEngine` sau commit trong `try/catch` + log lỗi để không làm hỏng response `200 OK` của thao tác hủy lịch/mở slot; (2) ghi nhận rõ trong `plan.md` đây là đánh đổi chấp nhận được ở quy mô MedBook (slot chỉ trở về công khai, không mất dữ liệu hay kẹt trạng thái). |
| **A-02** | **Medium** | **Ranh giới `route → service` khi `route` rẽ nhánh gọi `offerEngine`**: `doctors.routes.js` và `appointments.routes.js` gọi `offerEngine` sau khi `slotService` / `appointmentService` trả kết quả. | **Khả thi và đúng Constitution III**, miễn `slotService.updateSlot` tự xác định cờ chuyển trạng thái (`becameAvailable` / `becameBlocked`) và `route` chỉ làm nhiệm vụ điều phối gọi tiếp `offerEngine` sau commit. |
| **A-03** | **Medium** | **Độ trễ hết hạn của Sweeper (`OFFER_SWEEP_INTERVAL_MS = 15s`) so với `SC-002`**: `SC-002` yêu cầu chuyển trạng thái sau `X` phút; với chu kỳ 15 giây, độ trễ thực tế có thể lên đến `X phút + 15 giây`. | **Khả thi**. Ghi rõ độ trễ tối đa 1 chu kỳ sweeper vào `spec.md §SC-002` (hoặc `plan.md`) và hỗ trợ cấu hình `OFFER_SWEEP_INTERVAL_MS` nhỏ trong môi trường test. |
| **A-04** | **Low** | **Hiệu năng tạo thông báo cho tất cả `staff`**: Khi có nhiều tài khoản `staff`, mỗi sự kiện `waitlist_*` tạo N dòng `notifications`. | **Hoàn toàn khả thi** với quy mô phòng khám (vài tài khoản `staff`), dùng 1 câu lệnh `INSERT INTO notifications (...) SELECT ... FROM users WHERE role = 'staff'`. |

---

## 4. Kiểm tra tuân thủ MedBook Constitution (Nguyên tắc I–VIII)

| Nguyên tắc | Đánh giá | Chi tiết & Đề xuất |
| --- | :---: | --- |
| **I. Không phá hợp đồng đang chạy** | **ĐẠT** | 16 endpoint cũ giữ nguyên request/response/mã lỗi; chỉ thêm endpoint mới. `bookAppointment` thêm kiểm tra chặn `pending` offer trong `FOR UPDATE`, không ảnh hưởng 14 ca test cũ (`tests/api.test.js`). |
| **II. Không thêm dependency runtime** | **ĐẠT** | Chỉ dùng `express`, `pg` và `setInterval` chuẩn của Node.js 20. |
| **III. Kiến trúc phân lớp, không nhảy tầng** | **ĐẠT** | Tuân thủ `route → service → repository`; `offerEngine` chỉ gọi repository, kích hoạt sau commit từ `route` và `server.js`, không có service gọi service. |
| **IV. SQL thuần, tham số hóa, không ORM** | **ĐẠT** | Toàn bộ repository mới dùng SQL thuần `$1, $2, ...`. |
| **V. Đổi trạng thái đồng thời phải an toàn** | **ĐẠT** | `acceptOffer` và `updateSlot` dùng transaction + `FOR UPDATE`; sweeper dùng `FOR UPDATE SKIP LOCKED`; `declineOffer` dùng cập nhật có điều kiện `RETURNING`; có 2 `UNIQUE INDEX` (`one_pending_offer_per_slot`, `one_active_waiting_entry_per_patient_target`). |
| **VI. Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định** | **CẦN SỬA (High)** | Các mã `WL-BR-01` → `WL-BR-14` đã có đủ, **nhưng** `FR-001`, `FR-009`, `FR-010`, `FR-011`, `FR-012`, `FR-014` trong `spec.md` còn thiếu ghi chú *(Nguồn quyết định: ...)*; đồng thời các quy tắc mới bổ sung từ rà soát (`G-01`, `G-02`, `G-03`, `G-04`, `C-04`) cần gắn rõ nguồn quyết định hoặc `[CẦN XÁC NHẬN]` nếu chưa có phê duyệt Human. |
| **VII. Tài liệu trước, code sau** | **ĐẠT** | Đang rà soát và cập nhật `spec.md`/`plan.md` trước khi lập `tasks.md` và viết code. |
| **VIII. Kiểm thử từ tiêu chí chấp nhận, không từ code** | **ĐẠT** | `plan.md` và `quickstart.md` ánh xạ tới `SC-001..SC-005`, yêu cầu test đồng thời (`Promise.all`) cho các `UNIQUE INDEX` và test phân quyền `403`. |
