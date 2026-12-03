# Unit Test Report — Round Fix Bug (`001-waiting-list`: `DEF-01`, `DEF-02`)

**Feature:** `001-waiting-list` | **Ngày:** 2026-12-03  
**Nguồn:** [fixing-bug-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/fix/fixing-bug-log.md), [test-execution-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-execution-report.md)

---

## 1. Source test & Kết quả thực thi

| File | Phạm vi trong coding task | Test mới bổ sung | Tổng test trong file |
| --- | --- | --- | --- |
| [waitingListService.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitingListService.unit.test.js) | `DEF-01`: `createEntry` & `updatePriority` trong [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js) | `3` (`UT-W10`…`UT-W12`) | `12` (`UT-W1`…`UT-W12`) |
| [frontendWaitlist.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/frontendWaitlist.unit.test.js) | `DEF-02`: `clearPollTimer`, `startPolling`, `stopPolling`, `loadAfterLogin` trong [main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js) | `2` (`UT-M2`…`UT-M3`) | `21` |

- **Thực thi Unit Test phạm vi sửa:** `node --test tests/waitingListService.unit.test.js tests/frontendWaitlist.unit.test.js` → **33/33 pass** (`12` + `21`).
- **Thực thi toàn bộ Unit Test:** `node --test tests/*.unit.test.js` → **119/119 pass**, `0` fail, `0` skipped.
- **Lint:** `npm run lint` (`eslint .`) → **pass** (exit code `0`).
- **Lưu ý môi trường:** `npm test` đầy đủ (bao gồm `tests/api.test.js`, `tests/waitlist.test.js`) chưa chạy được trong sandbox do không kết nối PostgreSQL (`read ECONNRESET`).

---

## 2. Các scenarios đã kiểm thử

### 2.1. `DEF-01` — Ràng buộc `priorityReason` ở Backend (`waitingListService.js`)

| ID | Scenario được kiểm thử | Business Rule / AC | Expected behavior | Dependency cần mock |
| --- | --- | --- | --- | --- |
| **UT-W10** | `staff` gọi `createEntry` với `priority` là `"high"` hoặc `"urgent"` nhưng `priorityReason` là `undefined`, `null`, `""`, hoặc chuỗi chỉ gồm khoảng trắng (`"   \t\n  "`) | `WL-BR-02`, `US-04`, `QA-API-04` | Ném `httpError` status `400` với thông điệp `"Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp"`; không gọi `waitingListRepository.create` | `src/db/pool`, `waitingListRepository`, `offerRepository`, `notificationRepository`, `doctorRepository`, `userRepository` (qua `require.cache`) |
| **UT-W11** | `staff` gọi `createEntry` với `priority = "normal"` và `priorityReason = "   "` (chỉ khoảng trắng) | `WL-BR-02`, `US-04` | Tạo entry thành công; `priorityReason` được chuẩn hóa về `null` và `priorityUpdatedBy = null` | Như trên |
| **UT-W12** | `updatePriority` với entry không tồn tại (`null`), entry đã đóng (`cancelled`), entry `"waiting"` đổi sang `"high"`/`"urgent"` thiếu/rỗng/`null` `priorityReason`, và đổi về `"normal"` không truyền `priorityReason` | `WL-BR-02`, `US-04`, `QA-API-04` | Giữ đúng thứ tự kiểm tra `404` → `409` → `400` (thiếu lý do khi `high`/`urgent`, không gọi `waitingListRepository.updatePriority`); đổi về `"normal"` không truyền lý do vẫn cập nhật thành công với `priorityReason: null` | Như trên |

### 2.2. `DEF-02` — Bảo toàn `offerCountdownTimer` khi `startPolling()` (`main.js`)

| ID | Scenario được kiểm thử | Business Rule / AC | Expected behavior | Dependency cần mock |
| --- | --- | --- | --- | --- |
| **UT-M2** | Bệnh nhân đăng nhập (`loadAfterLogin()`) khi có đề xuất `pending`; `loadAll()`/`loadMyOffers()` tạo `offerCountdownTimer` (`1000ms`), ngay sau đó `startPolling()` tạo `pollTimer` (`15000ms`); kích hoạt tick của `offerCountdownTimer` khi `expiresAt` đã qua | `AC-02.3`, `WL-BR-07`, `WL-BR-08`, `QA-E2E-03` | `startPolling()` không gọi `clearInterval` lên `offerCountdownTimer` vừa tạo; khi tick chạy sau `expiresAt`, nhãn đổi thành `"Đã hết hạn"`, hai nút `[data-accept-offer]` và `[data-decline-offer]` chuyển `disabled = true`, và timer tự dừng | DOM harness (`MockElement`, `window.setInterval` / `clearInterval`, `fetch` giả lập `/api/*`, `state`) |
| **UT-M3** | Đã có `offerCountdownTimer`, gọi `startPolling()` lần 1, gọi lại `startPolling()` lần 2, rồi gọi `stopPolling()` | `WL-BR-13`, `AC-02.3` | Lần gọi `startPolling()` thứ 2 chỉ `clearInterval` `pollTimer` cũ, giữ nguyên `offerCountdownTimer`; `stopPolling()` dọn sạch cả `pollTimer` lẫn `offerCountdownTimer` | Như trên |

