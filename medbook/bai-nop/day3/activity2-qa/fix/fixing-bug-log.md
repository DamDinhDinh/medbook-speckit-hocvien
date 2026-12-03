# Fixing Bug Log — Round Fix Bug (`001-waiting-list`)

> **Ngày thực hiện:** 2026-12-03  
> **Nguồn yêu cầu:** [test-analysis-report.md](../test-analysis-report.md) (§2, §5, §7)  
> **Phạm vi:** Chỉ sửa các defect mức `High` đã được Human phê duyệt bắt buộc sửa (`DEF-01`, `DEF-02`). Không sửa `OBS-01` (mức `Low`, đã được chấp nhận ở §7).

---

## 1. Bug đã được fix

### `DEF-01` (Severity: High — `QA-API-04`)
- **Mô tả lỗi:** Backend không bắt buộc `priorityReason` khi `staff` gọi `POST /api/waiting-list` hoặc `PATCH /api/waiting-list/:id/priority` với `priority` là `'high'` hoặc `'urgent'` (trả về `201`/`200` thay vì `400`).
- **Cách khắc phục:**
  - Thêm helper dùng chung `normalizePriorityReason(value)` và `assertPriorityReasonRequired(priority, priorityReason)` trong `waitingListService.js`.
  - Khi `priority` thuộc `high` hoặc `urgent` mà `priorityReason` rỗng, chỉ chứa khoảng trắng, hoặc `null`/`undefined`, service ném `httpError(400, "Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp")`.
  - Trong `createEntry`: kiểm tra trong nhánh `staff` sau khi chuẩn hóa `priority` và `priorityReason`.
  - Trong `updatePriority`: kiểm tra sau bước xác thực tồn tại (`404`) và trạng thái chưa đóng (`409`), trước khi ghi xuống repository. Khi đổi về `normal` không truyền `priorityReason`, hệ thống vẫn cho phép cập nhật bình thường.

### `DEF-02` (Severity: High — `QA-E2E-03`)
- **Mô tả lỗi:** Đồng hồ đếm ngược trên thẻ đề xuất bệnh nhân bị đứng ở giá trị khởi tạo ngay sau khi đăng nhập, không chuyển sang `'Đã hết hạn'` và không vô hiệu hóa nút `Chấp nhận` / `Từ chối` cho đến chu kỳ polling kế tiếp (`15000ms`).
- **Nguyên nhân gốc:** `loadAfterLogin()` gọi `await loadAll()` (tạo `offerCountdownTimer` trong `loadMyOffers()`) rồi gọi ngay `startPolling()`, trong khi `startPolling()` gọi `stopPolling()`, và `stopPolling()` lại gọi `stopOfferCountdown()` làm xóa mất timer đếm ngược vừa tạo.
- **Cách khắc phục:**
  - Tách helper nội bộ `clearPollTimer()` trong `main.js` để chỉ xóa `pollTimer`.
  - `startPolling()` gọi `clearPollTimer()` thay vì `stopPolling()`, tránh hủy `offerCountdownTimer` do `loadAll()` / `loadMyOffers()` khởi tạo.
  - `stopPolling()` vẫn gọi cả `clearPollTimer()` và `stopOfferCountdown()`, bảo đảm dọn sạch cả hai timer khi người dùng đăng xuất hoặc phiên đăng nhập kết thúc.

### Hạng mục ngoài phạm vi (không thay đổi)
- **`OBS-01` (Low):** Đã được Human chấp nhận ở §7 của `test-analysis-report.md`; giữ nguyên CSS/HTML không chỉnh sửa.

---

## 2. Các file hoặc thành phần đã thay đổi

| File đã thay đổi trong repo | Thành phần / Hàm thay đổi | Mục đích |
| --- | --- | --- |
| [waitingListService.js](../../../../src/services/waitingListService.js) | `REASON_REQUIRED_PRIORITIES`, `normalizePriorityReason`, `assertPriorityReasonRequired`, `createEntry`, `updatePriority` | Bắt buộc `priorityReason` ở tầng service cho mức `high` / `urgent` (`DEF-01`) |
| [main.js](../../../../public/js/main.js) | `clearPollTimer`, `stopPolling`, `startPolling` | Tách vòng đời `pollTimer` khỏi `offerCountdownTimer` khi `startPolling()` chạy sau `loadAll()` (`DEF-02`) |

---

## 3. Business Rules đã hiện thực

- **`WL-BR-02` & `US-04` (Kiểm soát mức ưu tiên y tế):** Đồng bộ ràng buộc bắt buộc có `priorityReason` (không rỗng / không toàn khoảng trắng) ở cả Backend (`POST /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`) lẫn Frontend (`staff.js`) khi `staff` gán hoặc cập nhật mức ưu tiên `high` hoặc `urgent`.
- **`AC-02.3` (`US-02` — Hết hạn đề xuất) & `WL-BR-07`, `WL-BR-08`:** Bảo đảm bộ đếm ngược 1 giây (`offerCountdownTimer`) trên thẻ đề xuất bệnh nhân hoạt động liên tục ngay sau khi đăng nhập, tự cập nhật `'Đã hết hạn'` và vô hiệu hóa nút `Chấp nhận` / `Từ chối` đúng thời điểm `expiresAt` trên UI.

---

## 4. Các giả định (nếu có)

- Thông báo lỗi `400` `"Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp"` phù hợp với hợp đồng API hiện tại của `waitingListService.js` (HTTP `400` kèm `message` tiếng Việt) và khớp với đề xuất trong `test-analysis-report.md` §5.1.
- Trong `updatePriority`, thứ tự kiểm tra `404` (không tìm thấy) và `409` (entry đã `fulfilled`/`cancelled`) được giữ trước bước kiểm tra `priorityReason` (`400`) để giữ nguyên hành vi hiện có của `UT-W7` trong `tests/waitingListService.unit.test.js`.
- Chỉ kiểm chứng tĩnh và unit tests trong môi trường hiện tại do sandbox không kết nối được PostgreSQL (`ECONNRESET` khi chạy integration tests) và chưa chạy trình duyệt Chrome E2E.

---

## 5. Những nội dung còn lại cần thực hiện

1. **Chạy lại Regression Integration & API trên PostgreSQL 16 thật:**
   - Chạy `npm test` trong `medbook/` để xác nhận toàn bộ `160/160` tests (`api.test.js`, `waitlist.test.js`, `*.unit.test.js`) đều Pass.
   - Chạy `qa-api-integration.test.js` (`QA-API-04`) và bổ sung/xác nhận các case `PATCH /api/waiting-list/:id/priority` với `high`/`urgent` thiếu hoặc toàn khoảng trắng `priorityReason` (`400`), có `priorityReason` (`200`), và đổi về `normal` không cần `priorityReason` (`200`).
2. **Chạy lại Regression E2E trên trình duyệt thật (`qa-e2e-chrome.mjs`):**
   - Xác minh `QA-E2E-03` (đồng hồ đếm ngược tick từng giây sau đăng nhập, chuyển `'Đã hết hạn'` và `disabled = true` cho `Chấp nhận`/`Từ chối` khi quá `expiresAt`).
   - Xác minh `QA-E2E-01` (luồng song song & polling `15000ms`), `QA-E2E-04` (Staff tạo `high`/`urgent` có lý do), và `QA-E2E-05` (Logout dọn sạch cả `pollTimer` và `offerCountdownTimer`).
3. **Cập nhật báo cáo QA vòng re-test** sau khi xác nhận `QA-API-04` và `QA-E2E-03` đạt Pass để chốt pha cuối.
