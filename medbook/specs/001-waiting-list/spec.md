# Feature Specification: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature Branch**: `001-waiting-list`

**Created**: 2026-11-25

**Status**: Draft

**Input**: User description: "Quản lý linh hoạt danh sách chờ (waiting list) cho MedBook. Hiện hệ thống không có cơ chế nào khi một khung giờ khám trống đột ngột; nhân viên phải gọi/nhắn từng bệnh nhân. Tính năng mới: khi một slot trở nên khả dụng (do hủy lịch hoặc nhân viên mở lại slot), hệ thống tự xác định bệnh nhân phù hợp nhất trong danh sách chờ theo mức ưu tiên y tế, thời gian chờ và sự phù hợp chuyên khoa/bác sĩ; gửi đề xuất cho bệnh nhân; bệnh nhân phản hồi trong X phút; nếu từ chối hoặc không phản hồi thì chuyển sang bệnh nhân kế tiếp; xử lý xung đột lịch; thông báo đầy đủ cho các bên (bệnh nhân, nhân viên). Vai trò: bệnh nhân (patient), nhân viên (staff). Cần ít nhất 3 user story chính + acceptance criteria Given-When-Then (happy path và edge case: danh sách chờ trống, tất cả từ chối, hết hạn, xung đột lịch, hai người cùng nhận). Giữ nguyên mọi hành vi hiện có của MedBook; tuân thủ constitution."

## Clarifications

### Session 2026-11-25

- Q: Thời hạn phản hồi `X` phút, điều kiện lead time tối thiểu và cơ chế xử lý hết hạn được quy định thế nào? → A: `X = 15` phút mặc định, cấu hình bằng biến môi trường `OFFER_TTL_MINUTES` (không cấu hình qua UI quản trị); hết hạn xử lý bằng sweeper quét định kỳ; không tạo đề xuất nếu slot bắt đầu trong dưới `30` phút (tính theo múi giờ phòng khám `Asia/Ho_Chi_Minh` / `APP_TIMEZONE`).
- Q: Các mức ưu tiên y tế, điều kiện phù hợp và thứ tự chọn ứng viên được xác định ra sao? → A: 3 mức `urgent > high > normal` (nhân viên gán khi thêm bệnh nhân vào danh sách chờ); phù hợp khi cùng chuyên khoa với slot (nếu chọn bác sĩ cụ thể phải đúng bác sĩ đó) và khớp khoảng ngày mong muốn nếu có; thứ tự chọn: ưu tiên y tế giảm dần → thời gian vào danh sách chờ tăng dần → `id` tăng dần (không random, không FIFO thuần, không ưu tiên đúng bác sĩ trước chuyên khoa).
- Q: Điều kiện kích hoạt điều phối danh sách chờ và trạng thái khi hết hàng chờ là gì? → A: Chỉ kích hoạt khi slot về `available` do hủy lịch hoặc nhân viên mở lại slot (slot mới tạo hoặc dữ liệu seed không kích hoạt); khi hết hàng chờ, slot giữ `available` bình thường.
- Q: Xử lý thế nào khi bệnh nhân có lịch trùng giờ hoặc từ chối đề xuất? → A: Bệnh nhân đã có lịch trùng giờ (hoặc đang giữ đề xuất `pending` khác trùng giờ) thì bỏ qua và xét người kế tiếp; khi từ chối hoặc hết hạn thì chuyển người kế tiếp, đồng thời bệnh nhân đã từ chối hoặc hết hạn không được đề xuất lại đúng slot đó.
- Q: Kênh thông báo cho bệnh nhân/nhân viên và việc giữ slot trong thời gian chờ phản hồi thực hiện ra sao? → A: Thông báo trong ứng dụng (bệnh nhân polling `GET /api/my-offers`), không SMS/email; slot được giữ riêng cho bệnh nhân đang nhận đề xuất trong `X` phút (ẩn/khóa đặt với người ngoài) cho đến khi hết hàng chờ mới mở công khai.

### Session 2026-12-02

