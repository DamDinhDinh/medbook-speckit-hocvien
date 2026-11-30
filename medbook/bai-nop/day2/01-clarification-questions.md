# Làm rõ yêu cầu — Quản lý linh hoạt danh sách chờ (Waiting List)

> **Nguồn đầu vào:** `context/yeu-cau-chuc-nang-moi.md` (mục *Yêu cầu mới*)  
> **Trạng thái:** `[CẦN XÁC NHẬN]` — Tài liệu chỉ liệt kê điểm mơ hồ, thiếu sót, edge case và câu hỏi gửi stakeholder; chưa chốt bất kỳ quy tắc nghiệp vụ nào.

---

## 1. Điều gì còn mơ hồ

1. **"Khi một slot khám trở nên khả dụng"**: Không rõ nguồn kích hoạt gồm những sự kiện nào — chỉ khi bệnh nhân/nhân viên hủy lịch hẹn làm slot trống lại, hay bao gồm cả khi nhân viên tạo mới một slot, mở lại slot từng bị khóa/tạm ngưng, hoặc đổi giờ slot?
2. **"Bệnh nhân phù hợp nhất" & trọng số 3 tiêu chí**: Có 3 tiêu chí (*mức độ ưu tiên y tế*, *thời gian chờ*, *sự phù hợp chuyên khoa / bác sĩ*), nhưng chưa rõ thứ tự ưu tiên tuyệt đối (lexicographic) hay chấm điểm tổng hợp (weighted score), cũng như xử lý hòa điểm (tie-breaker) ra sao.
3. **"Mức độ ưu tiên y tế"**: Chưa rõ có bao nhiêu mức (2, 3, 4 mức?), tên gọi/ngưỡng từng mức, và ai có quyền gán/thay đổi mức này (bác sĩ, điều dưỡng/nhân viên tiếp nhận, hay bệnh nhân tự khai).
4. **"Sự phù hợp chuyên khoa / bác sĩ"**: Khi đăng ký danh sách chờ, bệnh nhân chọn **bác sĩ cụ thể**, chọn **chuyên khoa**, hay cả hai? Nếu bệnh nhân chờ bác sĩ A nhưng bác sĩ B cùng chuyên khoa trống slot thì có được đề xuất không?
5. **"Phản hồi trong X phút"**: Giá trị `X` chưa xác định. Ngoài ra, chưa rõ `X` là cố định toàn hệ thống hay phụ thuộc khoảng thời gian còn lại tới giờ khám (ví dụ slot còn 20 phút nữa bắt đầu thì không thể chờ 30 phút).
6. **"Chuyển sang bệnh nhân tiếp theo"**: Giới hạn chuyển tiếp tối đa bao nhiêu lần cho một slot, và khi slot chỉ còn sát giờ khám (cutoff time) thì hệ thống dừng đề xuất hay vẫn gửi?
7. **"Xử lý xung đột lịch"**: Chưa rõ "xung đột" chỉ tính trường hợp bệnh nhân đã có lịch hẹn trùng giờ ở hệ thống, hay tính cả trường hợp slot được đề xuất bị bệnh nhân khác đặt trực tiếp trong lúc hệ thống đang giữ chỗ chờ phản hồi.
8. **"Thông báo đầy đủ cho tất cả các bên"**: Chưa xác định "tất cả các bên" gồm những ai (bệnh nhân được đề xuất, bệnh nhân bị từ chối/hết hạn, bác sĩ, nhân viên y tế?) và gửi qua kênh nào (chỉ hiển thị in-app/polling trên web, email, SMS, hay thông báo nội bộ).

---

## 2. Điều gì còn thiếu

