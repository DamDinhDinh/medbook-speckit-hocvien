# Feature Specification: Đổi lịch thông minh & lấp chỗ dây chuyền

**Feature**: `002-smart-reschedule` · **Created**: 2026-12-22 · **Status**: Chờ nhóm xác nhận các mục `[CẦN XÁC NHẬN]`

**Kế thừa**: `001-waiting-list` (WL-BR-01…14). Toàn bộ luật cũ còn nguyên hiệu lực.

**Vì sao làm**: `bai-nop/day2/BusinessProblem.md` ghi *"Đổi lịch trực tiếp từ lịch cũ sang lịch mới"* là **Out of Scope** của phiên bản 1. Tên bài toán là *Dynamic Appointment **Rescheduling** & Waiting List* nhưng mới làm nửa "Waiting List". Feature này làm nửa còn lại.

## 1. User Stories

| ID | Actor | User story | MoSCoW |
| --- | --- | --- | --- |
| US-21 | Bệnh nhân | Đổi lịch của mình sang khung giờ trống khác trong một thao tác, không bị mất lịch cũ nếu đổi thất bại | Must |
| US-22 | Bệnh nhân | Đăng ký "muốn khám sớm hơn" để được tự động đề xuất khi có giờ sớm hơn lịch đang giữ | Must |
| US-23 | Hệ thống | Khi một lịch được đổi, giờ cũ được mời ngay cho người đang chờ (lấp chỗ dây chuyền) | Must |
| US-24 | Nhân viên | Xem lịch sử đổi lịch: ai đổi, từ đâu sang đâu, kiểu gì | Should |
| US-25 | Nhân viên | Đổi lịch hộ bệnh nhân, không bị giới hạn số lần | Should |

## 2. Business Rules

| Mã | Nội dung | Nguồn quyết định | Chịu trách nhiệm |
| --- | --- | --- | --- |
| RS-BR-01 | Bệnh nhân chỉ đổi lịch / xem lựa chọn / đăng ký khám sớm cho lịch của chính mình; nhân viên đổi hộ được. | Kế thừa WL-BR-12, Constitution | `rescheduleService` |
| RS-BR-02 | Chỉ đổi được lịch đang hoạt động (`booked`/`confirmed`). | Suy từ vòng đời lịch hẹn | `rescheduleService` |
| RS-BR-03 | Giờ mới phải `available`, không bị đề xuất `pending` giữ, khác giờ hiện tại, **cùng chuyên khoa**. | Kế thừa WL-BR-04, WL-BR-06 | `rescheduleService` |
| RS-BR-04 | Chỉ được nhả lịch cũ khi còn `>= 120` phút trước giờ khám (`RESCHEDULE_MIN_NOTICE_MINUTES`). Áp dụng cả đổi tay lẫn tự động; không áp dụng cho nhân viên đổi tay. | `[CẦN XÁC NHẬN]` đề xuất của AI | `rescheduleService`, truy vấn ghép |
| RS-BR-05 | Giờ mới còn `>= 30` phút mới tới giờ khám (`OFFER_MIN_LEAD_MINUTES`). | Kế thừa WL-BR-03 | `rescheduleService` |
| RS-BR-06 | Giờ mới không trùng lịch hoạt động khác hoặc đề xuất `pending` của bệnh nhân; lịch đang được đổi **không** tính là trùng. | Kế thừa WL-BR-10 | `rescheduleService`, truy vấn ghép |
| RS-BR-07 | Bệnh nhân tự đổi tối đa `2` lần cho một chuỗi lịch (`RESCHEDULE_MAX_PER_APPOINTMENT`). Đổi tự động và nhân viên đổi không tính. | `[CẦN XÁC NHẬN]` đề xuất của AI | `rescheduleService` |
| RS-BR-08 | Đổi lịch là **nguyên tử**: hủy lịch cũ + mở giờ cũ + tạo lịch mới (`booked`, chờ xác nhận lại). Lỗi ở bất kỳ bước nào thì không có gì thay đổi. | Constitution V | `rescheduleService`, `offerService` |
| RS-BR-09 | Giờ được giải phóng do đổi lịch kích hoạt điều phối danh sách chờ (WL-BR-03…09). | Kế thừa WL-BR-03 | route (sau commit) |
| RS-BR-10 | Yêu cầu khám sớm gắn với đúng một lịch; mỗi lịch tối đa một yêu cầu đang hoạt động; vẫn tuân luật một yêu cầu/(bệnh nhân, chuyên khoa, bác sĩ); mức ưu tiên mặc định `normal`, chỉ nhân viên đổi. | Kế thừa AC-01.1, WL-BR-02 | `rescheduleService`, DB index |
| RS-BR-11 | Yêu cầu khám sớm chỉ nhận giờ **bắt đầu sớm hơn** giờ của lịch đang giữ. Hệ quả: chuỗi dây chuyền luôn dừng, không thể lặp vòng. | Suy từ mục tiêu US-22 | truy vấn ghép, `offerService` |
| RS-BR-12 | Lúc bấm Chấp nhận phải kiểm lại: lịch gốc còn hoạt động, còn sớm hơn, còn đủ thời gian báo trước. | Kế thừa WL-BR-10 | `offerService` |
| RS-BR-13 | Lịch gốc bị hủy hoặc đổi tay thì yêu cầu khám sớm tự đóng, đề xuất đang chờ bị thu hồi, giờ đó chuyển người kế tiếp. | Suy từ RS-BR-10 | `rescheduleService` |
| RS-BR-14 | Bệnh nhân vừa nhả một giờ do đổi lịch thì không được tự động mời lại đúng giờ đó. | Kế thừa tinh thần WL-BR-07 | truy vấn ghép |
| RS-BR-15 | Mỗi lần đổi lịch: thông báo in-app cho bệnh nhân và mọi nhân viên; ghi một dòng lịch sử. | Kế thừa WL-BR-13 | `rescheduleRepository` + service |