- Q: Thông báo `waitlist_*` gửi cho nhân viên nào? → A: Tất cả tài khoản `role = 'staff'` (hệ thống chỉ có 2 vai trò patient/staff, không phân công nhân viên phụ trách).
- Q: Một bệnh nhân được có tối đa bao nhiêu yêu cầu chờ đang hoạt động? → A: Không giới hạn (đã có luật chặn đề xuất trùng giờ).
- Q: Bệnh nhân từ chối/hết hạn nhiều lần thì sao? → A: Yêu cầu chờ giữ `waiting` cho đến khi bệnh nhân hoặc nhân viên hủy; không tự đóng theo số lần.
- Q: Độ trễ hết hạn do sweeper? → A: Chấp nhận trễ tối đa 1 chu kỳ quét (`OFFER_SWEEP_INTERVAL_MS`, mặc định 15 giây) sau mốc `X` phút; vẫn đạt SC-002.
- Q: Các quy tắc bổ sung từ rà soát (`03-requirement-review-notes.md`)? → A: Xác nhận: `APP_TIMEZONE = Asia/Ho_Chi_Minh`; lọc `desired_date_from..to`; chặn đề xuất lại cùng slot sau `declined`/`expired`; từ chối `403` nếu bệnh nhân tự gửi `priority != 'normal'`. *(Human, 2026-12-02)*

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bệnh nhân đăng ký danh sách chờ và phản hồi đề xuất khung giờ trống (Priority: P1)

Bệnh nhân khi không tìm được khung giờ khám phù hợp (hoặc muốn được ưu tiên khi có lịch trống sớm hơn) có thể đăng ký vào danh sách chờ theo chuyên khoa hoặc bác sĩ mong muốn. Khi hệ thống tìm thấy khung giờ trống phù hợp và gửi đề xuất, bệnh nhân có thể xem chi tiết khung giờ (bác sĩ, ngày, giờ, hình thức khám, thời hạn phản hồi) và chọn **Chấp nhận** để nhận lịch khám ngay hoặc **Từ chối** để nhường cơ hội cho người khác.

**Why this priority**: Đây là luồng giá trị cốt lõi giúp bệnh nhân tự động lấp đầy khung giờ trống mà không cần nhân viên gọi điện/nhắn tin thủ công.

**Independent Test**: Có thể kiểm thử độc lập bằng cách để một bệnh nhân đăng ký vào danh sách chờ của một chuyên khoa/bác sĩ, kích hoạt một slot trống phù hợp, sau đó bệnh nhân thao tác Chấp nhận (tạo lịch hẹn mới) hoặc Từ chối (chuyển đề xuất).

**Acceptance Scenarios**:

1. **Given** bệnh nhân đang đăng nhập và chưa có yêu cầu chờ đang hoạt động cho cùng chuyên khoa/bác sĩ, **When** bệnh nhân gửi yêu cầu tham gia danh sách chờ (chọn chuyên khoa, bác sĩ mong muốn hoặc bất kỳ bác sĩ thuộc chuyên khoa, hình thức khám, khung ngày mong muốn nếu có), **Then** hệ thống ghi nhận yêu cầu chờ ở trạng thái đang chờ, gán thời điểm đăng ký để tính thời gian chờ và hiển thị yêu cầu trong danh sách chờ của bệnh nhân.
2. **Given** bệnh nhân đang nhận một đề xuất khung giờ trống còn hiệu lực (chưa hết hạn `X` phút), **When** bệnh nhân chọn **Chấp nhận** đề xuất, **Then** hệ thống tạo lịch hẹn mới cho bệnh nhân tại khung giờ đó, chuyển khung giờ sang trạng thái đã đặt, đóng yêu cầu chờ của bệnh nhân là đã hoàn tất và gửi thông báo xác nhận cho cả bệnh nhân lẫn nhân viên.
3. **Given** bệnh nhân đang nhận một đề xuất khung giờ trống còn hiệu lực, **When** bệnh nhân chọn **Từ chối** đề xuất, **Then** đề xuất của bệnh nhân kết thúc ở trạng thái đã từ chối, yêu cầu chờ của bệnh nhân được xử lý theo quy tắc giữ/thoát hàng chờ (xem Assumption), và hệ thống tự động chuyển đề xuất sang bệnh nhân phù hợp kế tiếp nếu còn ứng viên.
4. **Given** bệnh nhân đang có một yêu cầu chờ ở trạng thái đang chờ, **When** bệnh nhân chủ động hủy yêu cầu chờ của chính mình, **Then** yêu cầu chuyển sang trạng thái đã hủy và bệnh nhân sẽ không còn được xem xét để gửi đề xuất cho yêu cầu đó nữa.

---

### User Story 2 - Tự động điều phối khi slot trống, luân chuyển khi hết hạn và xử lý xung đột/đồng thời (Priority: P1)

