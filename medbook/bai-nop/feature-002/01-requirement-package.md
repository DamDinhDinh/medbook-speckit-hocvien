# Activity 1 — Requirement Package: Đổi lịch thông minh & lấp chỗ dây chuyền

## Output 1 — Business Problem Canvas

| Mục | Nội dung |
| --- | --- |
| Vấn đề | Muốn đổi giờ, bệnh nhân phải **hủy rồi đặt lại**: có thể mất cả hai. Người đã có lịch muộn không được mời khi có giờ sớm hơn. |
| Mục tiêu / giá trị | Đổi lịch một bước, an toàn; tự kéo lịch sớm lên; mỗi giờ nhả ra được lấp tiếp; giảm việc tay cho nhân viên. |
| Stakeholders | Bệnh nhân, nhân viên, bác sĩ (dữ liệu), chủ sản phẩm. |
| In scope | Đổi tay; đăng ký khám sớm; hoán đổi khi chấp nhận; lấp chỗ dây chuyền; lịch sử; thông báo in-app. |
| Out of scope | Đổi khác chuyên khoa; SMS/email; tự xác nhận lịch mới; bác sĩ đăng nhập. |
| Constraints | Constitution I–VIII; kế thừa WL-BR-01…14; chỉ `express` + `pg`. |
| Success criteria | 0 trường hợp mất lịch cũ khi đổi thất bại; 0 slot bị đặt trùng khi tranh chấp; test cũ 100% xanh; 100% AC có test. |

## Output 2 — Requirement Clarification Log

| ID | Câu hỏi | Category | Trạng thái | Quyết định / giả định |
| --- | --- | --- | --- | --- |
| Q1 | Nhả lịch cũ cần báo trước bao lâu? | Business Rule | `[CẦN XÁC NHẬN]` | Giả định 120 phút, cấu hình được |
| Q2 | Được tự đổi mấy lần? | Business Rule | `[CẦN XÁC NHẬN]` | Giả định 2 lần, cấu hình được |
| Q3 | Đổi sang chuyên khoa khác được không? | Scope | Suy luận | Không, đó là lịch mới |
| Q4 | Đề xuất khám sớm có hủy lịch cũ ngay không? | Process | Suy luận | Không, chỉ hủy khi chấp nhận |
| Q5 | Khám sớm có được ưu tiên hơn người đang chờ? | Business Rule | Kế thừa WL-BR-04 | Cùng một hàng: ưu tiên y tế → thời gian chờ |
| Q6 | Chuỗi dây chuyền có thể lặp vô hạn? | Process | Đã giải | Không: mỗi lần chỉ đi **sớm hơn** |
| Q7 | Lịch gốc bị hủy thì yêu cầu khám sớm? | Data | Suy luận | Tự đóng, thu hồi đề xuất |

## Output 3, 4 — User Story Backlog và Acceptance Criteria
US-21…US-25 và AC-21.x…AC-25.x: xem [`specs/002-smart-reschedule/spec.md`](../../specs/002-smart-reschedule/spec.md) (mục 1 và 3). Ba US đại diện cho AC: US-21, US-22, US-23.

## Output 5 — MoSCoW

| ID | Mức | Lý do |
| --- | --- | --- |
| US-21 | Must | Giải quyết rủi ro mất lịch khi hủy rồi đặt lại |
| US-22 | Must | Giá trị mới chính của "Dynamic Rescheduling" |
| US-23 | Must | Không có thì giờ cũ bị bỏ trống |
| US-24 | Should | Truy vết, không chặn luồng chính |
| US-25 | Should | Nhân viên vẫn có cách làm tay (hủy + đặt hộ chờ) |
| — | Won't | Đổi khác chuyên khoa, SMS/email |

## Output 6 — Requirement Review Report

| Phát hiện | Loại | Xử lý |
| --- | --- | --- |
| Ngưỡng 120 phút và 2 lần là giả định | Giả định chưa xác nhận | Gắn `[CẦN XÁC NHẬN]`, cấu hình được |
| Chưa nói đăng ký khám sớm khi lịch đã sát giờ | Gap (test HARD-09 phát hiện) | Thêm AC-22.9 |
| Chưa nói mã số vượt phạm vi | Gap (test HARD-18 phát hiện) | Quy định trả 400 |
| Luồng đặt thường vẫn không chặn trùng giờ (R-02 cũ) | Nợ kế thừa | Ngoài phạm vi, đổi lịch thì có chặn |
| Seed chạy lại lúc khởi động ghi đè trạng thái 2 lịch mẫu | Nợ kế thừa | Demo bằng lịch tự tạo, không đổi lịch mẫu |

**Sẵn sàng cho Activity 2**: có, với điều kiện nhóm xác nhận Q1, Q2.