---

## 3. Business Rules và Acceptance Criteria đã bao phủ

- **`WL-BR-02` & `US-04` (`DEF-01`):** Đã bao phủ đầy đủ 2 điểm nhập liệu backend của `staff` (`createEntry` cho `POST /api/waiting-list` và `updatePriority` cho `PATCH /api/waiting-list/:id/priority`) với cả 2 mức bắt buộc lý do (`high`, `urgent`), các biến thể giá trị rỗng (`undefined`, `null`, `""`, khoảng trắng), mức `normal` không cần lý do, và thứ tự lỗi `404`/`409`/`400`.
- **`AC-02.3`, `WL-BR-07`, `WL-BR-08`, `WL-BR-13` (`DEF-02`):** Đã bao phủ luồng `loadAfterLogin()` → `loadAll()` → `startPolling()`, xác minh tách riêng vòng đời `pollTimer` (`clearPollTimer()`) khỏi `offerCountdownTimer`, đảm bảo đồng hồ tự tick đến `"Đã hết hạn"` + vô hiệu hóa nút `Chấp nhận` / `Từ chối`, và vẫn dọn sạch cả hai timer khi `stopPolling()`.
- **Đối chiếu tính đúng và đủ của bản fix:** Không phát sinh lỗ hổng logic ở 2 file đã sửa (`waitingListService.js`, `main.js`); các yêu cầu ngoài phạm vi (`OBS-01`) không bị chạm tới.

---

## 4. Các dependency được mock

| File test | Dependency được mock | Cơ chế mock | Lý do |
| --- | --- | --- | --- |
| `waitingListService.unit.test.js` | `src/db/pool`, `waitingListRepository`, `offerRepository`, `notificationRepository`, `doctorRepository`, `userRepository` | Ghi đè `require.cache` trước khi nạp `waitingListService` | Cô lập logic service khỏi PostgreSQL và ghi nhận lời gọi `createCalls` / `updatePriorityCalls` |
| `frontendWaitlist.unit.test.js` | `window.setInterval`, `window.clearInterval`, `fetch`, `document` / DOM elements | Harness DOM giả lập (`MockElement`, mảng `intervals` & `clearedIntervals`, bảng route `fetch`) | Kiểm soát chính xác timer ID, thời điểm kích hoạt callback interval và trạng thái DOM mà không cần trình duyệt thật |

---

## 5. Những trường hợp chưa được kiểm thử & Khó kiểm thử

1. **Tích hợp HTTP + PostgreSQL thật cho `DEF-01` (`QA-API-04`):** Unit test đã mock repository nên chưa kiểm chứng lại chuỗi middleware Express (`requireAuth`, `requireRole("staff")`, route handler) cùng PostgreSQL 16 thật. Cần chạy lại `qa-api-integration.test.js` và `npm test` khi có PostgreSQL.
2. **E2E trình duyệt Chrome thật cho `DEF-02` (`QA-E2E-03`):** Unit test mô phỏng `window.setInterval` bằng harness nên chưa thay thế được kiểm thử thời gian thực trên trình duyệt thật (Chrome `1440x900` / `390x844` với `qa-e2e-chrome.mjs`).
3. **Ngoài phạm vi coding task:** `OBS-01` (CSS/HTML mức `Low`, đã được chấp nhận ở §7 `test-analysis-report.md`) không thuộc phạm vi fix và không tạo unit test.

---

## 6. Các giả định và hạn chế

- **Giả định về `updatePriority`:** Giữ nguyên thứ tự kiểm tra `404` (không tìm thấy) và `409` (entry `fulfilled`/`cancelled`) trước kiểm tra `400` thiếu `priorityReason`, khớp với hợp đồng hiện hữu của `UT-W7` và `fixing-bug-log.md` §4.
- **Hạn chế của DOM/Timer mock:** Harness `frontendWaitlist.unit.test.js` không tự chạy timer theo thời gian thực mà kích hoạt `interval.fn()` thủ công; do đó hành vi phụ thuộc đúng vào việc `main.js` gọi `window.setInterval` / `window.clearInterval` thông qua `window`.