Khi một khung giờ khám trở nên khả dụng đột ngột (do bệnh nhân/nhân viên hủy lịch hẹn đang có hoặc do nhân viên mở lại một khung giờ từng bị chặn), hệ thống tự động quét danh sách chờ để chọn ứng viên phù hợp nhất dựa trên sự phù hợp chuyên khoa/bác sĩ, mức ưu tiên y tế và thời gian chờ, đồng thời loại trừ các trường hợp xung đột lịch hoặc tranh chấp đồng thời.

**Why this priority**: Cơ chế chọn lọc công bằng, tự động luân chuyển khi hết hạn và an toàn đồng thời là nền tảng để tính năng danh sách chờ vận hành tin cậy mà không làm sai lệch trạng thái slot hay trùng lịch.

**Independent Test**: Có thể kiểm thử độc lập bằng cách chuẩn bị nhiều yêu cầu chờ với mức ưu tiên, thời gian đăng ký và lịch hẹn sẵn có khác nhau, sau đó hủy một lịch hẹn hoặc mở lại slot và xác minh thứ tự đề xuất, hành vi hết hạn, xung đột và phản hồi đồng thời.

**Acceptance Scenarios**:

1. **Given** một khung giờ đang có lịch hẹn (hoặc đang bị nhân viên chặn) và có nhiều bệnh nhân phù hợp trong danh sách chờ với mức ưu tiên y tế và thời gian chờ khác nhau, **When** lịch hẹn bị hủy hoặc nhân viên mở lại khung giờ đó, **Then** hệ thống xác định bệnh nhân có thứ hạng phù hợp cao nhất (theo quy tắc xếp hạng đã chốt) và gửi đề xuất kèm thời hạn phản hồi `X` phút cho đúng bệnh nhân đó.
2. **Given** một khung giờ vừa được hủy lịch hoặc mở lại nhưng **danh sách chờ trống** (không có bệnh nhân nào đang chờ phù hợp), **When** hệ thống kiểm tra danh sách chờ, **Then** hệ thống không tạo đề xuất nào, khung giờ trở về trạng thái khả dụng công khai như hành vi hiện có của MedBook và ghi nhận/thông báo cho nhân viên biết slot đang trống.
3. **Given** bệnh nhân A đang giữ một đề xuất với thời hạn `X` phút và không phản hồi cho đến khi **hết hạn**, **When** thời hạn `X` phút trôi qua, **Then** đề xuất của bệnh nhân A tự động chuyển sang trạng thái hết hạn, hệ thống gửi thông báo hết hạn cho bệnh nhân A và tự động gửi đề xuất mới cho bệnh nhân B phù hợp kế tiếp trong danh sách chờ.
4. **Given** có N bệnh nhân phù hợp trong danh sách chờ cho một slot vừa trống, **When** **tất cả bệnh nhân** được đề xuất lần lượt từ chối hoặc để hết hạn mà không ai chấp nhận, **Then** vòng điều phối cho slot đó kết thúc, slot trở về trạng thái khả dụng công khai để mọi bệnh nhân đặt bình thường, và hệ thống gửi thông báo cho nhân viên biết danh sách chờ không có người nhận.
5. **Given** bệnh nhân A đứng đầu danh sách chờ theo mức ưu tiên nhưng đã có một lịch hẹn khác trùng khung giờ (hoặc xung đột theo quy tắc **xung đột lịch**), **When** hệ thống xét ứng viên hoặc khi bệnh nhân A thao tác chấp nhận đề xuất, **Then** bệnh nhân A không thể nhận trùng lịch và hệ thống tự động bỏ qua/từ chối nhận và chuyển cơ hội sang bệnh nhân phù hợp kế tiếp.
6. **Given** **hai người cùng nhận đồng thời** một khung giờ (hai bệnh nhân cùng bấm Chấp nhận hoặc một bệnh nhân chấp nhận đề xuất cùng lúc với một bệnh nhân khác đặt trực tiếp khung giờ đó), **When** cả hai yêu cầu gửi tới hệ thống tại cùng một thời điểm, **Then** chỉ duy nhất một yêu cầu thành công tạo lịch hẹn; yêu cầu còn lại bị từ chối an toàn với thông báo tiếng Việt rõ ràng rằng khung giờ không còn khả dụng, không phát sinh hai lịch hẹn hoạt động trên cùng một slot.

---

### User Story 3 - Nhân viên quản lý danh sách chờ, mức ưu tiên y tế và theo dõi điều phối (Priority: P2)

