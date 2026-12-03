<!-- Nguồn nội dung slide Activity 2 Day 3 (QA), dựng bằng scripts/slide_build.py của repo HUST-DigitalTransformation (template HUST đỏ 4:3). Số liệu lấy từ activity2-qa: qa-context.md, test-scenarios.md, test-analysis-report.md, test-execution-report.md, fix/, qa-assessment.md. Hình hinh/offer-countdown.png cắt từ evidence/patient/mobile/QA-E2E-01/03-patient-received-offer-countdown.png. -->

# Activity 2 — QA cho feature Waiting List (Nhóm 22, 3'45")

## S1 | bia | 15s
# Waiting List MedBook: QA từ 3 lớp test đến đánh giá
Feature 001-waiting-list · Day 3 · Activity 2 QA
**Nhóm 22:** Đàm Đình Đinh · Phạm Hữu Ngân · Nguyễn Văn Đức
**Giảng viên:** TS. Bùi Thị Mai Anh · 03/12/2026
::: notes
Chào cô và các bạn. Nhóm 22 trình bày phần QA cho tính năng danh sách chờ. Nhóm đi theo bốn ý: chiến lược, phát hiện, hợp tác với AI và đánh giá cuối.
:::

## S2 | noidung | 30s
# Chọn 3 lớp test theo rủi ro bàn giao
- Development bàn giao 160/160 test xanh
- Nhưng UI chưa từng chạy trên trình duyệt thật
- Rủi ro P0: E2E, tranh chấp đồng thời, múi giờ
- Mỗi lớp test nhắm một nhóm rủi ro
| Lớp | Vì sao chọn | Kịch bản |
| --- | --- | --- |
| API, Contract | Validate, phân quyền 403 | 6 |
| Integration | Khóa đồng thời, sweeper | 7 |
| E2E Chrome | Lấp khoảng trống UI | 9 |
> Nguồn: qa-context.md §6, §7; test-scenarios.md
::: notes
Development bàn giao với một trăm sáu mươi test xanh. Nhưng giao diện chỉ được test bằng DOM giả trong Node, chưa chạy trên trình duyệt thật. Vì vậy nhóm chọn ba lớp test. Lớp API kiểm tra validate và phân quyền. Lớp integration kiểm tra khóa đồng thời và sweeper. Lớp E2E trên Chrome lấp khoảng trống giao diện.
:::

## S3 | hai_cot | 25s
# E2E chạy trên Chrome thật, 2 màn hình, 2 theme
- Desktop 1440x900 và Mobile 390x844
- Light và Dark theme, cả bệnh nhân lẫn nhân viên
- Rút TTL còn 1 phút để thấy hết hạn
- 42 ảnh chụp theo vai trò, màn hình, ca test
![Thẻ đề xuất đếm ngược trên Chrome Mobile, QA-E2E-01](hinh/offer-countdown.png)
> Ảnh: evidence/patient/mobile/QA-E2E-01
::: notes
Lớp E2E chạy trên Google Chrome thật, ở hai kích thước màn hình và hai theme. Nhóm rút thời hạn offer còn một phút để quan sát hết hạn trên giao diện. Mỗi bước có ảnh chụp làm bằng chứng. Ảnh bên phải là thẻ đề xuất đang đếm ngược.
:::

## S4 | hinh | 30s
# Vòng 1: 173/175 pass, lộ 2 lỗi mức High
| Mã | Mức | Phát hiện | Mô tả |
| --- | --- | --- | --- |
| DEF-01 | High | QA-API-04 | Backend không bắt buộc lý do ưu tiên |
| DEF-02 | High | QA-E2E-03 | Đồng hồ đếm ngược đứng sau đăng nhập |
| OBS-01 | Low | QA-E2E-07, 09 | Chữ trong select bị cắt trên mobile |
> Nguồn: test-analysis-report.md §1, §2
::: notes
Vòng một chạy một trăm bảy mươi lăm ca, pass một trăm bảy mươi ba. Có hai lỗi mức High. DEF-01: gọi API trực tiếp thì gán được mức khẩn cấp mà không cần lý do. DEF-02: đồng hồ đếm ngược đứng yên ngay sau khi đăng nhập. Hai lỗi này unit test của Development không bắt được.
:::

