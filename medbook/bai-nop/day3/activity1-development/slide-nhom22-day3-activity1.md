<!-- Nguồn nội dung slide Activity 1 Day 3, dựng bằng scripts/slide_build.py của repo HUST-DigitalTransformation (template HUST đỏ 4:3). Số liệu lấy từ 02-task-breakdown.md, 03-next-batches-plan.md và activity1-development/batch-1..4. -->

# Activity 1 — Development theo 4 batch (Nhóm 22, 4'35")

## S1 | bia | 15s
# Waiting List MedBook: 4 batch từ task đến QA
Feature 001-waiting-list · Day 3 · Activity 1 Development
**Nhóm 22:** Đàm Đình Đinh · Phạm Hữu Ngân · Nguyễn Văn Đức
**Giảng viên:** TS. Bùi Thị Mai Anh · 03/12/2026
::: notes
Chào cô và các bạn. Nhóm 22 trình bày quá trình phát triển tính năng danh sách chờ của MedBook. Nhóm kể theo dòng sự kiện, đi qua bốn batch.
:::

## S2 | noidung | 30s
# 5 User Story thành 15 task, chia 4 batch
- US-01 đến US-05 phân rã thành 15 coding task
- Gom batch theo dependency và file dùng chung
- Đường găng: T01 → T05 → T06 → T09 → T13, T15
- Batch đầu chọn T01 + T05: độc lập, đầu đường găng
| Batch | Task | Trọng tâm |
| --- | --- | --- |
| 1 | T01, T05 | Dữ liệu, matching |
| 2 | T02, T03, T04, T06 | Offer Engine |
| 3 | T07 → T12 | Backend flow |
| 4 | T13, T14, T15 | UI, đồng thời |
> Nguồn: 02-task-breakdown.md, 03-next-batches-plan.md
::: notes
Năm user story được phân rã thành mười lăm coding task. Nhóm gom task theo dependency và theo file dùng chung. Batch một làm T01 và T05, vì hai task này không phụ thuộc ai và nằm đầu đường găng. Batch hai làm nền nghiệp vụ và Offer Engine. Batch ba hoàn thiện backend. Batch bốn làm giao diện và test đồng thời.
:::

## S3 | noidung | 30s
# Batch 1: nền dữ liệu và hàm chọn ứng viên
- Migration 3 bảng mới, 2 partial unique index
- Hàm findBestCandidateForSlot xếp hạng bằng SQL thuần
- Review: hàm nhận leadMinutes sai mà không báo lỗi
- Thêm 19 test tích hợp chạy PostgreSQL thật
| Hạng mục | Kết quả |
| --- | --- |
| Test | 61/61 pass |
| Review | 5 issue, sửa 2 Major |
| Mutation | Bắt 6/7 đột biến SQL |
> Nguồn: batch-1/coding-log.md, review-report.md
::: notes
Batch một tạo ba bảng mới và hàm chọn ứng viên. Review phát hiện hai lỗi Major. Hàm nhận leadMinutes rỗng thì trả null im lặng. Test ban đầu chỉ mock database. Nhóm thêm mười chín test tích hợp trên PostgreSQL thật. Kết quả sáu mươi mốt trên sáu mươi mốt test xanh, bắt được sáu trên bảy đột biến SQL.
:::

## S4 | noidung | 30s
# Batch 2: thông báo, danh sách chờ, Offer Engine
- env.js đọc và kiểm tra 4 biến cấu hình
- API thông báo in-app và CRUD danh sách chờ
- offerEngine phát offer khi slot vừa trống
- Chạy DB thật lộ lỗi ép kiểu 42P08
| Hạng mục | Kết quả |
| --- | --- |
| Test | 96/96 pass |
| Review | 6 issue, sửa 3 Major |
| Gate | PASS |
> Nguồn: batch-2/development-handoff.md
::: notes
Batch hai làm config, thông báo, CRUD danh sách chờ và Offer Engine. Review có ba lỗi Major. Engine chưa thử ứng viên kế khi tranh chấp. Thứ tự khóa khi hủy entry chưa thống nhất. Khi chạy trên database thật, nhóm phát hiện thêm lỗi ép kiểu 42P08. Sau khi sửa, chín mươi sáu trên chín mươi sáu test xanh.
:::

## S5 | noidung | 30s
# Batch 3: hoàn thiện luồng backend
- Giữ slot có offer đang chờ khỏi đặt công khai
- acceptOffer, declineOffer với khóa FOR UPDATE
- Sweeper dọn offer hết hạn bằng SKIP LOCKED
- Thêm offerService.js, offers.routes.js; sửa 11 file
| Hạng mục | Kết quả |
| --- | --- |
| Test | 136/137 pass |
| Review | 5 issue, sửa 4 |
| Gate | PASS |
> Nguồn: batch-3/development-handoff.md
::: notes
Batch ba hoàn thiện backend từ T07 đến T12. Slot đang có offer chờ bị ẩn khỏi đặt công khai. Bệnh nhân chấp nhận hoặc từ chối offer trong transaction có khóa. Sweeper dọn offer hết hạn. Review sửa thứ tự khóa offer rồi mới tới slot. Còn một test cũ IT-12 fail, nhóm ghi nhận và chuyển sang batch sau.
:::

