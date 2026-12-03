# QA Assessment — Dynamic Appointment Rescheduling & Waiting List Management (`001-waiting-list`)

> **Vai trò:** QA Lead  
> **Ngày đánh giá:** 2026-12-03  
> **Đối tượng đánh giá:** Feature `001-waiting-list` (MedBook — Node.js + Express + PostgreSQL 16 + Vanilla JS SPA)  
> **Nguồn tham chiếu:**
> - **QA Context:** [qa-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/qa-context.md)
> - **Test Execution Report:** [test-execution-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-execution-report.md)
> - **Test Analysis Report (Pre-fix):** [test-analysis-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-analysis-report.md)
> - **Development Handoff (Batch 4):** [development-handoff.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/development-handoff.md)
> - **Hồ sơ Fix & Re-verify:** [fixing-bug-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/fix/fixing-bug-log.md), [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/fix/unit-test-report.md), [code-review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/fix/code-review-report.md)

---

## 1. QA Summary

- **Mục tiêu feature:** Tự động điều phối bệnh nhân từ danh sách chờ vào khung giờ khám (`slot`) trống đột xuất (khi hủy lịch hoặc nhân viên mở lại slot), quản lý đề xuất có thời hạn (`OFFER_TTL_MINUTES = 15`), chống trùng lịch cá nhân/tranh chấp đồng thời, thông báo in-app (`15000ms` polling) và giữ nguyên 16 API cũ của MedBook.
- **Tiến trình QA & Sửa lỗi:**
  1. **Development Handoff:** Toàn bộ 4 batch (`T01`–`T15`) bàn giao **PASS – Ready for QA** ở commit `9065e53` (`160/160` tests pass, `0` lint errors/warnings), kèm khoảng trống đã nhận diện là chưa kiểm thử E2E trên trình duyệt thật.
  2. **QA Vòng 1 ([test-analysis-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-analysis-report.md)):** Thực thi `175` ca trên PostgreSQL 16 thật và Google Chrome `155.0.8059.84`, đạt `173/175` Pass (`98.9%`), phát hiện **2 Defects mức High (`DEF-01`, `DEF-02`)** và **1 Observation mức Low (`OBS-01`)**.
  3. **Fix & Re-verify ([fixing-bug-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/fix/fixing-bug-log.md), [test-execution-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-execution-report.md)):** Development đã sửa triệt để `DEF-01` và `DEF-02` (cùng 4 điểm Minor phát hiện khi review bản fix), bổ sung unit test (`114` → `121` unit tests). QA chạy lại toàn bộ suite sau fix (`7335616`) đạt **182/182 Pass (`100%`), 0 Fail**.
- **Trạng thái chất lượng hiện tại:** Không còn defect mức Critical hoặc High/Major đang mở. Các chức năng cốt lõi, phân quyền, an toàn đồng thời, hồi quy API cũ và E2E trên Chrome Desktop/Mobile (Light & Dark theme) đều đã được xác minh. Chỉ còn một số rủi ro/hạn chế mức thấp và phạm vi ngoài kiểm thử được ghi nhận rõ.

---

## 2. Test Coverage Summary