## 3. Acceptance Criteria (Given – When – Then)

| ID | US | Luồng | Given | When | Then |
| --- | --- | --- | --- | --- | --- |
| AC-21.1 | 21 | Happy | Có lịch còn 2 ngày; giờ mới trống cùng chuyên khoa | Đổi lịch | Lịch cũ `cancelled`, giờ cũ `available`, lịch mới `booked`, giờ mới `booked` |
| AC-21.2 | 21 | Exception | Lịch của người khác | Đổi lịch | `403`, không đổi gì |
| AC-21.3 | 21 | Exception | Lịch đã hủy hoặc không tồn tại | Đổi lịch | `409` hoặc `404` |
| AC-21.4 | 21 | Exception | Giờ mới đã đặt / đang bị giữ / khác chuyên khoa / chính giờ cũ | Đổi lịch | `409`, lịch cũ giữ nguyên |
| AC-21.5 | 21 | Exception | Lịch cũ còn dưới 120 phút | Bệnh nhân đổi | `409` |
| AC-21.6 | 21 | Exception | Giờ mới bắt đầu trong dưới 30 phút | Đổi lịch | `409` |
| AC-21.7 | 21 | Exception | Giờ mới trùng một lịch khác của bệnh nhân | Đổi lịch | `409` |
| AC-21.8 | 21 | Alternative | Giờ mới chỉ chồng lên chính lịch đang đổi | Đổi lịch | Thành công |
| AC-21.9 | 21 | Exception | Đã tự đổi 2 lần | Đổi lần 3 | `409`; nhân viên đổi vẫn được |
| AC-21.10 | 21 | Exception | Hai người cùng đổi vào một giờ, hoặc một lịch bị đổi hai lần đồng thời | Gửi song song | Đúng một request thắng, request kia `409`, không lỗi `500` |
| AC-22.1 | 22 | Happy | Có lịch đang hoạt động | Đăng ký khám sớm | Tạo yêu cầu chờ gắn lịch, `waiting`, `normal` |
| AC-22.2 | 22 | Exception | Đã có yêu cầu đang hoạt động cho lịch/mục tiêu đó | Đăng ký lại | `409` |
| AC-22.3 | 22 | Exception | Lịch người khác / đã hủy | Đăng ký | `403` / `409` |
| AC-22.9 | 22 | Exception | Lịch đang giữ còn dưới 120 phút | Đăng ký khám sớm | `409` (đề xuất sẽ không bao giờ tới được) |
| AC-22.4 | 22 | Happy | Đã đăng ký; một giờ sớm hơn được mở | Điều phối chạy | Bệnh nhân nhận đề xuất |
| AC-22.5 | 22 | Alternative | Giờ được mở **muộn hơn** lịch đang giữ | Điều phối chạy | Không đề xuất |
| AC-22.6 | 22 | Happy | Đang có đề xuất khám sớm | Chấp nhận | Lịch cũ hủy, lịch mới tạo, yêu cầu `fulfilled` |
| AC-22.7 | 22 | Alternative | Đang có đề xuất khám sớm | Từ chối hoặc hết hạn | Lịch cũ giữ nguyên |
| AC-22.8 | 22 | Exception | Lịch gốc đổi trạng thái sau khi nhận đề xuất | Chấp nhận | `409`, không tạo lịch |
| AC-23.1 | 23 | Happy | Người A chờ khám sớm, người B đang chờ thường | A chấp nhận | Giờ cũ của A được mời cho B |
| AC-23.2 | 23 | Alternative | Ba tầng chờ nối nhau | Một lịch bị hủy | Chuỗi dịch chuyển lần lượt rồi dừng |
| AC-23.3 | 23 | Alternative | Lịch gốc bị hủy khi đang có đề xuất khám sớm | Hủy lịch | Yêu cầu đóng, đề xuất `revoked`, giờ đó mời người kế |
| AC-23.4 | 23 | Alternative | Lịch gốc được đổi tay | Đổi lịch | Yêu cầu khám sớm của lịch cũ tự đóng |
| AC-23.5 | 23 | Alternative | Bệnh nhân vừa đổi đi khỏi giờ X, có yêu cầu chờ khớp X | Điều phối X | Không mời lại người đó |
| AC-24.1 | 24 | Happy | Có lịch đã đổi | Nhân viên xem lịch sử | Thấy người đổi, giờ cũ, giờ mới, kiểu `manual`/`waitlist` |
| AC-24.2 | 24 | Exception | Bệnh nhân | Gọi lịch sử toàn hệ thống | `403`; chỉ xem được lịch sử của mình |
| AC-25.1 | 25 | Happy | Lịch còn dưới 120 phút | Nhân viên đổi hộ | Thành công, có thông báo cho bệnh nhân |

Mã số không hợp lệ (không phải số nguyên dương trong phạm vi `integer`) luôn trả `400`.

**Lịch sử sửa spec**: 2026-12-22 thêm AC-22.9 và quy tắc mã số sau khi case khó HARD-09, HARD-18 phát hiện thiếu.

## 4. Ngoài phạm vi

- Đổi sang chuyên khoa khác (đó là đặt lịch mới).
- Đăng ký khám sớm không tự quét các giờ đang trống sẵn: giữ đúng WL-BR-03 (chỉ kích hoạt khi hủy/mở lại). Giờ đang trống thì bệnh nhân đổi tay (US-21).
- Tự xác nhận lịch mới: nhân viên xác nhận lại như lịch thường.

## 5. Câu hỏi còn mở

1. `[CẦN XÁC NHẬN]` 120 phút báo trước có đúng quy định phòng khám không? (đổi bằng biến môi trường)
2. `[CẦN XÁC NHẬN]` Giới hạn 2 lần tự đổi có phù hợp không? (đổi bằng biến môi trường)