## S5 | noidung | 30s
# Hai lỗi High đều do lệch giữa các tầng
- DEF-01: lý do ưu tiên chỉ kiểm ở UI
- DEF-02: startPolling xóa timer vừa tạo
- Backend vẫn chặn accept muộn bằng 409
- Không mất dữ liệu, không đặt trùng lịch
| Lỗi | Cách sửa |
| --- | --- |
| DEF-01 | Kiểm lý do ở service, trả 400 |
| DEF-02 | Tách clearPollTimer khỏi stopPolling |
> Nguồn: test-analysis-report.md §4; fix/fixing-bug-log.md
::: notes
Cả hai lỗi đều do lệch giữa các tầng. DEF-01: luật bắt buộc lý do chỉ có ở giao diện, chưa có ở backend. DEF-02: hàm startPolling gọi stopPolling, nên xóa mất timer đếm ngược vừa tạo. Backend vẫn chặn chấp nhận muộn, nên không mất dữ liệu. Nhóm sửa đúng nguyên nhân gốc và thêm unit test.
:::

## S6 | hinh | 25s
# Sau fix: 182/182 pass, 2 lỗi High đã đóng
| Lớp | Vòng 1 | Sau fix |
| --- | --- | --- |
| npm test (unit, integration, hồi quy) | 160/160 | 167/167 |
| QA API, Contract | 5/6 | 6/6 |
| QA E2E Chrome | 8/9 | 9/9 |
| Tổng | 173/175 | 182/182 |
> Nguồn: test-execution-report.md §1 (commit 7335616)
::: notes
Sau khi sửa, unit test tăng từ một trăm mười bốn lên một trăm hai mươi mốt. QA chạy lại cả ba lớp. Kết quả một trăm tám mươi hai trên một trăm tám mươi hai ca pass. QA-API-04 và QA-E2E-03 chuyển sang Verified Fixed.
:::

## S7 | noidung | 35s
# AI chạy test và tìm gốc lỗi, Human chốt luật
- AI tốt nhất: sinh kịch bản và script E2E
- AI chỉ ra đúng dòng code gây lỗi
- AI sửa lỗi nhưng sandbox không có DB, Chrome
- Human chạy lại trên môi trường thật
| Human quyết định | Kết quả |
| --- | --- |
| Lý do ưu tiên bắt buộc cả BE | Lộ DEF-01 |
| Cho rút TTL còn 1 phút | Lộ DEF-02 |
| Sửa High, chấp nhận OBS-01 | Đóng vòng QA |
> Nguồn: qa-context.md §8.1; test-analysis-report.md §7
::: notes
AI giúp nhiều nhất ở việc sinh kịch bản, viết script E2E và chụp bằng chứng. AI còn chỉ ra đúng dòng code gây lỗi. Nhưng bản sửa của AI chỉ kiểm tĩnh, vì sandbox không có database và Chrome. Human quyết định các luật quan trọng. Bắt buộc lý do ở backend làm lộ DEF-01. Rút thời hạn offer làm lộ DEF-02.
:::

## S8 | noidung | 30s
# Đánh giá: Ready with Known Risks
- 182/182 ca pass trên PostgreSQL và Chrome thật
- Không còn lỗi Critical hay High đang mở
- Rủi ro còn lại đều ở mức thấp
| Rủi ro còn lại | Mức |
| --- | --- |
| OBS-01 chữ bị cắt trên mobile | Thấp |
| Chỉ test trên Chrome | Thấp–TB |
| Chưa E2E nhiều offer cùng lúc | Thấp |
| Shutdown chưa chờ sweeper | Thấp |
> Nguồn: qa-assessment.md §4, §6
::: notes
Nhóm đánh giá feature ở mức Ready with Known Risks. Toàn bộ ca test pass trên môi trường thật. Không còn lỗi nghiêm trọng. Các rủi ro còn lại đều thấp, như chữ bị cắt trên mobile và chưa test trình duyệt khác ngoài Chrome. Các mục này đưa vào backlog vòng sau.
:::

## S9 | cam_on | 5s
# Cảm ơn cô và các bạn!
Nhóm 22 · Hỏi đáp
::: notes
Nhóm xin cảm ơn cô và các bạn đã lắng nghe.
:::
