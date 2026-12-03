# Test Analysis Report — Dynamic Appointment Rescheduling & Waiting List Management (`001-waiting-list`)

> **Vai trò:** QA Lead  
> **Ngày phân tích:** 2026-12-03  
> **Đối tượng phân tích:** Feature `001-waiting-list` (MedBook — Node.js + Express + PostgreSQL 16 + Vanilla JS SPA)  
> **Tài liệu đầu vào:**
> - **Test Execution Report:** [test-execution-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-execution-report.md), [medbook-npm-test.log](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/evidence/api/medbook-npm-test.log), [qa-api-integration.log](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/evidence/api/qa-api-integration.log)
> - **Business Context:** [qa-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/qa-context.md), [BusinessRules.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/BusinessRules.md), [AcceptanceCriteria.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/AcceptanceCriteria.md), [UserStories.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day2/UserStories.md)
> - **Development Package:** [03-testing-package.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-testing-package.md), [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js), [patient.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/patient.js), [main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js)

---

## 1. Test Execution Summary

Tổng hợp kết quả thực thi kiểm thử trên 3 lớp (PostgreSQL 16 thật + Google Chrome `155.0.8059.84` ở 2 độ phân giải `1440x900` Desktop và `390x844` Mobile):

| Lớp kiểm thử | Bộ test | Tổng ca | Pass | Fail | Tỷ lệ Pass | Ghi chú |
| --- | --- | :---: | :---: | :---: | :---: | --- |
| **Regression & Unit + Integration (Dev)** | `npm test` (`api.test.js`, `waitlist.test.js`, `*.unit.test.js`) | 160 | 160 | 0 | 100% | `14/14` API cũ, `32/32` waitlist integration, `114/114` unit tests |
| **QA Lớp 1 & 2 — API, Contract & Restart Smoke** | `qa-api-integration.test.js` | 6 | 5 | 1 | 83.3% | Fail tại `QA-API-04` (`DEF-01`) |
| **QA Lớp 3 — E2E Trình duyệt thật** | `qa-e2e-chrome.mjs` | 9 | 8 | 1 | 88.9% | Fail tại `QA-E2E-03` (`DEF-02`); ghi nhận thêm `OBS-01` ở `QA-E2E-07`, `QA-E2E-09` |
| **Tổng cộng** | | **175** | **173** | **2** | **98.9%** | **2 Defects (`DEF-01`, `DEF-02`) + 1 Observation (`OBS-01`)** |

**Các vùng nghiệp vụ đã được xác minh đạt yêu cầu:**
- Luồng cốt lõi `US-01` (đăng ký chờ, chống trùng `409`, tự hủy, phân quyền `403`, validate `400`/`404`), `US-03` (kích hoạt điều phối `>= 30` phút theo `Asia/Ho_Chi_Minh`, xếp hạng `(priority DESC, created_at ASC, id ASC)`, hàng chờ trống, hết ứng viên, nhân viên chặn slot `revoked`), `US-05` (thông báo in-app, polling `15000ms`, badge chưa đọc), `US-07` (cấu hình env), tranh chấp đồng thời (`FOR UPDATE`, `UNIQUE INDEX`), bảo mật XSS trên UI, Light/Dark theme, và hồi quy `14/14` API cũ (`WL-BR-14` / `FR-014`).
- Riêng `US-02` (`AC-02.3` — hết hạn ở lớp UI) và `US-04` (`WL-BR-02` — validate `priorityReason` ở Backend) còn defect cần xử lý.

---

## 2. Defects Identified

