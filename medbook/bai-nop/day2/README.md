# Tổng kết Day 2 — Yêu cầu & Thiết kế (Waiting List)

**Feature**: `001-waiting-list` (`Quản lý linh hoạt danh sách chờ`)  
**Ngày cập nhật**: 2026-11-26

---

## 1. Checklist cuối ngày (7 mục Day 2)

| STT | Hạng mục Day 2 | Trạng thái | Dẫn chứng |
| :---: | --- | :---: | --- |
| 1 | **Constitution (Nguyên tắc dự án I–VIII)** | ✅ | [medbook/.specify/memory/constitution.md](../../.specify/memory/constitution.md) — Đã thiết lập 8 nguyên tắc bất biến (`I`–`VIII`), ràng buộc kỹ thuật (Node.js 20, Express 4, PostgreSQL 16, SQL thuần, quyền sở hữu ở service, tiếng Việt) và tiêu chí hoàn thành. |
| 2 | **Phân tích yêu cầu thô & câu hỏi làm rõ** | ✅ | [01-clarification-questions.md](./01-clarification-questions.md) — Kèm bộ tài liệu phân tích BA: [BusinessProblem.md](./BusinessProblem.md), [BusinessRules.md](./BusinessRules.md), [UserStories.md](./UserStories.md), [AcceptanceCriteria.md](./AcceptanceCriteria.md), [PrioritizedBacklog.md](./PrioritizedBacklog.md), [RequirementReview.md](./RequirementReview.md). |
| 3 | **Đặc tả yêu cầu (`spec.md`) & làm rõ (`Clarifications`)** | ✅ | [specs/001-waiting-list/spec.md](../../specs/001-waiting-list/spec.md) — Đầy đủ 4 User Stories (`P1`–`P3`), Edge Cases, 14 Functional Requirements (`FR-001`–`FR-014` gắn mã `WL-BR-01`–`WL-BR-14`), Key Entities và 5 Success Criteria (`SC-001`–`SC-005`). |
| 4 | **Nhật ký lỗi AI & đối chiếu hiện trạng (`02-ai-errors-log.md`)** | ✅ | [02-ai-errors-log.md](./02-ai-errors-log.md) — Ghi nhận các điểm sai/thiếu khi đối chiếu với bối cảnh hệ thống MedBook hiện có. |
| 5 | **Kế hoạch kỹ thuật, Data Model, API Contracts & Architecture Blueprint** | ✅ | [plan.md](../../specs/001-waiting-list/plan.md), [research.md](../../specs/001-waiting-list/research.md) (chọn Phương án B: Offer Engine in-process + PostgreSQL + `setInterval` sweeper), [data-model.md](../../specs/001-waiting-list/data-model.md), [contracts/waiting-list-api.md](../../specs/001-waiting-list/contracts/waiting-list-api.md), [quickstart.md](../../specs/001-waiting-list/quickstart.md), [04-architecture-blueprint.md](./04-architecture-blueprint.md), và bản đầy đủ 5 bước `WB-2`: [Activity2-Architecture-and-System-Design.md](./Activity2-Architecture-and-System-Design.md). |
| 6 | **Checklist chất lượng yêu cầu (`/speckit-checklist`)** | ✅ | [checklists/requirements.md](../../specs/001-waiting-list/checklists/requirements.md) (built-in spec quality) và [checklists/waiting-list.md](../../specs/001-waiting-list/checklists/waiting-list.md) (32 mục `CHK001`–`CHK032` kiểm tra đầy đủ, rõ ràng, nhất quán, đo được cho chọn ứng viên, vòng đời offer, đồng thời, thông báo, quyền sở hữu). |
| 7 | **Rà soát toàn bộ yêu cầu + kiến trúc & sửa phát hiện Critical/High** | ✅ | [03-requirement-review-notes.md](./03-requirement-review-notes.md) — Đã rà soát mâu thuẫn, gap, tính khả thi Phương án B và tuân thủ Constitution `I`–`VIII`; đã sửa các phát hiện `Critical`/`High` trong [spec.md](../../specs/001-waiting-list/spec.md) và [plan.md](../../specs/001-waiting-list/plan.md). |

---

## 2. Các câu hỏi mở còn lại (không tự trả lời)

1. **Đối tượng nhận thông báo phía nhân viên (`G-05`)**: Các thông báo `waitlist_empty`, `waitlist_no_candidate`, `waitlist_slot_filled` sẽ gửi cho **tất cả** tài khoản `staff` đang hoạt động hay chỉ gửi cho một tài khoản/nhóm nhân viên cụ thể?
2. **Giới hạn số lượng yêu cầu chờ của một bệnh nhân**: Một bệnh nhân được phép tạo tối đa bao nhiêu `WaitingListEntry` đang hoạt động (`waiting`/`offered`) trên **các** chuyên khoa hoặc bác sĩ khác nhau cùng lúc, hay không giới hạn?
3. **Ngưỡng từ chối / hết hạn liên tiếp**: Khi bệnh nhân từ chối (`declined`) hoặc để hết hạn (`expired`) nhiều lần liên tiếp trên các slot khác nhau, yêu cầu chờ có giữ trạng thái `waiting` vô thời hạn hay sẽ tự đóng sau `N` lần?
4. **Độ trễ sweeper cho `SC-002` (`A-03`)**: Độ trễ hết hạn thực tế tối đa bằng 1 chu kỳ quét sweeper (`OFFER_SWEEP_INTERVAL_MS`, mặc định `15 giây`) sau mốc `X` phút có được chấp nhận là đạt tiêu chí `SC-002` không?
5. **Đồng bộ tài liệu phụ sau chỉnh sửa `spec.md`/`plan.md`**: Có cần cập nhật đồng bộ ngay các ghi chú/enum cũ trong [checklists/requirements.md](../../specs/001-waiting-list/checklists/requirements.md) (Notes dòng 35–36), [data-model.md](../../specs/001-waiting-list/data-model.md) và [contracts/waiting-list-api.md](../../specs/001-waiting-list/contracts/waiting-list-api.md) (`WaitingListEntry.status` bỏ `'expired'`) trước khi chuyển sang bước `tasks.md` không?
6. **Xác nhận các quy tắc bổ sung từ rà soát (Constitution VI)**: Các quy ước vừa bổ sung vào `spec.md` ở bước rà soát (`APP_TIMEZONE = Asia/Ho_Chi_Minh`, lọc `desired_date_from..to`, chặn `expired` nhận lại cùng slot, từ chối `403` nếu bệnh nhân tự truyền `priority != 'normal'`) có cần Product Owner/Human xác nhận lại chính thức trước khi đóng băng Day 2 (`day2-frozen`) không?