## S6 | noidung | 30s
# Batch 4: giao diện và test đồng thời
- UI bệnh nhân: đăng ký chờ, thẻ offer đếm ngược
- UI nhân viên: lọc, tạo hộ, đổi ưu tiên
- Polling 15 giây cho offer và thông báo
- 3 test Promise.all cho tranh chấp đồng thời
| Hạng mục | Kết quả |
| --- | --- |
| Test | 160/160 pass |
| Review | 7 issue, sửa cả 7 |
| Gate | PASS |
> Nguồn: batch-4/development-handoff.md
::: notes
Batch bốn làm giao diện bệnh nhân và nhân viên. Bệnh nhân thấy thẻ offer có đồng hồ đếm ngược. Nhân viên lọc danh sách, tạo hộ và đổi mức ưu tiên. T15 thêm ba test đồng thời bằng Promise.all. Review tìm bảy issue, như rò rỉ timer khi đăng xuất. Nhóm sửa hết. Toàn bộ một trăm sáu mươi test xanh.
:::

## S7 | hinh | 25s
# Số test tăng qua từng batch, 14 test cũ vẫn xanh
@chart col
| Batch | Tổng test pass | Test cũ api.test.js |
| --- | --- | --- |
| Batch 1 | 61 | 14 |
| Batch 2 | 96 | 14 |
| Batch 3 | 136 | 14 |
| Batch 4 | 160 | 14 |
> Batch 3: 136/137, IT-12 fail; Batch 4 chạy lại pass
::: notes
Đây là phần kiểm chứng. Số test tăng từ sáu mươi mốt lên một trăm sáu mươi. Mười bốn test cũ của hệ thống luôn xanh. Nghĩa là tính năng mới không làm hỏng mười sáu API đang chạy.
:::

## S8 | hinh | 25s
# Review tìm 23 issue, Human quyết định sửa gì
| Batch | Issue (Major) | Đã sửa | Human giữ lại |
| --- | --- | --- | --- |
| 1 | 5 (2) | 2 Major | 2 Minor; 1 chờ PO |
| 2 | 6 (3) | 3 Major | 3 Minor |
| 3 | 5 (2) | 4 | Shutdown sweeper |
| 4 | 7 (3) | 7 | Không |
> Nguồn: review-report.md của từng batch
::: notes
Code review qua bốn batch tìm hai mươi ba issue, trong đó mười Major. Tất cả lỗi Major đều được sửa. Các lỗi Minor do Human quyết định giữ hay sửa. Ví dụ batch hai chỉ sửa Major để không mở rộng phạm vi. Batch bốn Human chọn sửa hết.
:::

## S9 | noidung | 30s
# AI làm nhanh, Human chốt phạm vi và chất lượng
- AI: phân rã task, gom batch, sinh code và test
- AI: review tìm lỗi khóa, timer, ép kiểu
- Human chốt phương án trước khi code mỗi batch
- Human từ chối xóa test regex bắt được lỗi
- Human chọn sửa Major hay sửa hết theo batch
| AI sai | Human sửa |
| --- | --- |
| Test chỉ mock DB | Bắt chạy DB thật |
| Nhãn AC phủ quá mức | Đối chiếu test tích hợp |
| Đề xuất xóa test regex | Giữ vì bắt lỗi tie-break |
> Nguồn: development-context.md §10b, review-report.md
::: notes
AI làm tốt phần rộng: phân rã task, gom batch, sinh code, test và review. Human quyết định ở những điểm quan trọng. Trước mỗi batch, Human chốt phương án cho các câu hỏi mở. Ở batch một, AI đề xuất xóa test regex. Mutation test cho thấy đó là lớp duy nhất bắt lỗi tie-break, nên Human giữ lại.
:::

## S10 | noidung | 25s
# Quyết định: GO, chuyển QA kiểm thử E2E
- 160/160 test pass, lint sạch, 14 test cũ xanh
- Không còn Critical hay Major chưa xử lý
- Batch 2, 3, 4 đều có Human chốt PASS
- QA cần: E2E trên trình duyệt thật
- QA cần: chạy lại IT-12, hỏi PO issue C-2
> Nguồn: batch-4/development-handoff.md §8, §9
::: notes
Quyết định của nhóm là GO, chuyển sang QA. Toàn bộ test xanh và không còn lỗi Major. QA cần lưu ý ba điểm. Giao diện chưa test trên trình duyệt thật. IT-12 từng fail ở batch ba, nên chạy lại vài lần. Câu hỏi về nhiều offer chờ cùng lúc vẫn chờ PO trả lời.
:::

## S11 | cam_on | 5s
# Cảm ơn cô và các bạn!
Nhóm 22 · Hỏi đáp
::: notes
Nhóm xin cảm ơn cô và các bạn đã lắng nghe.
:::