1. **Vòng đời đăng ký danh sách chờ (Waiting List Entry Lifecycle)**: Chưa có quy định về cách bệnh nhân vào danh sách chờ (tự đăng ký trên web hay nhân viên thêm hộ), thông tin bắt buộc khi đăng ký (chuyên khoa, bác sĩ, khoảng ngày/giờ mong muốn, hình thức khám trực tiếp/online), và khả năng bệnh nhân tự hủy/rút khỏi danh sách chờ.
2. **Trạng thái giữ chỗ của slot (Slot Hold / Reservation State)**: Thiếu cơ chế khóa tạm slot trong lúc chờ bệnh nhân phản hồi `X` phút. Nếu không giữ chỗ, người ngoài có thể đặt mất slot qua luồng đặt lịch thường; nếu giữ chỗ, cần trạng thái rõ ràng để không phá hợp đồng 16 API cũ.
3. **Quyền hạn và thao tác của từng vai trò**: Chưa có đặc tả màn hình/API cho bệnh nhân (xem danh sách chờ của mình, chấp nhận/từ chối đề xuất, rút khỏi hàng chờ) và cho nhân viên/bác sĩ (xem hàng chờ, gán mức ưu tiên y tế, can thiệp thủ công khi không có người nhận).
4. **Hành vi sau khi bệnh nhân từ chối hoặc hết hạn phản hồi**: Chưa rõ bệnh nhân bị loại khỏi danh sách chờ luôn, giữ nguyên vị trí cũ, hay bị đẩy xuống cuối hàng chờ (và tối đa bị bỏ qua bao nhiêu lần).
5. **Xử lý khi danh sách chờ trống hoặc tất cả đều từ chối/hết hạn**: Chưa rõ slot sẽ tự động mở lại cho công chúng đặt bình thường hay chuyển sang trạng thái chờ nhân viên xử lý.
6. **Quy tắc về hình thức khám (`trực tiếp` vs `online`)**: MedBook hỗ trợ đặt lịch trực tiếp hoặc online; yêu cầu mới chưa đề cập tiêu chí khớp hình thức khám khi ghép slot với danh sách chờ.
7. **Giới hạn số lượt chờ của một bệnh nhân**: Chưa rõ một bệnh nhân có được đăng ký chờ nhiều bác sĩ/nhiều khung giờ cùng lúc hay chỉ giới hạn một yêu cầu đang hoạt động.
8. **Audit / truy vết đề xuất**: Chưa có yêu cầu lưu lịch sử ai đã được đề xuất, lúc nào, phản hồi gì, hết hạn lúc nào để nhân viên tra cứu khi có khiếu nại.

---

## 3. Edge case chưa được đề cập

1. **Hai hoặc nhiều slot trống cùng lúc**: Nếu có 2 slot khả dụng đồng thời (ví dụ 2 lịch bị hủy cùng lúc hoặc cùng bác sĩ), hệ thống có gửi cùng 1 bệnh nhân cho cả 2 slot không, hay phân bổ 1-1 để tránh một bệnh nhân nhận nhiều đề xuất chồng chéo?
2. **Bệnh nhân có lịch hẹn khác trùng giờ với slot trống**: Hệ thống bỏ qua bệnh nhân đó ngay ở bước chọn ứng viên, hay vẫn đề xuất và yêu cầu bệnh nhân chọn hủy lịch cũ để nhận slot mới?
3. **Bệnh nhân đang có một đề xuất khác chưa phản hồi**: Khi bệnh nhân A đang trong thời gian `X` phút cân nhắc slot 1, slot 2 trống ra thì hệ thống có bỏ qua A để không gửi 2 đề xuất song song cho cùng một người không?
4. **Slot sắp diễn ra quá sát giờ khám**: Một lịch bị hủy chỉ 5–10 phút trước giờ khám; nếu `X = 15` phút thì việc giữ chỗ chờ phản hồi sẽ làm trôi qua luôn giờ khám. Cần ngưỡng thời gian tối thiểu trước giờ khám (cutoff) để không kích hoạt hàng chờ.
5. **Nhân viên xóa/khóa/đổi giờ slot trong khi đang chờ bệnh nhân phản hồi**: Nếu bác sĩ nghỉ đột xuất hoặc nhân viên chỉnh sửa slot khi đang trong cửa sổ `X` phút, đề xuất đang mở phải tự động hủy và thông báo thế nào?
6. **Bệnh nhân phản hồi đúng ranh giới hết hạn (race condition)**: Bệnh nhân bấm "Chấp nhận" đúng lúc job hết hạn vừa chạy và chuyển đề xuất sang người kế tiếp — hệ thống phải đảm bảo chỉ một người nhận được slot nhờ giao dịch + khóa dòng + ràng buộc duy nhất ở DB.
7. **Bệnh nhân bị hủy lịch hoặc tự hủy lịch nhiều lần liên tiếp**: Nếu bệnh nhân mới hủy lịch ở chính slot đó, họ có thể nằm sẵn trong danh sách chờ để nhận lại slot hoặc nhận slot khác ngay không?
8. **Không có bệnh nhân phù hợp hoặc tất cả ứng viên đều xung đột lịch**: Hệ thống kết thúc vòng lặp chuyển tiếp thế nào để không lặp vô hạn?