Nhân viên điều phối có thể xem toàn bộ danh sách chờ theo chuyên khoa, bác sĩ, mức ưu tiên và trạng thái; hỗ trợ thêm bệnh nhân vào danh sách chờ hoặc điều chỉnh mức ưu tiên y tế cho bệnh nhân khi có chỉ định chuyên môn; theo dõi đề xuất nào đang chờ phản hồi và chủ động can thiệp (ví dụ hủy yêu cầu chờ không hợp lệ) khi cần.

**Why this priority**: Trong thực tế phòng khám, nhân viên cần kiểm soát được thứ tự ưu tiên y tế (không thể để bệnh nhân tự khai khống mức khẩn cấp nếu không có kiểm duyệt) và nắm được tình trạng lấp slot tự động.

**Independent Test**: Có thể kiểm thử độc lập bằng tài khoản nhân viên: xem danh sách chờ có bộ lọc, cập nhật mức ưu tiên y tế của một yêu cầu chờ, kiểm tra danh sách đề xuất đang hoạt động và hủy một yêu cầu chờ.

**Acceptance Scenarios**:

1. **Given** nhân viên đang đăng nhập, **When** nhân viên mở màn hình quản lý danh sách chờ và lọc theo chuyên khoa, bác sĩ hoặc trạng thái, **Then** hệ thống hiển thị danh sách yêu cầu chờ khớp bộ lọc kèm thông tin bệnh nhân, mức ưu tiên y tế, thời điểm bắt đầu chờ và trạng thái hiện tại.
2. **Given** nhân viên cần điều chỉnh mức ưu tiên y tế cho một bệnh nhân đang chờ (ví dụ từ bình thường lên khẩn cấp), **When** nhân viên cập nhật mức ưu tiên y tế cho yêu cầu chờ đó, **Then** hệ thống lưu mức ưu tiên mới (kèm dấu vết người cập nhật/thời gian) để áp dụng cho các lượt chọn ứng viên tiếp theo.
3. **Given** một bệnh nhân gọi điện nhờ đăng ký chờ trực tiếp tại quầy, **When** nhân viên tạo yêu cầu danh sách chờ cho bệnh nhân đó với chuyên khoa/bác sĩ và mức ưu tiên tương ứng, **Then** yêu cầu chờ được tạo và tham gia vào hàng đợi tự động giống như yêu cầu do bệnh nhân tự tạo.
4. **Given** bệnh nhân cố gắng gọi chức năng quản lý danh sách chờ của nhân viên (như xem danh sách chờ của bệnh nhân khác, đổi mức ưu tiên y tế hoặc hủy yêu cầu chờ của người khác), **When** yêu cầu được gửi lên hệ thống, **Then** hệ thống từ chối với lỗi không đủ quyền.

---

### User Story 4 - Thông báo đầy đủ cho bệnh nhân và nhân viên (Priority: P3)

Hệ thống gửi thông báo trong ứng dụng kịp thời cho bệnh nhân và nhân viên ở mọi mốc quan trọng của quy trình danh sách chờ (có đề xuất mới, chấp nhận thành công, hết hạn, danh sách chờ không có người nhận/slot được lấp đầy tự động), đồng thời cho phép người dùng xem và đánh dấu đã đọc thông báo.

**Why this priority**: Thông báo giúp hai vai trò nắm bắt trạng thái kịp thời ngay trong MedBook mà không cần nhân viên gọi điện thủ công, hoàn thiện vòng khép kín của tính năng.

**Independent Test**: Có thể kiểm thử độc lập bằng cách kích hoạt các sự kiện điều phối (gửi đề xuất, chấp nhận, hết hạn, hết ứng viên) và kiểm tra danh sách thông báo của từng tài khoản liên quan, cũng như thao tác đánh dấu đã đọc.

**Acceptance Scenarios**:

1. **Given** hệ thống gửi một đề xuất khung giờ trống cho bệnh nhân, **When** bệnh nhân mở trang cá nhân hoặc hộp thông báo, **Then** bệnh nhân thấy thông báo chứa thông tin bác sĩ, chuyên khoa, ngày giờ khám và thời hạn phản hồi, và có thể đánh dấu đã đọc.
2. **Given** một khung giờ trống vừa được lấp đầy từ danh sách chờ hoặc kết thúc vòng đề xuất mà không có ai nhận, **When** nhân viên kiểm tra mục thông báo, **Then** nhân viên thấy thông báo nêu rõ kết quả điều phối của khung giờ đó (đã giao cho bệnh nhân nào hoặc đã trả về công khai vì không có người nhận).

---

### Edge Cases

