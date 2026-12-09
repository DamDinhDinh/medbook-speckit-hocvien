<!-- Nguồn slide buổi Demo tính năng Waiting List (tổng hợp Day 2 + Day 3), dựng bằng scripts/slide_build.py của repo HUST-DigitalTransformation (template HUST đỏ 4:3).
Nội dung: day2/BusinessProblem.md, BusinessRules.md, UserStories.md, PrioritizedBacklog.md, AcceptanceCriteria.md, README.md; day3/activity1-development (4 batch), day3/activity2-qa (qa-assessment.md, test-execution-report.md); DEMO-GUIDE.md.
Ảnh demo/hinh/*.png cắt/ghép từ day3/activity2-qa/evidence (Chrome thật, chủ yếu mobile 390px). Slide S6–S12 vừa dẫn dắt live demo vừa là bản dự phòng khi không chạy được trực tiếp. -->

# Demo — Danh sách chờ thông minh MedBook (Nhóm 22, 8'05")

## S1 | bia | 20s
# MedBook: slot trống được lấp tự động trong vài giây
Demo tính năng Danh sách chờ & Điều phối lịch khám (001-waiting-list)
Nhóm 22: Đàm Đình Đinh · Phạm Hữu Ngân · Nguyễn Văn Đức
Giảng viên: TS. Bùi Thị Mai Anh · 12/2026
::: notes
Chào cô và các bạn. Hôm nay nhóm 22 demo tính năng danh sách chờ của MedBook. Thay vì kể về code, nhóm sẽ cho thấy tính năng giải quyết vấn đề gì, dùng thế nào và đáng tin đến đâu.
:::

## S2 | noidung | 35s
# Mỗi lịch bị hủy là một giờ khám có thể bị bỏ phí
- Bệnh nhân hủy lịch, slot trống nhưng không ai biết
- Nhân viên rà danh sách chờ ngoài hệ thống
- Gọi điện từng người, dễ sót, quá tải giờ cao điểm
- Bệnh nhân cần khám sớm không có cơ hội
| Ai | Khó khăn hôm nay |
| --- | --- |
| Bệnh nhân | Chờ lâu, không biết thứ tự |
| Nhân viên | Gọi điện, điều phối thủ công |
| Bác sĩ | Lịch trống đột xuất |
> Nguồn: day2/BusinessProblem.md §2
::: notes
Hiện tại khi một bệnh nhân hủy lịch, khung giờ đó trở về trống nhưng hệ thống không làm gì thêm. Nhân viên phải tự rà danh sách chờ, so sánh ai cần gấp, rồi gọi điện từng người. Giờ cao điểm thì dễ sót, và slot bị bỏ trống. Người thiệt nhất là bệnh nhân cần khám sớm.
:::

## S3 | noidung | 35s
# Giải pháp: hệ thống tự mời đúng người, đúng lúc
- Bệnh nhân đăng ký chờ một lần, không phải canh lịch
- Slot vừa trống: tự chọn người phù hợp nhất
- Gửi đề xuất có hạn 15 phút, giữ slot riêng
- Từ chối hay hết hạn: tự chuyển người kế tiếp
| Cam kết | Mục tiêu |
| --- | --- |
| Phát đề xuất sau khi slot trống | Dưới 3 giây |
| Trùng lịch trên cùng slot | 0% |
| Thông báo các sự kiện chính | 100%, tiếng Việt |
> Nguồn: day2/BusinessProblem.md, Success Criteria SC-001 đến SC-005
::: notes
Giải pháp của nhóm: bệnh nhân đăng ký chờ một lần. Khi slot trống, hệ thống tự chọn người phù hợp nhất và gửi đề xuất có hạn mười lăm phút. Trong thời gian đó slot được giữ riêng. Nếu người đó từ chối hoặc không trả lời, hệ thống tự mời người kế tiếp. Nhân viên không phải gọi điện nữa.
:::

## S4 | noidung | 35s
# Ai được mời trước? Luật do bệnh viện chốt
- Xếp hạng: mức ưu tiên y tế, rồi ai chờ lâu hơn
- Chỉ nhân viên được nâng mức Khẩn cấp, Cao
- Bỏ qua người đã có lịch trùng giờ
- Slot còn dưới 30 phút thì không mời
| Câu hỏi nghiệp vụ | Quyết định |
| --- | --- |
| Thời hạn trả lời | 15 phút, cấu hình được |
| Mức ưu tiên | Khẩn cấp > Cao > Bình thường |
| Khi không còn ai chờ | Mở slot công khai, báo nhân viên |
> Nguồn: day2/BusinessRules.md (Q1–Q10, WL-BR-01 đến WL-BR-14)
::: notes
Câu hỏi quan trọng nhất là ai được mời trước. Nhóm đặt mười câu hỏi làm rõ với Product Owner. Kết quả: xếp theo mức ưu tiên y tế, sau đó ai chờ lâu hơn được trước. Chỉ nhân viên y tế được nâng mức Khẩn cấp, để tránh bệnh nhân tự gán. Người có lịch trùng giờ bị bỏ qua. Slot quá sát giờ khám thì không mời, vì bệnh nhân không kịp đến.
:::

## S5 | hinh | 30s
# Kịch bản demo: một slot trống, ba bệnh nhân chờ
| Bước | Ai thao tác | Điều khán giả sẽ thấy |
| --- | --- | --- |
| 1 | Bệnh nhân | Đăng ký chờ khoa Tim mạch |
| 2 | Nhân viên | Nâng một ca lên Khẩn cấp, có lý do |
| 3 | Bệnh nhân khác | Hủy lịch, slot trống |
| 4 | Hệ thống | Mời người Khẩn cấp, đếm ngược 15 phút |
| 5 | Bệnh nhân | Từ chối, đề xuất chuyển người kế tiếp |
| 6 | Bệnh nhân, nhân viên | Có lịch hẹn mới, nhân viên được báo |
> Chạy thử: python3 medbook/reset_demo.py · http://localhost:4300 · mật khẩu demo123
::: notes
Đây là kịch bản demo. Có ba bệnh nhân đang chờ khoa Tim mạch với ba mức ưu tiên khác nhau. Một bệnh nhân khác hủy lịch. Các bạn sẽ thấy hệ thống tự mời đúng người, chuyển tiếp khi bị từ chối, và kết thúc bằng một lịch hẹn mới. Bây giờ nhóm chuyển sang trình duyệt.
:::

## S6 | hai_cot | 25s
# Bước 1: bệnh nhân đăng ký chờ trong 10 giây
- Chọn chuyên khoa, bác sĩ nếu muốn, hình thức khám
- Mặc định mức Bình thường, trạng thái Đang chờ
- Có thể tự hủy khi không còn nhu cầu
![Danh sách chờ của bệnh nhân](hinh/b1-dang-ky-cho.png)
> Ảnh: QA-E2E-01, Chrome mobile
::: notes
Bệnh nhân vào mục Danh sách chờ, chọn chuyên khoa Tim mạch, có thể chọn bác sĩ hoặc để bất kỳ, chọn khám trực tiếp hay online, rồi bấm Đăng ký chờ. Yêu cầu hiện ngay bên dưới với mức Bình thường. Bệnh nhân có thể tự hủy bất cứ lúc nào.
:::

## S7 | hai_cot | 30s
# Bước 2: nhân viên ưu tiên ca cần khám gấp
- Xem và lọc toàn bộ danh sách chờ
- Tạo yêu cầu chờ hộ bệnh nhân gọi điện, tại quầy
- Nâng Khẩn cấp phải ghi lý do y tế
![Màn hình quản lý danh sách chờ của nhân viên](hinh/b2-gan-uu-tien.png)
> Ảnh: QA-E2E-01, Chrome mobile
::: notes
Phía nhân viên y tế, màn hình Quản lý danh sách chờ cho lọc theo chuyên khoa, bác sĩ, mức ưu tiên. Nhân viên có thể tạo yêu cầu hộ bệnh nhân gọi điện đến. Ở đây nhân viên nâng bệnh nhân lên Khẩn cấp, và bắt buộc chọn lý do, ví dụ có triệu chứng cấp tính.
:::

## S8 | hai_cot | 30s
# Bước 3: lịch bị hủy, người Khẩn cấp nhận đề xuất
- Hủy lịch xong, đề xuất đến trong vài giây
- Thẻ đề xuất đếm ngược thời hạn trả lời
- Slot bị ẩn khỏi đặt công khai khi chờ
- Hộp thông báo báo có khung giờ phù hợp
![Thẻ đề xuất đang đếm ngược](hinh/b3-offer-dem-nguoc.png)
> Ảnh: QA-E2E-01 (TTL rút còn 1 phút để demo)
::: notes
Một bệnh nhân khác hủy lịch Tim mạch. Ngay lập tức, bệnh nhân Khẩn cấp thấy thẻ Đề xuất khung giờ với đồng hồ đếm ngược, kèm nút Chấp nhận và Từ chối. Trong lúc chờ, người khác tìm khung giờ này sẽ không thấy để đặt. Trên ảnh, nhóm rút thời hạn còn một phút để dễ quan sát; thực tế là mười lăm phút.
:::

## S9 | hai_cot | 25s
# Bước 4: từ chối thì cơ hội chuyển người kế tiếp
- Bệnh nhân bấm Từ chối, không bị mời lại slot đó
- Yêu cầu chờ vẫn giữ cho các slot khác
- Người kế tiếp nhận đề xuất mới ngay
![Người kế tiếp nhận đề xuất được chuyển tiếp](hinh/b4-chuyen-tiep.png)
> Ảnh: QA-E2E-02, Chrome desktop (ghép)
::: notes
Giả sử bệnh nhân này bận và bấm Từ chối. Họ không bị mời lại đúng slot này nhưng vẫn giữ chỗ cho các slot khác. Hệ thống lập tức mời người xếp hạng kế tiếp, như trên màn hình. Nếu không ai trả lời, sau khi hết hạn hệ thống cũng tự chuyển tiếp.
:::

## S10 | hai_cot | 25s
# Bước 5: chấp nhận là có lịch hẹn ngay
- Một cú bấm: lịch hẹn mới vào Lịch của tôi
- Yêu cầu chờ chuyển Đã nhận lịch
- Bệnh nhân và nhân viên cùng nhận thông báo
![Lịch hẹn mới tạo từ đề xuất](hinh/b5-lich-hen.png)
> Ảnh: QA-E2E-01, Chrome mobile
::: notes
Người kế tiếp bấm Chấp nhận. Lịch hẹn mới xuất hiện ngay trong Lịch của tôi, chờ nhân viên xác nhận như mọi lịch bình thường. Yêu cầu chờ đóng lại. Cả bệnh nhân và nhân viên đều nhận thông báo trong ứng dụng.
:::

## S11 | hai_cot | 25s
# Bước 6: nhân viên theo dõi, không cần gọi điện
- Theo dõi trạng thái mọi đề xuất đã phát
- Thông báo khi slot được lấp hoặc hết người chờ
- Chặn slot khi bác sĩ bận: đề xuất tự thu hồi
![Theo dõi đề xuất và hộp thông báo của nhân viên](hinh/b6-nhan-vien.png)
> Ảnh: QA-E2E-01, QA-E2E-09
::: notes
Nhân viên thấy toàn bộ đề xuất đã phát và kết quả: đã chấp nhận, từ chối, hết hạn. Hộp thông báo báo slot đã được lấp từ danh sách chờ. Nếu bác sĩ bận đột xuất, nhân viên chặn slot và đề xuất đang chờ tự thu hồi. Toàn bộ vòng điều phối không cần một cuộc gọi nào.
:::

## S12 | hinh | 35s
# Các tình huống khó, hệ thống xử lý thay người
| Tình huống | Hệ thống làm gì |
| --- | --- |
| Hết 15 phút không trả lời | Tự đóng, mời người kế tiếp |
| Đã có lịch trùng giờ | Bỏ qua, xét người sau |
| Hai người bấm cùng lúc | Chỉ một người có lịch |
| Slot còn dưới 30 phút | Không mời, mở công khai |
| Không còn ai chờ | Mở slot, báo nhân viên |
| Bác sĩ bận đột xuất | Thu hồi đề xuất, báo bệnh nhân |
> Nguồn: day2/AcceptanceCriteria.md; đã kiểm chứng ở day3/activity2-qa
::: notes
Ngoài luồng chính, đây là những tình huống mà trước đây nhân viên phải tự xử lý. Hết hạn thì tự chuyển tiếp. Người có lịch trùng bị bỏ qua. Hai người cùng bấm một lúc thì chỉ một người có lịch, không bao giờ trùng. Slot quá sát giờ không mời. Hết người chờ thì mở lại công khai. Tất cả đã được kiểm thử trên database và trình duyệt thật.
:::

## S13 | noidung | 30s
# Giai đoạn 1 — Phân tích: chốt luật trước khi code
- Làm rõ bài toán, đau điểm của 3 bên liên quan
- 10 câu hỏi cho PO, chốt 14 luật nghiệp vụ
- 7 user story, chọn 5 vào bản MVP
- Thiết kế: engine trong app, không thêm hạ tầng
| Hạng mục | Kết quả |
| --- | --- |
| Acceptance Criteria | 14 kịch bản Given–When–Then |
| Review yêu cầu | 3 rủi ro High, đã xử lý |
| Human chốt | Chỉ nhân viên gán Khẩn cấp |
> Nguồn: day2/BusinessRules.md, UserStories.md, PrioritizedBacklog.md, RequirementReview.md
::: notes
Tính năng được xây trong ba giai đoạn. Giai đoạn một là phân tích nghiệp vụ. Nhóm làm rõ bài toán, đặt mười câu hỏi cho Product Owner và chốt mười bốn luật. Từ bảy user story, nhóm chọn năm cho bản đầu. Thiết kế giữ đơn giản: engine chạy ngay trong ứng dụng với PostgreSQL, không thêm Redis hay message broker.
:::

## S14 | noidung | 30s
# Giai đoạn 2 — Phát triển: 15 task chia 4 đợt nhỏ
- Đợt 1–2: dữ liệu, hàm chọn ứng viên, engine đề xuất
- Đợt 3: chấp nhận, từ chối, tự hết hạn
- Đợt 4: giao diện bệnh nhân và nhân viên
- Mỗi đợt: AI viết code và test, review, Human chốt
| Hạng mục | Kết quả |
| --- | --- |
| Test tự động | 61 tăng lên 160, đều đạt |
| Review | 23 vấn đề, sửa hết 10 Major |
| Tính năng cũ | 14/14 test vẫn xanh |
> Nguồn: day3/activity1-development (02-task-breakdown.md, batch-1..4)
::: notes
Giai đoạn hai là phát triển. Năm user story được chia thành mười lăm task, làm theo bốn đợt nhỏ. Mỗi đợt AI viết code và test, sau đó review, và Human quyết định sửa gì. Qua bốn đợt, số test tăng từ sáu mươi mốt lên một trăm sáu mươi. Review tìm hai mươi ba vấn đề, tất cả lỗi Major đều được sửa. Các tính năng cũ không bị ảnh hưởng.
:::

## S15 | noidung | 30s
# Giai đoạn 3 — QA: thử như người dùng thật, 182/182 đạt
- Test 3 lớp: API, đồng thời, trình duyệt Chrome
- Chạy trên desktop, mobile, giao diện sáng và tối
- Tìm 2 lỗi High mà test của dev bỏ sót
- Sửa tận gốc, chạy lại toàn bộ
| Lớp kiểm thử | Kết quả |
| --- | --- |
| Unit, integration, hồi quy | 167/167 |
| API, phân quyền | 6/6 |
| E2E trên Chrome thật | 9/9 |
| Đánh giá cuối | Sẵn sàng, rủi ro thấp |
> Nguồn: day3/activity2-qa/test-execution-report.md, qa-assessment.md
::: notes
Giai đoạn ba là QA. Nhóm kiểm thử như người dùng thật, trên Chrome, cả desktop lẫn mobile. QA tìm ra hai lỗi High mà test của dev không bắt được, ví dụ đồng hồ đếm ngược đứng sau khi đăng nhập. Sau khi sửa và chạy lại, toàn bộ một trăm tám mươi hai kịch bản đều đạt. Kết luận: sẵn sàng phát hành, chỉ còn rủi ro thấp.
:::

## S16 | noidung | 30s
# Phạm vi bản này và bước tiếp theo
- Chưa có: SMS, email, push; chỉ thông báo trong app
- Chưa có: màn hình bác sĩ, quản trị
- Rủi ro thấp: chữ bị cắt trên mobile, chỉ test Chrome
- Cần PO chốt: giới hạn số yêu cầu chờ mỗi người
- Đề xuất: thêm SMS, đo tỷ lệ lấp slot thực tế
> Nguồn: day2/PrioritizedBacklog.md, day2/README.md §2, qa-assessment.md
::: notes
Bản này chỉ thông báo trong ứng dụng, chưa gửi SMS hay email, và chưa có màn hình cho bác sĩ, quản trị. Còn vài rủi ro thấp như chữ bị cắt trên mobile. Một số câu hỏi cần Product Owner chốt, như mỗi bệnh nhân được chờ tối đa bao nhiêu yêu cầu. Bước tiếp theo nhóm đề xuất thêm SMS và đo tỷ lệ lấp slot thực tế sau khi chạy.
:::

## S17 | cam_on | 10s
# Cảm ơn cô và các bạn!
Nhóm 22 · Hỏi đáp & thử trực tiếp
::: notes
Nhóm xin cảm ơn. Mời cô và các bạn đặt câu hỏi, hoặc thử trực tiếp trên hệ thống.
:::
