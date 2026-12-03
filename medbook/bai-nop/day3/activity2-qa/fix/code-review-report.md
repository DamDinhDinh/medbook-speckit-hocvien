# Code Review Report — Round Fix Bug (`001-waiting-list`: `DEF-01`, `DEF-02`)

> **Ngày review:** 2026-12-03  
> **Đối tượng review:** Bản fix `DEF-01`, `DEF-02` (commit `d4e3c62`) và Unit Tests bổ sung (commit `6a0950d`)  
> **Tài liệu đối chiếu:** [fixing-bug-log.md](./fixing-bug-log.md), [unit-test-report.md](./unit-test-report.md), [test-analysis-report.md](../test-analysis-report.md)

---

## 1. Kết luận tổng quan

- **Đánh giá bản fix (`d4e3c62`, `6a0950d`):** Đạt yêu cầu, tuân thủ `WL-BR-02`, `US-04`, `AC-02.3`, `WL-BR-07`, `WL-BR-08`, `WL-BR-13`.
- **Lỗi mới / Regression do bản fix gây ra:** **Không có** (`0` Critical, `0` Major).
- **Các vấn đề mức Minor phát hiện thêm:** Đều là **hành vi/logic có sẵn từ trước** hoặc **độ phủ unit test bổ sung**, không phải lỗi do bản fix gây ra, và đã được xử lý bổ sung ngay sau khi xác nhận.

---

## 2. Chi tiết các vấn đề (Mức Minor — Có sẵn, không phải do bản fix)

### 2.1. Thiếu kiểm tra kiểu chuỗi trong `normalizePriorityReason`
- **Vị trí:** [waitingListService.js](../../../../src/services/waitingListService.js#L16-L23)
- **Mức độ:** Minor (kế thừa từ logic `String(value).trim()` có sẵn trước `d4e3c62`)
- **Tác động:** Nếu client gửi JSON không phải chuỗi (ví dụ `{}`, `true`, `123`), `String(value)` ép kiểu thành `"[object Object]"` hoặc `"true"` và vượt qua kiểm tra `assertPriorityReasonRequired` thay vì trả `400`.
- **Khắc phục đã thực hiện:** Kiểm tra `typeof value !== "string"` trong `normalizePriorityReason` và ném `httpError(400, "Lý do ưu tiên không hợp lệ")`; bổ sung unit test `UT-W13` trong [waitingListService.unit.test.js](../../../../tests/waitingListService.unit.test.js#L451-L485).

### 2.2. Thứ tự kiểm tra `priorityReason` sau `404` / `409` trong `updatePriority`
- **Vị trí:** [waitingListService.js](../../../../src/services/waitingListService.js#L198-L207)
- **Mức độ:** Minor (chủ đích giữ tương thích `UT-W7`)
- **Tác động:** Request `PATCH /api/waiting-list/:id/priority` với `high`/`urgent` thiếu `priorityReason` vẫn thực hiện 1 truy vấn `waitingListRepository.findById(id)` trước khi trả `400`.
- **Quyết định:** Giữ nguyên thứ tự `404` → `409` → `400` để bảo toàn hành vi hợp đồng với `UT-W7` trong [waitingListService.unit.test.js](../../../../tests/waitingListService.unit.test.js#L291-L302).

### 2.3. Độ phủ Unit Test bổ sung (`UT-W12`, `UT-W13`)
- **Vị trí:** [waitingListService.unit.test.js](../../../../tests/waitingListService.unit.test.js#L421-L485)
- **Mức độ:** Minor
- **Tác động:** `UT-W12` trước đó chưa liệt kê trực tiếp `""` trong mảng giá trị rỗng; chưa có assertion riêng xác nhận `patient` gửi `priorityReason` vẫn bị bỏ qua về `null`.
- **Khắc phục đã thực hiện:** Bổ sung `""` vào `UT-W12` và thêm `UT-W13` kiểm tra cả non-string `priorityReason` lẫn luồng `patient`.

### 2.4. `loadMyOffers()` vẫn tạo `offerCountdownTimer` khi mọi offer `pending` đã hết hạn sẵn
- **Vị trí:** [patient.js](../../../../public/js/views/patient.js#L296-L299), [patient.js](../../../../public/js/views/patient.js#L335-L338)
- **Mức độ:** Minor (logic có sẵn từ trước, ngoài phạm vi `d4e3c62`)
- **Tác động:** Nếu toàn bộ đề xuất trả về đã quá `expiresAt`, UI vẫn tạo `setInterval(..., 1000)` thừa 1 nhịp trước khi tự dừng ở tick đầu tiên.
- **Khắc phục đã thực hiện:** Cho `updateOfferCountdowns(list)` trả về `activeCount > 0`, `loadMyOffers()` chỉ tạo `offerCountdownTimer` khi có ít nhất 1 đề xuất còn hạn; bổ sung unit test `UT-M4` trong [frontendWaitlist.unit.test.js](../../../../tests/frontendWaitlist.unit.test.js#L1087-L1116).

---

## 3. Kết quả kiểm chứng sau khi xử lý Minor

- **Unit Tests:** `node --test tests/*.unit.test.js` → **121/121 pass**, `0` fail, `0` skipped.
- **Lint:** `npm run lint` (`eslint .`) → **pass** (exit code `0`).
- **Chưa xác minh trong sandbox (cần môi trường PostgreSQL 16 + Chrome thật):**
  - `npm test` (`api.test.js`, `waitlist.test.js`) và `qa-api-integration.test.js` (`QA-API-04`).
  - `qa-e2e-chrome.mjs` (`QA-E2E-01`, `QA-E2E-03`, `QA-E2E-04`, `QA-E2E-05`).