---

## 4. Câu hỏi clarification gửi Stakeholder

### Câu 1: Thời hạn phản hồi `X` phút và ngưỡng sát giờ khám
- **Câu hỏi:** Thời hạn phản hồi `X` phút là bao nhiêu phút? Nếu slot trống chỉ còn ít hơn `X` phút (hoặc dưới một ngưỡng tối thiểu trước giờ khám, ví dụ 30 phút), hệ thống có ngừng gửi đề xuất tự động và mở công khai / báo nhân viên không?
- **Lý do quan trọng:** Quyết định trực tiếp cấu hình timer/expiration, trải nghiệm bệnh nhân và tránh tình trạng slot bị giữ chỗ cho tới sát giờ khám mà không ai kịp đến.
- **Ai nên trả lời:** Quản lý vận hành phòng khám / Product Owner.
- **Phương án mặc định đề xuất:** `X = 15` phút; không kích hoạt hàng chờ tự động nếu thời gian từ lúc trống đến giờ bắt đầu slot nhỏ hơn `30` phút (chuyển thẳng sang trạng thái mở đặt lịch công khai).

### Câu 2: Định nghĩa và thẩm quyền gán "mức độ ưu tiên y tế"
- **Câu hỏi:** "Mức độ ưu tiên y tế" gồm mấy mức (tên gọi cụ thể), tiêu chí phân loại là gì, và ai có quyền gán/thay đổi mức ưu tiên này (bác sĩ, nhân viên tiếp nhận, hay bệnh nhân tự chọn)?
- **Lý do quan trọng:** Nếu để bệnh nhân tự chọn, mọi người sẽ chọn mức cao nhất làm mất tác dụng ưu tiên; đồng thời ảnh hưởng trực tiếp tới schema DB, quyền API và kiểm tra quyền sở hữu.
- **Ai nên trả lời:** Đại diện chuyên môn y tế (Bác sĩ trưởng khoa / Điều dưỡng trưởng).
- **Phương án mặc định đề xuất:** 3 mức (`normal` - Bình thường, `high` - Ưu tiên, `urgent` - Khẩn cấp); mặc định `normal` khi bệnh nhân tự đăng ký, chỉ nhân viên/bác sĩ mới có quyền nâng lên `high` hoặc `urgent`.

### Câu 3: Thứ tự và công thức chọn "bệnh nhân phù hợp nhất"
- **Câu hỏi:** Khi xếp hạng ứng viên trong danh sách chờ, 3 tiêu chí (*mức độ ưu tiên y tế*, *thời gian chờ*, *sự phù hợp chuyên khoa / bác sĩ*) được ưu tiên theo thứ tự nào, và nếu hai bệnh nhân bằng nhau về mọi tiêu chí thì phân xử thế nào?
- **Lý do quan trọng:** Đây là quy tắc nghiệp vụ cốt lõi quyết định tính công bằng và khả năng kiểm thử xác định (deterministic) của thuật toán chọn ứng viên.
- **Ai nên trả lời:** Product Owner & Đại diện chuyên môn y tế.
- **Phương án mặc định đề xuất:** Lọc ứng viên khớp chuyên khoa (và bác sĩ nếu bệnh nhân chỉ định cứng) trước; sau đó sắp xếp theo thứ tự ưu tiên tuyệt đối: (1) Mức độ ưu tiên y tế cao hơn, (2) Khớp đúng bác sĩ mong muốn trước khớp cùng chuyên khoa, (3) Thời gian vào hàng chờ sớm hơn (`created_at ASC`), (4) `id ASC` làm tie-breaker cuối.

