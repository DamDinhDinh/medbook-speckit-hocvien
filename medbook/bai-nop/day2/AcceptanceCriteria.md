# Acceptance Criteria — 03 User Stories Trọng Tâm

> **Activity 1 — Bước 4:** Xây dựng Acceptance Criteria (Given – When – Then)  
> **Phạm vi:** 03 User Stories quan trọng nhất (`US-01`, `US-02`, `US-03`)  
> **Nguồn:** `specs/001-waiting-list/spec.md`, `BusinessRules.md`

---

## 1. User Story ID: `US-01` — Bệnh nhân đăng ký danh sách chờ và tự hủy yêu cầu

| AC ID | Loại tình huống | Given | When | Then |
| --- | --- | --- | --- | --- |
| **AC-01.1** | Happy Path | Bệnh nhân đang đăng nhập (`role = patient`), chưa có yêu cầu chờ đang hoạt động cho cùng chuyên khoa/bác sĩ. | Bệnh nhân gửi yêu cầu tham gia danh sách chờ (chọn chuyên khoa, bác sĩ tùy chọn, hình thức khám `in_person` hoặc `online`). | Hệ thống tạo bản ghi chờ với trạng thái `waiting`, mức ưu tiên `normal`, ghi nhận thời điểm tạo và trả về thành công (`201`). |
| **AC-01.2** | Alternative | Bệnh nhân đang có một yêu cầu chờ ở trạng thái `waiting`. | Bệnh nhân thao tác **Hủy** yêu cầu chờ của chính mình. | Yêu cầu chờ chuyển sang trạng thái `cancelled` và không còn được xét khi có slot trống mới. |
| **AC-01.3** | Exception (Phân quyền) | Bệnh nhân A đang đăng nhập, bệnh nhân B có một yêu cầu chờ đang hoạt động. | Bệnh nhân A gửi yêu cầu hủy bản ghi chờ của bệnh nhân B. | Hệ thống từ chối ở tầng service với lỗi không đủ quyền (`403`) bằng tiếng Việt, dữ liệu của B không đổi. |
| **AC-01.4** | Exception (Dữ liệu) | Bệnh nhân đang đăng nhập. | Bệnh nhân gửi yêu cầu đăng ký danh sách chờ nhưng thiếu chuyên khoa hoặc chọn chuyên khoa/bác sĩ không tồn tại. | Hệ thống từ chối với lỗi `400`/`404` bằng tiếng Việt rõ ràng, không lộ thông tin kỹ thuật SQL. |

---

## 2. User Story ID: `US-02` — Bệnh nhân phản hồi đề xuất khung giờ trống (Chấp nhận / Từ chối / Hết hạn / Tranh chấp)

| AC ID | Loại tình huống | Given | When | Then |
| --- | --- | --- | --- | --- |
| **AC-02.1** | Happy Path | Bệnh nhân đang có đề xuất (`SlotOffer`) ở trạng thái `pending`, còn trong thời hạn `X` phút, không có lịch hẹn trùng giờ và slot đang được tạm giữ cho đề xuất này. | Bệnh nhân chọn **Chấp nhận** đề xuất. | Trong một giao dịch có khóa dòng: đề xuất chuyển `accepted`, tạo lịch hẹn mới (`booked`) cho bệnh nhân, slot chuyển `booked`, yêu cầu chờ chuyển `fulfilled`, và gửi thông báo in-app cho bệnh nhân + nhân viên. |
| **AC-02.2** | Alternative (Từ chối) | Bệnh nhân đang có đề xuất `pending` còn hạn; trong danh sách chờ còn bệnh nhân B phù hợp kế tiếp. | Bệnh nhân chọn **Từ chối** đề xuất. | Đề xuất của bệnh nhân chuyển `declined`, đánh dấu không mời lại đúng slot này (yêu cầu chờ vẫn giữ cho slot khác), và hệ thống tự động tạo đề xuất mới cho bệnh nhân B. |
| **AC-02.3** | Timeout (Hết hạn) | Bệnh nhân A đang giữ đề xuất `pending` với `expires_at` đã quá thời điểm hiện tại (`> X` phút) mà chưa phản hồi. | Bệnh nhân A bấm **Chấp nhận** muộn (hoặc sweeper chạy quét hết hạn). | Thao tác Chấp nhận muộn bị từ chối với thông báo tiếng Việt rằng đề xuất đã hết hạn (`409`); sweeper đóng đề xuất thành `expired`, thông báo cho A và chuyển đề xuất sang ứng viên phù hợp kế tiếp. |
| **AC-02.4** | Conflict (Xung đột lịch cá nhân) | Bệnh nhân A đang giữ đề xuất `pending` nhưng trước khi bấm Chấp nhận, A đã đặt thành công một lịch hẹn khác trùng khung giờ với slot được đề xuất. | Bệnh nhân A chọn **Chấp nhận** đề xuất. | Hệ thống phát hiện trùng giờ (`WL-BR-10`), từ chối tạo lịch hẹn trùng (`409`), đóng đề xuất của A và tự động chuyển cơ hội sang ứng viên kế tiếp. |
| **AC-02.5** | Conflict (Đồng thời) | Slot vừa trống hoặc đang có hai yêu cầu đồng thời tác động lên cùng một slot (ví dụ hai request chấp nhận đồng thời, hoặc chấp nhận đồng thời với sweeper/đặt lịch). | Hai yêu cầu gửi đến hệ thống tại cùng thời điểm. | Nhờ giao dịch + `FOR UPDATE` + `UNIQUE INDEX`, tối đa một lịch hẹn hoạt động được tạo thành công; yêu cầu còn lại bị từ chối an toàn với lỗi tiếng Việt rõ ràng (`409`). |