| Lớp kiểm thử | Công cụ / Bộ test | Tổng ca | Pass | Fail | Phạm vi & Môi trường thực thi |
| --- | --- | :---: | :---: | :---: | --- |
| **Unit Tests (Dev + Fix)** | `node --test tests/*.unit.test.js` | 121 | 121 | 0 | Logic service/repository backend, config env, và frontend (`MockElement` DOM harness). Tăng từ `114` lên `121` sau fix `DEF-01`, `DEF-02` và review Minor. |
| **Regression API cũ** | `tests/api.test.js` | 14 | 14 | 0 | Bảo toàn 16 endpoint hiện có của MedBook trên PostgreSQL 16 thật. |
| **Integration & Concurrency (Dev)** | `tests/waitlist.test.js` (`IT-01`–`IT-32`) | 32 | 32 | 0 | Xếp hạng, múi giờ `Asia/Ho_Chi_Minh`, lead time `30` phút, tạm giữ slot, sweeper, và tranh chấp đồng thời (`Promise.all` + `FOR UPDATE`) trên PostgreSQL 16 thật. |
| **QA Lớp 1 & 2 — API, Contract & Restart Smoke** | `qa-api-integration.test.js` (`QA-API-01`–`06`, `QA-INT-07`) | 6 *(+1 smoke)* | 6 *(+1)* | 0 | Validate input, phân quyền `403`, bắt buộc `priorityReason` (`QA-API-04` Verified Fixed), hợp đồng JSON/notifications, và smoke test restart server (`QA-INT-07`). |
| **QA Lớp 3 — E2E Trình duyệt thật** | `qa-e2e-chrome.mjs` (`QA-E2E-01`–`09`) | 9 | 9 | 0 | Google Chrome `155.0.8059.84` trên Desktop (`1440x900`) & Mobile (`390x844`), Light & Dark theme, `OFFER_TTL_MINUTES=1`, `OFFER_SWEEP_INTERVAL_MS=5000`; `QA-E2E-03` Verified Fixed; **42 ảnh chụp** trong `evidence/{patient,staff}/{desktop,mobile}/`. |
| **Tổng cộng (Sau fix `7335616`)** | `npm test` + `qa-api-integration` + `qa-e2e-chrome` | **182** | **182** | **0** | **Tỷ lệ Pass: 100%** *(Lưu ý: `test-analysis-report.md` vẫn giữ số liệu vòng 1 là `173/175` trước fix; 2 file log `evidence/api/*.log` được dẫn trong `test-execution-report.md` hiện chưa có mặt trong `evidence/` trên repo).* |

---

## 3. Acceptance Criteria Verification

### 3.1. Xác minh theo Business Rules (`WL-BR-01` → `WL-BR-14`)