- **Danh sách chờ trống**: Khi hủy lịch hoặc mở lại slot mà không có yêu cầu chờ nào khớp chuyên khoa/bác sĩ, slot chuyển thẳng về trạng thái khả dụng công khai và nhân viên được thông báo slot trống chưa có người chờ.
- **Tất cả từ chối hoặc hết hạn**: Khi mọi ứng viên phù hợp đều từ chối hoặc quá hạn phản hồi, vòng điều phối kết thúc, slot trở về trạng thái khả dụng công khai và nhân viên nhận thông báo.
- **Hết hạn phản hồi**: Đề xuất quá `X` phút mà bệnh nhân chưa phản hồi bị đóng ở trạng thái hết hạn; thao tác chấp nhận muộn sau thời điểm hết hạn phải bị từ chối bằng thông báo tiếng Việt rõ ràng.
- **Xung đột lịch**: Bệnh nhân có lịch hẹn khác trùng khung giờ (hoặc đang giữ đề xuất khác trùng giờ) được xử lý nhất quán để không tạo hai lịch hẹn trùng thời gian.
- **Hai người cùng nhận đồng thời**: Hai yêu cầu chấp nhận đề xuất (hoặc chấp nhận đề xuất và đặt lịch trực tiếp) đến cùng lúc trên cùng một slot phải đảm bảo tối đa một lịch hẹn hoạt động; người còn lại nhận lỗi xung đột rõ ràng.
- **Nhân viên chặn lại slot khi đang có đề xuất**: Nếu nhân viên chủ động chặn (`booked`) khung giờ trong lúc đang có đề xuất chờ phản hồi, đề xuất đang mở phải bị thu hồi/hủy hiệu lực và bệnh nhân nhận thông báo slot không còn khả dụng.
- **Slot đã qua thời điểm khám hoặc sát giờ (< 30 phút)**: Không gửi đề xuất từ danh sách chờ cho slot có thời điểm bắt đầu đã qua hoặc còn dưới 30 phút so với thời điểm hiện tại.
- **Slot mới tạo hoặc dữ liệu seed**: Việc tạo slot mới hoặc nạp dữ liệu seed ban đầu không tự động kích hoạt điều phối danh sách chờ; chỉ hủy lịch hoặc mở lại slot mới kích hoạt.
- **Từ chối hoặc hết hạn lặp lại trên cùng slot**: Bệnh nhân đã từ chối (`declined`) hoặc để hết hạn (`expired`) một đề xuất cho một slot sẽ không được hệ thống đề xuất lại chính slot đó trong các lượt chuyển tiếp sau.
- **Bảo toàn hành vi hiện có**: Các thao tác đặt lịch trực tiếp, xác nhận lịch, hủy lịch và sửa slot hiện có tiếp tục giữ nguyên hợp đồng đầu vào/đầu ra; toàn bộ 14 ca kiểm thử tích hợp hiện có phải tiếp tục đạt.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 (WL-BR-01 — Đăng ký danh sách chờ)**: Hệ thống PHẢI cho phép bệnh nhân tự đăng ký (và nhân viên đăng ký hộ bệnh nhân) vào danh sách chờ với thông tin tối thiểu: chuyên khoa (hoặc bác sĩ cụ thể thuộc chuyên khoa), hình thức khám mong muốn (`in_person` hoặc `online`), và tùy chọn khoảng ngày mong muốn (`desired_date_from`, `desired_date_to`) *(Nguồn quyết định: Spec Requirement / Human, 2026-11-25)*.
- **FR-002 (WL-BR-02 — Kiểm soát mức ưu tiên y tế)**: Hệ thống PHẢI hỗ trợ 3 mức ưu tiên y tế theo thứ tự `urgent > high > normal`; bệnh nhân tự đăng ký mặc định ở mức `normal` (nếu bệnh nhân cố gửi mức khác `normal` phải từ chối `403`), chỉ nhân viên mới được phép gán mức ưu tiên (`urgent`/`high`/`normal`) khi thêm bệnh nhân vào danh sách chờ hoặc nâng/hạ mức ưu tiên kèm lý do *(Nguồn quyết định: Human, 2026-11-25)*.
- **FR-003 (WL-BR-03 — Kích hoạt điều phối khi slot khả dụng, lead time & múi giờ)**: Hệ thống CHỈ kích hoạt quy trình tìm kiếm ứng viên trong danh sách chờ khi một slot chuyển về `available` do **hủy lịch** hoặc **nhân viên mở lại slot**, với điều kiện thời điểm bắt đầu của slot còn tối thiểu **30 phút** tính từ hiện tại (so sánh theo múi giờ phòng khám `APP_TIMEZONE`, mặc định `Asia/Ho_Chi_Minh` / `UTC+7`, áp dụng cho cả lượt phát hành đầu tiên và các lượt chuyển tiếp sau). Việc tạo slot mới hoặc nạp dữ liệu seed KHÔNG kích hoạt danh sách chờ *(Nguồn quyết định: Human, 2026-11-25; cập nhật quy ước múi giờ 2026-11-26)*.
- **FR-004 (WL-BR-04 — Điều kiện phù hợp và thứ tự xếp hạng ứng viên)**: Hệ thống PHẢI lọc các yêu cầu chờ đang ở trạng thái **`waiting`** (không xét yêu cầu đang `offered` cho slot khác) có cùng chuyên khoa với slot, đúng bác sĩ nếu bệnh nhân chọn bác sĩ cụ thể, và khớp khoảng ngày mong muốn (`slot.date >= desired_date_from` nếu có và `slot.date <= desired_date_to` nếu có; không lọc `preferred_type` vì `slots` dùng chung cho cả `in_person` và `online`), đồng thời loại trừ bệnh nhân đã từng `declined` hoặc `expired` trên chính `slot` đó. Thứ tự xếp hạng ứng viên xác định: **(1) Mức ưu tiên y tế giảm dần (`urgent > high > normal`)** → **(2) Thời gian vào danh sách chờ tăng dần (`created_at ASC`)** → **(3) `id` yêu cầu chờ tăng dần (`id ASC`)** (không chọn ngẫu nhiên, không FIFO thuần, không ưu tiên đúng bác sĩ trước chuyên khoa) *(Nguồn quyết định: Human, 2026-11-25; cập nhật điều kiện lọc 2026-11-26)*.
- **FR-005 (WL-BR-05 — Gửi đề xuất và thời hạn phản hồi X phút)**: Khi chọn được ứng viên đứng đầu, hệ thống PHẢI tạo một đề xuất khung giờ với thời hạn phản hồi là `X` phút (mặc định **`15` phút**, cấu hình qua biến môi trường `OFFER_TTL_MINUTES`, không cấu hình qua UI quản trị trong phạm vi này) *(Nguồn quyết định: Human, 2026-11-25)*, đồng thời gửi thông báo trong ứng dụng cho bệnh nhân được đề xuất.
- **FR-006 (WL-BR-06 — Bảo vệ slot trong thời gian chờ phản hồi)**: Trong khoảng thời gian `X` phút một đề xuất đang chờ bệnh nhân phản hồi, slot đó PHẢI được **tạm giữ riêng cho bệnh nhân đang nhận đề xuất** (ẩn khỏi danh sách đặt công khai và khóa không cho người ngoài đặt trực tiếp). Nếu đề xuất hết hạn hoặc bệnh nhân từ chối, slot tiếp tục giữ riêng và chuyển đề xuất sang bệnh nhân phù hợp kế tiếp trong danh sách chờ; **chỉ khi danh sách chờ không còn ứng viên phù hợp nào** thì slot mới giữ trạng thái `available` công khai bình thường *(Nguồn quyết định: Product Owner / Human, 2026-11-25)*.
- **FR-007 (WL-BR-07 — Bệnh nhân phản hồi đề xuất & thu hồi `revoked`)**: Hệ thống PHẢI cho phép đúng bệnh nhân nhận đề xuất thao tác **Chấp nhận** (khi đề xuất còn ở trạng thái `pending` và `expires_at > now()`) để tạo lịch hẹn ở trạng thái chờ xác nhận (`booked` với `type = preferred_type`), đánh dấu hoàn tất yêu cầu chờ (`fulfilled`) và gửi thông báo cho cả bệnh nhân và nhân viên; hoặc thao tác **Từ chối** để đóng đề xuất hiện tại (`declined`), trả yêu cầu chờ về `waiting`, đánh dấu bệnh nhân không được đề xuất lại đúng slot đó và chuyển ngay sang ứng viên kế tiếp. Nếu nhân viên chặn lại slot (`booked`) hoặc yêu cầu chờ bị hủy trong lúc đề xuất đang `pending`, đề xuất PHẢI chuyển sang **`revoked`** và thông báo cho bệnh nhân (nếu do hủy yêu cầu chờ và slot vẫn `available`, tiếp tục điều phối cho ứng viên kế tiếp) *(Nguồn quyết định: Human, 2026-11-25; bổ sung luồng `revoked` 2026-11-26)*.
- **FR-008 (WL-BR-08 — Tự động chuyển tiếp khi hết hạn qua sweeper)**: Khi đề xuất vượt quá `X` phút mà bệnh nhân chưa phản hồi, cơ chế quét định kỳ (sweeper) PHẢI tự động chuyển đề xuất đó sang trạng thái hết hạn (`expired`), trả yêu cầu chờ về `waiting`, thông báo cho bệnh nhân vừa hết hạn, và chọn bệnh nhân phù hợp kế tiếp (bỏ qua bệnh nhân vừa hết hạn trên đúng slot này) để gửi đề xuất mới *(Nguồn quyết định: Human, 2026-11-25)*.
- **FR-009 (WL-BR-09 — Kết thúc khi danh sách chờ trống hoặc tất cả từ chối/hết hạn)**: Khi không còn ứng viên phù hợp nào trong danh sách chờ (trống từ đầu hoặc tất cả đã từ chối/hết hạn), hệ thống PHẢI kết thúc vòng điều phối, đảm bảo slot ở trạng thái khả dụng công khai và gửi thông báo kết quả cho nhân viên *(Nguồn quyết định: Spec Requirement / Human, 2026-11-25)*.
- **FR-010 (WL-BR-10 — Xử lý xung đột lịch)**: Hệ thống PHẢI phát hiện xung đột lịch khi bệnh nhân đã có lịch hẹn hoạt động (`booked` hoặc `confirmed`) hoặc đang giữ một đề xuất `pending` khác trùng khung giờ (cùng ngày và giao khoảng thời gian) với slot được đề xuất. Hệ thống tự động loại trừ ứng viên đang có lịch/đề xuất trùng khi chọn người nhận đề xuất và đồng thời kiểm tra lại ở bước chấp nhận đề xuất (phòng trường hợp bệnh nhân vừa đặt lịch trùng trước khi bấm Chấp nhận) để không bao giờ tạo ra hai lịch hẹn trùng giờ cho cùng một bệnh nhân *(Nguồn quyết định: Spec Requirement / Human, 2026-11-25)*.
- **FR-011 (WL-BR-11 — An toàn tranh chấp đồng thời)**: Mọi thao tác chấp nhận đề xuất hoặc chuyển trạng thái slot liên quan đến danh sách chờ PHẢI thực hiện trong giao dịch an toàn (`FOR UPDATE` / `UNIQUE INDEX`), đảm bảo tại mọi thời điểm chỉ có tối đa một lịch hẹn hoạt động và tối đa một đề xuất `pending` trên một slot; khi hai yêu cầu đến đồng thời, chỉ một yêu cầu thành công, yêu cầu còn lại nhận thông báo lỗi bằng tiếng Việt rõ ràng *(Nguồn quyết định: Constitution V / Human, 2026-11-25)*.
- **FR-012 (WL-BR-12 — Phân quyền và kiểm tra quyền sở hữu)**: Chỉ bệnh nhân sở hữu yêu cầu chờ/đề xuất/thông báo mới được xem, hủy yêu cầu chờ, đánh dấu đã đọc thông báo hoặc chấp nhận/từ chối đề xuất của chính mình; nhân viên được xem toàn bộ danh sách chờ, tạo hộ, cập nhật mức ưu tiên và hủy yêu cầu chờ. Mọi kiểm tra quyền sở hữu PHẢI thực thi ở tầng nghiệp vụ (service) *(Nguồn quyết định: Constitution Technical / Human, 2026-11-25)*.
- **FR-013 (WL-BR-13 — Hệ thống thông báo trong ứng dụng)**: Hệ thống PHẢI lưu trữ và cung cấp thông báo trong ứng dụng (bệnh nhân polling `GET /api/my-offers` và hộp thông báo riêng cho từng người dùng; không gửi SMS/email) cho các sự kiện: nhận đề xuất mới, chấp nhận/đặt lịch thành công, đề xuất hết hạn/bị thu hồi, slot lấp đầy tự động, và danh sách chờ không có người nhận; đồng thời hỗ trợ đánh dấu thông báo đã đọc *(Nguồn quyết định: Human, 2026-11-25)*.
- **FR-014 (WL-BR-14 — Bảo toàn hành vi hiện có của MedBook)**: Việc tích hợp danh sách chờ KHÔNG ĐƯỢC làm thay đổi cấu trúc request/response/mã lỗi của 16 endpoint hiện có và PHẢI giữ toàn bộ 14 ca kiểm thử tích hợp hiện có đạt 100% *(Nguồn quyết định: Constitution I / Human, 2026-11-25)*.