---

## 3. User Story ID: `US-03` — Tự động điều phối khi slot trống và kết thúc vòng đề xuất

| AC ID | Loại tình huống | Given | When | Then |
| --- | --- | --- | --- | --- |
| **AC-03.1** | Happy Path | Một slot (còn `>= 30` phút trước giờ khám) đang `booked`; có nhiều ứng viên phù hợp trong danh sách chờ với mức ưu tiên và thời gian chờ khác nhau. | Bệnh nhân/nhân viên hủy lịch hẹn hoặc nhân viên mở lại slot về `available`. | Hệ thống xếp hạng theo `(priority DESC, created_at ASC, id ASC)`, loại trừ người trùng giờ, tạo đề xuất `pending` (`X` phút) cho ứng viên cao nhất, tạm giữ slot khỏi đặt công khai và gửi thông báo in-app. |
| **AC-03.2** | Alternative (Hàng chờ trống) | Một slot hợp lệ vừa được hủy lịch hoặc mở lại nhưng không có bệnh nhân nào đang chờ khớp chuyên khoa/bác sĩ. | Hệ thống kiểm tra danh sách chờ. | Hệ thống không tạo đề xuất nào, slot giữ trạng thái `available` công khai như hành vi MedBook hiện tại và gửi thông báo cho nhân viên biết slot trống chưa có người chờ. |
| **AC-03.3** | Alternative (Tất cả từ chối/hết hạn) | Một slot có N ứng viên phù hợp trong danh sách chờ. | Lần lượt cả N ứng viên đều từ chối hoặc hết hạn phản hồi. | Vòng điều phối kết thúc, slot trả về trạng thái `available` công khai cho mọi bệnh nhân đặt bình thường, và nhân viên nhận thông báo không có người nhận. |
| **AC-03.4** | Exception (Sát giờ / Đã qua giờ) | Một slot chỉ còn `< 30` phút trước giờ khám (hoặc đã qua giờ khám) vừa bị hủy lịch. | Hệ thống kiểm tra điều kiện kích hoạt (`WL-BR-03`). | Hệ thống không kích hoạt điều phối danh sách chờ; slot xử lý theo luồng hủy lịch chuẩn hiện có. |
| **AC-03.5** | Exception (Nhân viên chặn lại slot) | Một slot đang có đề xuất `pending` chờ bệnh nhân phản hồi. | Nhân viên chủ động chặn (`booked`) slot đó do bác sĩ bận đột xuất. | Đề xuất đang `pending` bị thu hồi (`revoked`), slot chuyển sang `booked`, và bệnh nhân nhận thông báo in-app rằng slot không còn khả dụng. |

---

## 4. Human Checkpoint (Bước 4)

- [x] Mỗi User Story đều đủ Happy Path, Alternative, Exception, Timeout/Conflict ở dạng kiểm thử được.
- [x] Không chứa quy tắc chưa được xác nhận; mọi ngưỡng (`X = 15` phút, lead time `30` phút) khớp `BusinessRules.md`.
- [x] Sẵn sàng đối chiếu kiểm thử ở Bước 5 (Requirement Review) và triển khai ở các giai đoạn sau.