| Mã BR | Nội dung quy tắc | Trạng thái xác minh | Bằng chứng kiểm thử liên quan | Rủi ro / Hạn chế còn tồn tại |
| --- | --- | :---: | --- | --- |
| **WL-BR-01** | Đăng ký danh sách chờ, chuyên khoa bắt buộc, bác sĩ tùy chọn, chống trùng mục tiêu (`409`) | **Đã xác minh** | `QA-API-01`, `QA-API-02`, `QA-E2E-01`, `QA-E2E-04`, `tests/waitlist.test.js` (`IT-01`–`IT-05`) | Chỉ mới E2E trên Chrome; `OBS-01` làm nhãn `"Khám trực tiế"` trong `#wlPreferredType` bị cắt nhẹ chữ. |
| **WL-BR-02** | Kiểm soát mức ưu tiên (`urgent > high > normal`) & bắt buộc `priorityReason` khi `high`/`urgent` ở cả UI và BE | **Đã xác minh** | `QA-API-03`, `QA-API-04` (Verified Fixed sau `7335616`), `QA-E2E-04`, `UT-W10`–`UT-W13` | Không có rủi ro chức năng còn mở; thứ tự check `404 → 409 → 400` trong `updatePriority` thực hiện 1 query `findById` trước khi trả `400` (chủ đích giữ tương thích `UT-W7`). |
| **WL-BR-03** | Điều kiện kích hoạt (hủy lịch / mở lại slot) & lead time `>= 30` phút theo `Asia/Ho_Chi_Minh` | **Đã xác minh** | `QA-INT-02`, `tests/waitlist.test.js` (`IT-12` timezone, rule tạo slot), `QA-E2E-01`, `QA-E2E-09` | Phụ thuộc cấu hình `APP_TIMEZONE=Asia/Ho_Chi_Minh` đúng khi deploy. |
| **WL-BR-04** | Phù hợp chuyên khoa/bác sĩ/khoảng ngày & xếp hạng `(priority DESC, created_at ASC, id ASC)` | **Đã xác minh** | `QA-INT-01`, `tests/waitlist.test.js`, `QA-E2E-01` | Không có. |
| **WL-BR-05** | Phát hành offer với `expires_at = now() + OFFER_TTL_MINUTES` & thông báo in-app | **Đã xác minh** | `QA-API-05` (`expiresAt` ISO-8601 UTC), `QA-E2E-01`, `QA-E2E-03` | E2E dùng `OFFER_TTL_MINUTES=1` (theo cấu hình rút ngắn đã duyệt ở §8.1.4), không chờ đủ 15 phút thực tế trên UI. |
| **WL-BR-06** | Tạm giữ slot khỏi danh sách công khai & chặn đặt trực tiếp (`409`) khi có offer `pending` | **Đã xác minh** | `QA-INT-03`, `tests/waitlist.test.js`, `slotHoldAndUpdate.unit.test.js` | Chưa có ca E2E riêng kiểm tra thông báo lỗi UI khi một bệnh nhân khác cố bấm đặt đúng slot đang được giữ offer (đã phủ ở API/Integration). |
| **WL-BR-07** | Phản hồi đề xuất: Accept tạo lịch `booked` + `fulfilled`; Decline chuyển tiếp ứng viên kế tiếp | **Đã xác minh** | `QA-INT-04`, `QA-E2E-01`, `QA-E2E-02`, `evidence/patient/desktop/QA-E2E-02/` | Không có. |
| **WL-BR-08** | Hết hạn tự động qua sweeper, trả entry về `waiting`, thông báo & mời người kế tiếp | **Đã xác minh** | `QA-INT-05`, `QA-INT-07` (restart smoke), `QA-E2E-03` (Verified Fixed), `UT-M2`–`UT-M4` | `shutdown()` trong `server.js` chưa đợi tick sweeper đang chạy dở trước khi thoát process (`Issue 4`). |
| **WL-BR-09** | Kết thúc vòng điều phối khi hàng chờ trống / hết ứng viên; mở lại `available` & báo `staff` | **Đã xác minh** | `QA-INT-04` (`IT-24`, `IT-25`, `IT-27`), `tests/waitlist.test.js` | Chưa có ảnh E2E riêng cho kịch bản toàn bộ ứng viên từ chối hết trên UI (đã phủ qua Integration). |
| **WL-BR-10** | Loại trừ ứng viên trùng lịch cá nhân / offer `pending` trùng giờ & check lại lúc Accept (`409`) | **Đã xác minh** | `QA-INT-01`, `tests/waitlist.test.js` | Kịch bản `C-2` (giữ nhiều offer `pending` khác khung giờ) mới phủ ở Backend unit/integration, chưa có kịch bản E2E riêng trên Chrome. |
| **WL-BR-11** | An toàn tranh chấp đồng thời (`FOR UPDATE` + `UNIQUE INDEX`, tối đa 1 lịch hoạt động/slot) | **Đã xác minh** | `QA-INT-06`, `tests/waitlist.test.js` (`IT-26`, `IT-30`–`IT-32`) | Kiểm thử đồng thời bằng `Promise.all` trong integration test; chưa thực hiện load/stress test quy mô lớn. |
| **WL-BR-12** | Kiểm tra quyền sở hữu ở tầng service (`403` khi patient tác động dữ liệu người khác) | **Đã xác minh** | `QA-API-03`, `QA-API-05` | Vẫn sử dụng demo auth `X-Demo-User-Id` theo phạm vi quy định. |
| **WL-BR-13** | Thông báo in-app, badge chưa đọc, đánh dấu đã đọc, polling `15000ms` | **Đã xác minh** | `QA-API-05`, `QA-E2E-01`, `QA-E2E-05`, `QA-E2E-09`, `evidence/staff/{desktop,mobile}/QA-E2E-09/` | Kênh SMS/Email/Push nằm ngoài phạm vi (`Out of Scope`). |
| **WL-BR-14** | Bảo toàn 16 endpoint cũ và luồng đặt/hủy lịch hiện có | **Đã xác minh** | `QA-API-06` (`14/14` `tests/api.test.js`), `QA-E2E-08`, `evidence/patient/desktop/QA-E2E-08/` | Không có. |

### 3.2. Xác minh theo User Stories & Acceptance Criteria