### Câu 4: Sự kiện nào kích hoạt quy trình danh sách chờ?
- **Câu hỏi:** Ngoài trường hợp bệnh nhân/nhân viên hủy lịch hẹn, việc nhân viên **tạo mới slot** hoặc **mở lại slot từng đóng** có kích hoạt tự động đề xuất cho danh sách chờ không?
- **Lý do quan trọng:** Ảnh hưởng đến hành vi các endpoint quản lý slot hiện có và tránh việc nhân viên vừa tạo slot cho một mục đích cụ thể lại bị hệ thống tự động gán cho người trong hàng chờ.
- **Ai nên trả lời:** Product Owner / Quản lý vận hành phòng khám.
- **Phương án mặc định đề xuất:** Chỉ kích hoạt tự động khi một lịch hẹn bị hủy (`cancelled`) làm slot chuyển từ đã đặt sang trống (hoặc nhân viên bấm nút kích hoạt thủ công trên slot mới tạo).

### Câu 5: Xử lý khi bệnh nhân có lịch hẹn trùng giờ
- **Câu hỏi:** Nếu ứng viên phù hợp nhất trong danh sách chờ đã có một lịch hẹn khác trùng khung giờ với slot vừa trống, hệ thống nên bỏ qua ứng viên này ngay từ bước chọn, hay vẫn gửi đề xuất để bệnh nhân chọn hủy lịch cũ?
- **Lý do quan trọng:** Liên quan trực tiếp tới quy tắc toàn vẹn lịch khám (một bệnh nhân không thể khám 2 nơi cùng lúc) và độ phức tạp giao dịch khi chấp nhận đề xuất.
- **Ai nên trả lời:** Product Owner.
- **Phương án mặc định đề xuất:** Loại ngay ứng viên có lịch hẹn đang hoạt động trùng khung giờ ở bước chọn ứng viên (giữ nguyên bản ghi hàng chờ của họ cho các khung giờ khác không trùng).

### Câu 6: Hành vi khi bệnh nhân từ chối hoặc không phản hồi
- **Câu hỏi:** Khi bệnh nhân bấm "Từ chối" hoặc quá `X` phút không phản hồi, bản ghi chờ của họ bị đánh dấu kết thúc (rời hàng chờ), giữ nguyên vị trí cho slot khác, hay bị đẩy xuống cuối hàng chờ? Có giới hạn số lần được đề xuất không?
- **Lý do quan trọng:** Quyết định trải nghiệm bệnh nhân (tránh bị làm phiền nhiều lần nếu đã từ chối, hoặc tránh mất lượt oan nếu lỡ hết hạn).
- **Ai nên trả lời:** Product Owner / Quản lý vận hành.
- **Phương án mặc định đề xuất:** Từ chối hoặc hết hạn sẽ đánh dấu đề xuất đó thất bại và bệnh nhân bị loại khỏi hàng chờ của yêu cầu đó (nếu muốn chờ tiếp phải đăng ký lại hoặc có lựa chọn "giữ tôi trong hàng chờ" tối đa 1 lần — cần xác nhận).