### Key Entities

- **WaitingListEntry (Yêu cầu danh sách chờ)**: Đại diện cho nhu cầu khám đang chờ của một bệnh nhân. Thuộc tính chính: mã yêu cầu, bệnh nhân, chuyên khoa mục tiêu, bác sĩ ưu tiên (tùy chọn), hình thức khám mong muốn (`in_person` / `online`), khoảng ngày mong muốn (`desired_date_from`, `desired_date_to`), mức ưu tiên y tế, thời điểm đăng ký chờ, ghi chú/lý do ưu tiên, trạng thái (`waiting`, `offered`, `fulfilled`, `cancelled`).
- **SlotOffer (Đề xuất khung giờ)**: Đại diện cho một lời mời đặt khung giờ cụ thể gửi tới một yêu cầu chờ trong vòng điều phối. Thuộc tính chính: mã đề xuất, khung giờ (`slot`), yêu cầu chờ, bệnh nhân nhận đề xuất, thời điểm gửi, thời điểm hết hạn (`expires_at`), thời điểm phản hồi, trạng thái (`pending`, `accepted`, `declined`, `expired`, `revoked`).
- **Notification (Thông báo)**: Thông điệp gửi tới tài khoản người dùng (bệnh nhân hoặc nhân viên) về biến động của danh sách chờ và đề xuất. Thuộc tính chính: mã thông báo, người nhận, loại sự kiện, tiêu đề, nội dung tiếng Việt rõ ràng, thực thể liên quan (slot/đề xuất/lịch hẹn), trạng thái đã đọc/chưa đọc, thời điểm tạo.
- **Các thực thể hiện có liên quan (giữ nguyên hợp đồng)**: `Patient`, `Doctor`, `Specialization`, `Slot`, `Appointment`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% trường hợp hủy lịch hoặc mở lại slot trong giờ tương lai có ứng viên phù hợp đều tự động phát hành đề xuất đầu tiên trong vòng dưới 3 giây mà không cần nhân viên gọi điện/nhắn tin thủ công.
- **SC-002**: 100% đề xuất không được phản hồi sau thời hạn `X` phút được chuyển sang trạng thái hết hạn và luân chuyển sang ứng viên phù hợp kế tiếp (hoặc trả slot về công khai nếu hết ứng viên) một cách chính xác, không bỏ sót slot.
- **SC-003**: 0% trường hợp tạo trùng lịch hẹn hoạt động trên cùng một slot khi có từ 2 người trở lên thao tác nhận/đặt slot đồng thời.
- **SC-004**: 100% thông báo cho bệnh nhân và nhân viên được ghi nhận đầy đủ ở các mốc sự kiện chính (nhận đề xuất, chấp nhận, hết hạn, không có người nhận) với thông điệp tiếng Việt dễ hiểu, không lộ thông tin kỹ thuật.
- **SC-005**: 100% (14/14) ca kiểm thử tích hợp hiện có của MedBook tiếp tục vượt qua không có hồi quy sau khi tích hợp tính năng danh sách chờ.