| User Story / AC | Trạng thái | Bằng chứng kiểm thử | Rủi ro / Hạn chế còn tồn tại |
| --- | :---: | --- | --- |
| **`US-01` (`AC-01.1`–`AC-01.4`)** — Đăng ký chờ, hủy `waiting`/`offered`, phân quyền `403`, validate `400`/`404` | **Đã xác minh** | `QA-API-01`, `QA-API-02`, `QA-API-03`, `QA-INT-04`, `QA-E2E-01` | `OBS-01` cắt nhẹ text select `#wlPreferredType` (`"Khám trực tiế"`). |
| **`US-02` (`AC-02.1`–`AC-02.5`)** — Accept, Decline, Timeout UI + `409` + Sweeper, Conflict lịch cá nhân, Tranh chấp đồng thời | **Đã xác minh** | `QA-INT-04`, `QA-INT-05`, `QA-INT-06`, `QA-E2E-01`, `QA-E2E-02`, `QA-E2E-03` (Verified Fixed), `UT-M2`–`UT-M4` | Trước fix có `DEF-02` đứng đồng hồ đếm ngược; sau fix `7335616` đã pass trên Chrome thật. Còn hạn chế chưa test E2E nhiều offer `pending` đồng thời (`C-2`). |
| **`US-03` (`AC-03.1`–`AC-03.5`)** — Kích hoạt điều phối, hàng chờ trống, hết ứng viên, sát giờ `< 30` phút, staff chặn slot (`revoked`) | **Đã xác minh** | `QA-INT-01`–`QA-INT-04`, `QA-E2E-01`, `QA-E2E-09` (`evidence/staff/{desktop,mobile}/QA-E2E-09/`) | Không có rủi ro chức năng nghiêm trọng. |
| **`US-04`** — Staff quản lý danh sách chờ, tạo hộ, gán/đổi ưu tiên kèm lý do, theo dõi offers, khóa/mở slot | **Đã xác minh** | `QA-API-04` (Verified Fixed), `QA-E2E-01`, `QA-E2E-04`, `QA-E2E-06` (XSS), `QA-E2E-07` (Light/Dark, Responsive), `QA-E2E-09` | `OBS-01`: nhãn filter Staff bị cắt nhẹ và nút `Hủy` ở card lịch hẹn trên Mobile `390x844` sát mép phải. |
| **`US-05`** — Thông báo in-app, polling `15000ms`, badge chưa đọc, đánh dấu đã đọc | **Đã xác minh** | `QA-API-05`, `QA-E2E-01`, `QA-E2E-05` (dọn timer khi logout), `QA-E2E-09` | Không có. |
| **`US-07`** — Cấu hình qua biến môi trường (`OFFER_*`, `APP_TIMEZONE`) | **Đã xác minh** | `QA-INT-05`, `envConfig.unit.test.js` (`UT-E1`–`UT-E5`), `QA-E2E-01`–`09` | Không có. |
| **`FR-014` / `SC-005`** — Hồi quy hệ thống MedBook hiện có | **Đã xác minh** | `QA-API-06` (`14/14` `tests/api.test.js`), `QA-E2E-08` | Không có. |

---

## 4. Remaining Risks

1. **Rủi ro UI thẩm mỹ & hiển thị trên màn hình hẹp (`OBS-01` — Mức độ: Thấp / Đã được Human chấp nhận):**
   - Một số thẻ `<select>` bị cắt nhẹ chữ tiếng Việt (`"Khám trực tiế"`, `"Tất cả chuyên k"`, `"Tất cả trạng th"`).
   - Trên Staff Mobile (`390x844`), nút `Hủy` ở card Lịch hẹn nằm sát mép phải; `#toast` nổi đè nhẹ lên card đầu tiên khi mới đăng nhập. Không gây tràn ngang (`scrollWidth <= innerWidth`) và không chặn thao tác.
2. **Độ phủ trình duyệt chéo (Cross-browser — Mức độ: Thấp–Trung bình):**
   - Toàn bộ E2E mới thực thi trên **Google Chrome (`155.0.8059.84`)**. Chưa xác minh hành vi CSS/JS (đặc biệt `<select>`, `setInterval`, flexbox/grid) trên Safari (iOS/macOS), Firefox, hoặc Edge.
3. **Chưa có ca E2E riêng cho kịch bản `C-2` (nhiều offer `pending` đồng thời trên UI — Mức độ: Thấp):**
   - Backend đã có unit/integration coverage cho việc bệnh nhân giữ đồng thời nhiều offer `pending` ở các khung giờ không trùng nhau, nhưng chưa có ca E2E kiểm tra hiển thị và đồng bộ đếm ngược khi nhiều `.offer-card--pending` xuất hiện cùng lúc trên màn hình Patient.