| Defect ID | Mức độ (Severity) | Ca phát hiện | Mô tả tóm tắt | Vị trí liên quan |
| --- | :---: | --- | --- | --- |
| **DEF-01** | **High** | `QA-API-04` | Backend không bắt buộc `priorityReason` khi `staff` gọi `POST /api/waiting-list` hoặc `PATCH /api/waiting-list/:id/priority` với `priority` là `'high'` hoặc `'urgent'` (trả `201`/`200` thay vì `400`). | [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js#L89-L102), [#L173-L206](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js#L173-L206) |
| **DEF-02** | **High** | `QA-E2E-03` | Đồng hồ đếm ngược trên thẻ đề xuất bệnh nhân bị đứng ở giá trị khởi tạo (ví dụ `Còn 00:01`) sau khi đã quá `expiresAt`, không chuyển thành `'Đã hết hạn'` và không vô hiệu hóa nút `Chấp nhận` / `Từ chối` cho đến chu kỳ polling kế tiếp (`15s`). | [main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js#L69-L70), [#L172-L173](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js#L172-L173), [patient.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/patient.js#L272-L338) |
| **OBS-01** | **Low** | `QA-E2E-07`, `QA-E2E-09` | Một số `<select>` bị cắt nhẹ nhãn tiếng Việt (`"Khám trực tiế"`, `"Tất cả chuyên k"`, `"Tất cả trạng th"`); trên Staff Mobile `390x844` nút `Hủy` ở card Lịch hẹn sát mép phải; `#toast` nổi đè nhẹ lên card đầu khi mới đăng nhập. | [styles.css](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/styles.css), [index.html](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/index.html#L235-L248) |

---

## 3. Impact Assessment

### 3.1. `DEF-01` — Severity: **High**
- **Business Rule & AC bị ảnh hưởng:**
  - `WL-BR-02` (Kiểm soát mức ưu tiên y tế) & `US-04` (Staff Management) — theo quyết định đã chốt ở §8.1.3 trong [qa-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/qa-context.md#L186), **cả UI và Backend đều phải bắt buộc nhập `priorityReason`** khi gán hoặc đổi mức ưu tiên lên `high` hoặc `urgent`.
- **Tác động nghiệp vụ & kỹ thuật:**
  - Bất kỳ client nào gọi API trực tiếp (integration script, công cụ nội bộ, hoặc request bỏ qua UI validation) đều có thể tạo/nâng mức ưu tiên `urgent`/`high` mà không có lý do y tế, làm mất tính giải trình (auditability) và công bằng trong xếp hạng hàng chờ.
  - Không làm hỏng dữ liệu DB hoặc crash hệ thống, nhưng vi phạm trực tiếp quy tắc kiểm soát ưu tiên y tế đã cam kết.

### 3.2. `DEF-02` — Severity: **High**
- **Business Rule & AC bị ảnh hưởng:**
  - `AC-02.3` (`US-02` — Timeout / Hết hạn đề xuất), đồng thời ảnh hưởng trải nghiệm thực thi `WL-BR-07` & `WL-BR-08`.
- **Tác động nghiệp vụ & kỹ thuật:**
  - Trên trình duyệt thật ngay sau khi đăng nhập, bộ đếm ngược không chạy theo từng giây; người dùng thấy đề xuất vẫn còn hạn (`Còn 00:01`) và vẫn bấm được nút `Chấp nhận` dù đã quá hạn, dẫn đến gặp lỗi `409` ngoài ý muốn.
  - **Điểm giảm nhẹ rủi ro:** Backend (`offerService.js` / `acceptOffer`) vẫn kiểm tra cứng `expires_at > now()`, trả về `409` tiếng Việt chuẩn (`'Đề xuất đã hết hạn hoặc không còn hiệu lực'`) và sweeper vẫn chuyển tiếp sang ứng viên kế tiếp đúng thiết kế, nên **không xảy ra lỗi toàn vẹn dữ liệu hay double-booking**. Tuy nhiên về mặt trải nghiệm người dùng và đồng bộ trạng thái UI theo `AC-02.3`, đây là lỗi chức năng mức High.

### 3.3. `OBS-01` — Severity: **Low**
- **Business Rule & AC bị ảnh hưởng:** Không vi phạm Business Rule hay AC chức năng nào; ảnh hưởng nhẹ đến khả năng đọc (readability) và thẩm mỹ UI trên màn hình hẹp (`390x844`) và một số ô `<select>`.
- **Tác động:** Không cản trở thao tác chính (`scrollWidth <= innerWidth`, không tràn ngang, tất cả nút vẫn bấm được).

---

## 4. Possible Root Causes

### 4.1. Nguyên nhân của `DEF-01`
Kiểm tra trực tiếp [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js):
1. Trong `createEntry` (dòng `89-102`): code đã parse `priority` và chuẩn hóa `priorityReason` (`trimmed || null`), nhưng **thiếu điều kiện kiểm tra** khi `priority === "high" || priority === "urgent"` mà `!priorityReason`.
2. Trong `updatePriority` (dòng `173-206`): code đã kiểm tra `VALID_PRIORITIES.has(priority)` và chuẩn hóa `priorityReason`, nhưng **thiếu cùng điều kiện kiểm tra bắt buộc `priorityReason`** khi `priority === "high" || priority === "urgent"`.
- Lý do: Ở giai đoạn trước, validation này chỉ mới được triển khai ở tầng UI (`staff.js`), chưa được đồng bộ xuống tầng service của Backend.

### 4.2. Nguyên nhân của `DEF-02`
Kiểm tra trực tiếp [main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js) và [patient.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/patient.js):
1. Trong `loadAfterLogin()` ([main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js#L172-L173)), thứ tự gọi là:
   - `await loadAll();` → gọi `loadMyOffers()`, hàm này render thẻ offer và khởi tạo `offerCountdownTimer = window.setInterval(..., 1000)` ([patient.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/patient.js#L336)).
   - Ngay sau đó gọi `startPolling();` ([main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js#L69-L70)).
2. Hàm `startPolling()` gọi `stopPolling()` ở dòng đầu tiên, và `stopPolling()` lại gọi `stopOfferCountdown()` ([main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js#L66)).
3. Hệ quả: `offerCountdownTimer` vừa được `loadAll()` tạo ra bị `startPolling()` **xóa ngay lập tức**, khiến đồng hồ đếm ngược bị đóng băng hoàn toàn cho đến khi chu kỳ polling tiếp theo (`15000ms`) chạy lại `loadMyOffers()`.

### 4.3. Nguyên nhân của `OBS-01`
- Độ rộng tối thiểu (`min-width` / `flex` / `grid` column) của các `<select>` trong `.newslot-times` và thanh filter của Staff chưa đủ chứa toàn bộ chuỗi tiếng Việt dài, và padding/margin vùng nút hành động trên card Mobile (`390x844`) còn chật.

---

## 5. Regression Testing Recommendations

### 5.1. Hướng xử lý đề xuất
- **Với `DEF-01`:** Thêm helper kiểm tra dùng chung trong [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js) cho cả `createEntry` (khi `user.role === "staff"`) và `updatePriority`: nếu `priority === "high" || priority === "urgent"` mà `priorityReason` rỗng/`null` → `throw httpError(400, "Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp")`.
- **Với `DEF-02`:** Tách trách nhiệm quản lý timer giữa `stopPolling()` và `stopOfferCountdown()`:
  - Chỉ gọi `stopOfferCountdown()` khi logout hoặc trong chính `loadMyOffers()` trước khi tạo interval mới; **không** gọi `stopOfferCountdown()` bên trong `startPolling()` sau `loadAll()`, hoặc gọi `startPolling()` trước `loadAll()`.
- **Với `OBS-01`:** Điều chỉnh CSS grid/flex cho `<select>` và action bar trên Mobile (`@media (max-width: ...)`), đảm bảo text không bị cắt và nút `Hủy` có khoảng thở mép phải.

### 5.2. Regression Tests cần thực hiện sau khi sửa
1. **Unit & API Regression (`npm test` + `qa-api-integration.test.js`):**
   - Chạy lại toàn bộ `160` tests hiện có (`npm test`) để bảo đảm không ảnh hưởng `api.test.js` (`14/14`), `waitlist.test.js` (`32/32`) và `114` unit tests.
   - Chạy lại `QA-API-04` và bổ sung thêm case cho `PATCH /api/waiting-list/:id/priority` với cả `high` và `urgent` (thiếu `priorityReason` hoặc toàn khoảng trắng → `400`; có `priorityReason` → `200`; đổi về `normal` không cần `priorityReason` → `200`).
2. **E2E Regression trên trình duyệt thật (`qa-e2e-chrome.mjs`):**
   - Chạy lại **`QA-E2E-03`** (Desktop): xác minh đồng hồ đếm ngược tick từng giây ngay sau khi đăng nhập, chuyển về `'Đã hết hạn'` khi quá `expiresAt`, và vô hiệu hóa (`disabled = true`) cả 2 nút `Chấp nhận` và `Từ chối`.
   - Chạy lại **`QA-E2E-01`** (Desktop & Mobile): xác minh luồng song song và polling `15s` vẫn hoạt động bình thường.
   - Chạy lại **`QA-E2E-04`** (Staff UI tạo `high`/`urgent` có lý do) và **`QA-E2E-05`** (Logout dọn sạch `offerCountdownTimer` & `pollTimer`, không rò rỉ timer sang phiên đăng nhập mới).
   - Nếu sửa `OBS-01`: chụp lại ảnh đối chiếu **`QA-E2E-07`** và **`QA-E2E-09`** trên Desktop (`1440x900`) và Mobile (`390x844`) cả Light & Dark theme.

---

## 6. Open Issues

1. **Cross-browser coverage:** Toàn bộ E2E hiện mới chạy trên Google Chrome (`155.0.8059.84`), chưa thực thi trên Firefox, Safari hoặc Microsoft Edge.
2. **E2E kịch bản giữ nhiều offer `pending` đồng thời (`C-2`):** Backend đã có unit/integration coverage, nhưng chưa có kịch bản E2E riêng kiểm tra giao diện Patient khi hiển thị đồng thời nhiều thẻ `.offer-card--pending` và nhiều bộ đếm ngược chạy song song.
3. **Khả năng phục hồi sweeper khi tắt server đột ngột (`Issue 4`):** Mới xác minh ở mức smoke test sau restart (`QA-INT-07`), `shutdown()` trong `server.js` vẫn chưa chờ tick `sweepExpiredOffers()` đang chạy dở kết thúc trước khi thoát process.
4. **Hạng mục ngoài phạm vi (`Out of Scope`):** Thông báo SMS/Email/Push, màn hình riêng cho Bác sĩ/Admin, và xác thực production thay thế `X-Demo-User-Id` vẫn giữ nguyên theo phạm vi đã thống nhất ở `qa-context.md`.

---

## 7. Quyết định của Human về xử lý Defect

- **Các Defect mức `High` (`DEF-01`, `DEF-02`):** **Bắt buộc sửa** và chạy lại các ca regression liên quan (`npm test`, `QA-API-04`, `QA-E2E-01`, `QA-E2E-03`, `QA-E2E-04`, `QA-E2E-05`) trước khi chuyển sang pha cuối.
- **Defect/Observation mức `Low` (`OBS-01`):** **Chấp nhận** (không chặn chuyển pha cuối; giữ làm mục cải thiện UI cho vòng sau nếu cần).