### Câu 7: Kênh thông báo cho các bên liên quan
- **Câu hỏi:** Trong phạm vi hệ thống MedBook hiện tại (chỉ dùng `express` + `pg`, không thêm dependency runtime), "thông báo đầy đủ cho tất cả các bên" được gửi qua kênh nào (bảng thông báo trong ứng dụng web / polling API, hay tích hợp dịch vụ email/SMS bên ngoài)? Và những ai cần nhận thông báo?
- **Lý do quan trọng:** Ràng buộc kiến trúc của dự án cấm thêm thư viện runtime ngoài `express` và `pg`; việc tích hợp SMS/Email thật vượt quá ngăn xếp hiện tại nếu không có cổng mock/webhook nội bộ.
- **Ai nên trả lời:** Tech Lead & Product Owner.
- **Phương án mặc định đề xuất:** Lưu thông báo vào bảng `notifications` trong PostgreSQL và hiển thị trên giao diện web (in-app notification) cho bệnh nhân được đề xuất, bệnh nhân nhận/mất slot, và nhân viên/bác sĩ phụ trách slot.

### Câu 8: Phạm vi khớp chuyên khoa vs bác sĩ và hình thức khám
- **Câu hỏi:** Khi đăng ký danh sách chờ, bệnh nhân chỉ được chọn một bác sĩ cụ thể, hay được chọn theo chuyên khoa (chấp nhận bất kỳ bác sĩ nào trong khoa)? Ngoài ra, đề xuất có bắt buộc khớp hình thức khám (`trực tiếp` / `online`) không?
- **Lý do quan trọng:** Ảnh hưởng đến thiết kế bảng `waiting_list`, form đăng ký trên frontend và logic truy vấn ứng viên.
- **Ai nên trả lời:** Product Owner.
- **Phương án mặc định đề xuất:** Bệnh nhân chọn chuyên khoa (bắt buộc) và bác sĩ (tùy chọn; nếu chọn bác sĩ cụ thể thì chỉ ghép với bác sĩ đó, nếu để trống thì ghép mọi bác sĩ cùng chuyên khoa); hình thức khám mặc định phải khớp hoặc do bệnh nhân chọn "bất kỳ".

### Câu 9: Xử lý khi hai slot trống đồng thời và trạng thái giữ chỗ
- **Câu hỏi:** Khi có nhiều slot trống cùng lúc, hệ thống có khóa mỗi bệnh nhân tối đa 1 đề xuất đang chờ phản hồi tại một thời điểm không? Và trong `X` phút chờ phản hồi, slot đó có bị ẩn/khóa khỏi luồng đặt lịch công khai không?
- **Lý do quan trọng:** Ngăn một bệnh nhân nhận cùng lúc nhiều đề xuất rồi từ chối hàng loạt, đồng thời đảm bảo nguyên tắc an toàn đồng thời (tránh người ngoài đặt mất slot đang được đề xuất).
- **Ai nên trả lời:** Tech Lead & Product Owner.
- **Phương án mặc định đề xuất:** Mỗi bệnh nhân chỉ nhận tối đa 1 đề xuất đang `pending` tại một thời điểm; trong `X` phút chờ phản hồi, slot chuyển sang trạng thái giữ chỗ tạm thời (`held` / không khả dụng trên luồng đặt lịch công khai) và chỉ mở lại công khai nếu hết hàng chờ hoặc không còn ai phù hợp.

### Câu 10: Giới hạn số lần chuyển tiếp và xử lý khi không ai nhận
- **Câu hỏi:** Nếu liên tiếp nhiều bệnh nhân từ chối hoặc hết hạn, hệ thống có giới hạn tối đa bao nhiêu lần chuyển tiếp cho một slot không? Khi hết danh sách chờ mà không có người nhận, hệ thống xử lý thế nào?
- **Lý do quan trọng:** Tránh vòng lặp đề xuất kéo dài vô ích cho tới sát giờ khám và xác định điểm kết thúc rõ ràng của luồng tự động.
- **Ai nên trả lời:** Product Owner / Quản lý vận hành.
- **Phương án mặc định đề xuất:** Chuyển tiếp tuần tự tối đa `5` ứng viên (hoặc đến khi hết danh sách phù hợp / chạm ngưỡng `30` phút trước giờ khám); nếu vẫn không có người nhận thì trả slot về trạng thái trống công khai (`available`) và tạo thông báo cho nhân viên.