## Assumptions

- **Kênh thông báo**: Trong phạm vi MedBook hiện tại (không thêm dịch vụ SMS/Email ngoài và tuân thủ ràng buộc chỉ dùng runtime `express` và `pg`), thông báo được thực hiện qua hộp thông báo trong ứng dụng (in-app notification) cho cả bệnh nhân và nhân viên.
- **Vai trò người dùng**: Chỉ có hai vai trò đăng nhập là `patient` và `staff` như hiện trạng MedBook; bác sĩ không có tài khoản đăng nhập và không tham gia thao tác trên hệ thống.
- **Thao tác sau khi chấp nhận đề xuất**: Khi bệnh nhân chấp nhận đề xuất, lịch hẹn mới tạo ra tuân theo vòng đời hiện có của MedBook (bắt đầu ở trạng thái `booked` chờ nhân viên xác nhận hoặc theo quy trình xác nhận chuẩn hiện tại).
- **Trạng thái yêu cầu chờ sau khi từ chối hoặc hết hạn**: Khi bệnh nhân từ chối đề xuất cho một slot, yêu cầu chờ vẫn giữ vị trí trong danh sách chờ cho các slot khác nhưng bệnh nhân đó sẽ không được đề xuất lại đúng slot vừa từ chối.
- **Quy tắc dữ liệu và kiến trúc**: Toàn bộ quy tắc nghiệp vụ sẽ được gắn mã ổn định (`WL-BR-*`) và triển khai tuân thủ phân lớp `route → service → repository` cùng SQL thuần tham số hóa theo Constitution của MedBook.