4. **Cơ chế tắt server khi sweeper đang chạy dở (`Issue 4` — Mức độ: Thấp):**
   - `shutdown()` trong `server.js` chưa đợi tick `sweepExpiredOffers()` đang chạy kết thúc trước khi thoát process. Đã kiểm tra mức smoke test sau restart (`QA-INT-07`) xác nhận server mới tự quét lại offer quá hạn sau khi khởi động lại.
5. **Tính đồng bộ hồ sơ bằng chứng (Documentation/Evidence hygiene — Mức độ: Thấp):**
   - [test-analysis-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-analysis-report.md) vẫn ghi trạng thái trước khi sửa lỗi (`173/175`, `DEF-01` & `DEF-02` đang mở), trong khi [test-execution-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-execution-report.md) đã cập nhật kết quả sau fix (`182/182`).
   - Hai file log `medbook-npm-test.log` và `qa-api-integration.log` được dẫn link tới `evidence/api/` trong `test-execution-report.md` hiện chưa tồn tại trong thư mục `activity2-qa/evidence/` trên đĩa.

---

## 5. Recommendations

1. **Cho phép chuyển sang giai đoạn tiếp theo với các rủi ro đã biết (`Ready with Known Risks`).**
2. **Hoàn thiện hồ sơ nghiệm thu trước khi bàn giao/lưu trữ:**
   - Bổ sung hoặc xuất lại 2 file log `medbook-npm-test.log` và `qa-api-integration.log` vào `medbook/bai-nop/day3/activity2-qa/evidence/api/` (hoặc cập nhật lại đường dẫn chính xác trong `test-execution-report.md`).
   - Ghi chú rõ ở đầu `test-analysis-report.md` rằng đây là snapshot phân tích vòng 1 trước khi fix `DEF-01` & `DEF-02` (đã được re-verify đạt `182/182` ở `test-execution-report.md`).
3. **Các hạng mục cải thiện cho vòng sau (Backlog / Non-blocking):**
   - Tinh chỉnh CSS độ rộng `<select>` và khoảng cách nút `Hủy` trên Staff Mobile (`390x844`) để xử lý triệt để `OBS-01`.
   - Bổ sung kiểm thử E2E trên Safari/Firefox (nếu đối tượng người dùng cuối dùng đa trình duyệt) và thêm 1 kịch bản E2E cho trường hợp bệnh nhân giữ đồng thời nhiều offer `pending` (`C-2`).
   - Cân nhắc bổ sung cơ chế chờ `sweepExpiredOffers()` hoàn tất trong `shutdown()` của `server.js` nếu triển khai môi trường production có tần suất restart cao.

---

## 6. QA Assessment

- **Khuyến nghị chính thức:** **`Ready with Known Risks`**
- **Căn cứ đánh giá:**
  1. **Chất lượng chức năng & hồi quy đạt chuẩn:** Toàn bộ **182/182** test cases across 3 lớp (Unit, API/Integration trên PostgreSQL 16 thật, và E2E trên Chrome thật ở cả Desktop `1440x900` lẫn Mobile `390x844`, Light & Dark theme) đều **PASS (`100%`)** sau commit sửa lỗi `7335616`.
  2. **Không còn lỗi nghiêm trọng (Critical/High):** Cả 2 defect mức High phát hiện ở vòng 1 (`DEF-01` thiếu validate `priorityReason` ở backend và `DEF-02` đồng hồ đếm ngược bị đứng khi vừa đăng nhập) đã được sửa đúng nguyên nhân gốc, qua code review (`0` Critical/Major mới) và được QA xác minh lại **Verified Fixed** (`QA-API-04`, `QA-E2E-03`).
  3. **Rủi ro còn lại ở mức chấp nhận được:** Chỉ còn `OBS-01` (Minor UI đã được Human chấp nhận), giới hạn chưa test cross-browser ngoài Chrome, chưa có E2E riêng cho `C-2`, `Issue 4` graceful shutdown, và thiếu đồng bộ 2 file log trong `evidence/api/`. Không có rủi ro nào ảnh hưởng đến tính đúng đắn dữ liệu, phân quyền, hay luồng nghiệp vụ chính của feature `001-waiting-list`.
