# Test Execution Report — Dynamic Appointment Rescheduling & Waiting List Management (`001-waiting-list`)

> **Vai trò:** Senior QA Engineer  
> **Ngày thực thi:** 2026-12-03  
> **Đối tượng kiểm thử:** Feature `001-waiting-list` (MedBook — Node.js + Express + PostgreSQL 16 + Vanilla JS SPA)  
> **Tài liệu liên quan:**
> - [qa-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/qa-context.md)
> - [test-scenarios.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/test-scenarios.md)
> - [qa-api-integration.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/tests/qa-api-integration.test.js)
> - [qa-e2e-chrome.mjs](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/tests/qa-e2e-chrome.mjs)

---

## 1. Tóm tắt kết quả thực thi

| Lớp kiểm thử | Bộ test / Công cụ | Tổng ca | Pass | Fail | Ghi chú môi trường |
| --- | --- | :---: | :---: | :---: | --- |
| **Regression & Unit + Integration (có sẵn)** | `npm test` (`tests/api.test.js`, `tests/waitlist.test.js`, `tests/*.unit.test.js`) trên PostgreSQL 16 | 160 | 160 | 0 | `14/14` `api.test.js`, `32/32` `waitlist.test.js`, `114/114` unit tests |
| **QA Lớp 1 & 2 — API, Contract & Restart Smoke** | `qa-api-integration.test.js` (`node --test`) trên PostgreSQL 16 | 6 | 5 | 1 | Fail ở `QA-API-04` (Defect `DEF-01` đã dự báo ở §8.1.3) |
| **QA Lớp 3 — E2E Trình duyệt thật** | `qa-e2e-chrome.mjs` (Playwright-core + Google Chrome `155.0.8059.84`, `1440x900` & `390x844`, `OFFER_TTL_MINUTES=1`, `OFFER_SWEEP_INTERVAL_MS=5000`) | 8 | 7 | 1 | Fail ở `QA-E2E-03` (Defect `DEF-02` đồng hồ countdown không disable nút khi quá hạn) |
| **Tổng cộng** | | **174** | **172** | **2** | **2 Defects phát hiện (`DEF-01`, `DEF-02`)** |

---

## 2. Danh sách Test Scenarios & Kết quả thực thi

### 2.1. Lớp 1 — API & Contract Testing

| ID | Mục tiêu kiểm thử | AC / BR liên quan | Kết quả | Chi tiết thực thi |
| --- | --- | --- | :---: | --- |
| **QA-API-01** | Đăng ký chờ hợp lệ (`201`, `normal`) và chặn trùng mục tiêu (`409`) | `AC-01.1`, `WL-BR-01`, `WL-BR-02` | **PASS** | `POST /api/waiting-list` lần 1 trả `201` (`status="waiting"`, `priority="normal"`); lần 2 trả `409` tiếng Việt. |
| **QA-API-02** | Validate input `POST /api/waiting-list` (`400`/`404`), không lộ SQL/stack | `AC-01.4`, `WL-BR-01` | **PASS** | Thiếu chuyên khoa (`400`), chuyên khoa `999` (`404`), bác sĩ khác chuyên khoa (`400`), `from > to` (`400`), sai định dạng ngày (`400`); không lộ SQL/stack. |
| **QA-API-03** | Phân quyền sở hữu và thẩm quyền `priority` (`403`/`404`) | `AC-01.3`, `WL-BR-02`, `WL-BR-12` | **PASS** | `patient` tự gán `urgent` (`403`), hủy entry người khác (`403`), gọi `/api/waiting-list` & `/api/offers` (`403`). |
| **QA-API-04** | Backend bắt buộc `priorityReason` khi `staff` gán/đổi `high`/`urgent` | `US-04`, `WL-BR-02`, §8.1.3 | **FAIL** | `POST /api/waiting-list` với `priority="urgent"` không truyền `priorityReason` trả về `201` thay vì `400` (`DEF-01`). |
| **QA-API-05** | Hợp đồng JSON `/api/my-offers`, `/api/notifications`, đánh dấu đã đọc | `US-05`, `WL-BR-05`, `WL-BR-13` | **PASS** | `expiresAt` đúng chuẩn ISO-8601 UTC (`...Z`), `unreadOnly=true` lọc đúng, user khác đọc trả `403`/`404`, chủ sở hữu đọc chuyển `isRead=true`. |
| **QA-API-06** | Bảo toàn 16 endpoint cũ và `14/14` test hồi quy `tests/api.test.js` | `WL-BR-14`, `FR-014`, `SC-005` | **PASS** | `14/14` test trong `tests/api.test.js` pass trên PostgreSQL 16. |

### 2.2. Lớp 2 — Integration & Concurrency Testing

| ID | Mục tiêu kiểm thử | AC / BR liên quan | Kết quả | Chi tiết thực thi |
| --- | --- | --- | :---: | --- |
| **QA-INT-01** | Xếp hạng `(priority DESC, created_at ASC, id ASC)` & lọc trùng giờ cá nhân | `AC-03.1`, `WL-BR-04`, `WL-BR-10` | **PASS** | Xác minh qua `IT-01`–`IT-32` (`tests/waitlist.test.js` `32/32` pass). |
| **QA-INT-02** | Lead time `>= 30` phút theo `Asia/Ho_Chi_Minh`, ca biên múi giờ & rule tạo slot | `AC-03.4`, `WL-BR-03` | **PASS** | Xác minh qua `tests/waitlist.test.js` (bao gồm `IT-12` timezone). |
| **QA-INT-03** | Tạm giữ slot công khai khi có offer `pending` (`409` khi đặt trực tiếp) | `WL-BR-06` | **PASS** | Xác minh qua `tests/waitlist.test.js` & `slotHoldAndUpdate.unit.test.js`. |
| **QA-INT-04** | Vòng đời Accept, Decline, Hủy `offered`, Staff chặn slot (`revoked`), hết ứng viên | `AC-01.2`, `AC-02.1`, `AC-02.2`, `AC-03.2`, `AC-03.3`, `AC-03.5` | **PASS** | Xác minh qua `IT-24`, `IT-25`, `IT-27` (`tests/waitlist.test.js`). |
| **QA-INT-05** | Sweeper hết hạn định kỳ & validate cấu hình `OFFER_*` / `APP_TIMEZONE` | `AC-02.3`, `WL-BR-08`, `US-07` | **PASS** | Xác minh qua `IT-28` (`tests/waitlist.test.js`) và `UT-E1`–`UT-E5` (`envConfig.unit.test.js`). |
| **QA-INT-06** | Tranh chấp đồng thời (`acceptOffer`, `bookAppointment`, `sweeper`, `onSlotBecameAvailable`) | `AC-02.5`, `WL-BR-11` | **PASS** | Xác minh qua `IT-26`, `IT-30`, `IT-31`, `IT-32` (`Promise.all` + `FOR UPDATE`). |
| **QA-INT-07** | Smoke test phục hồi sweeper sau khi restart `server.js` | Rủi ro P2 (§8.1.5) | **PASS** | Restart `server.js` (`OFFER_SWEEP_INTERVAL_MS=1000`) khi có offer quá hạn → sau 2.5s offer cũ chuyển `expired` và ứng viên 2 nhận offer `pending`. |

### 2.3. Lớp 3 — E2E Testing trên Trình duyệt thật (Google Chrome)

| ID | Mục tiêu kiểm thử | AC / BR liên quan | Kết quả | Chi tiết thực thi |
| --- | --- | --- | :---: | --- |
| **QA-E2E-01** | Luồng song song Patient + Staff: đăng ký chờ → nâng ưu tiên → hủy lịch → polling `<=15s` → đếm ngược → Accept → thông báo 2 bên | `US-01`–`US-05` | **PASS** | Thẻ đề xuất + `MM:SS` tự hiện trên phiên Linh, bấm Chấp nhận tạo lịch mới và cập nhật badge thông báo Staff. |
| **QA-E2E-02** | Luồng Từ chối trên UI Linh → Huy tự nhận đề xuất qua polling và Chấp nhận | `AC-02.2`, `US-05` | **PASS** | Sau khi Linh từ chối, phiên Huy tự hiển thị thẻ đề xuất trong `< 15s` và đặt lịch thành công. |
| **QA-E2E-03** | Đồng hồ đếm ngược về `00:00`, vô hiệu hóa nút, xử lý `409` & sweeper chuyển tiếp | `AC-02.3`, High-Risk P1 | **FAIL** | Sau khi quá `expiresAt` 1.8s, UI vẫn hiển thị `Còn 00:01` và nút Chấp nhận chưa `disabled` (`DEF-02`). Khi bấm Chấp nhận, backend trả `409` toast `'Đề xuất đã hết hạn hoặc không còn hiệu lực'` và sweeper vẫn chuyển tiếp đúng. |
| **QA-E2E-04** | UI Staff validate bắt buộc lý do khi tạo `high`/`urgent` & nhập lý do `"Khác"` | `US-04`, `WL-BR-02` | **PASS** | UI hiện toast yêu cầu lý do khi để trống; chọn `"__other__"` + nhập text tạo thành công. |
| **QA-E2E-05** | Logout dọn timer, đăng nhập lại reset bộ lọc, không rò rỉ stale state | High-Risk P1 (`RV-01`, `RV-02`) | **PASS** | `#specializationFilter` và `#doctorSearch` reset về rỗng sau khi chuyển tài khoản; không có `pageerror`. |
| **QA-E2E-06** | Bảo mật XSS trên UI (`priorityReason` chứa `<img src=x onerror=...>`) | Bảo mật UI (§2.1, §6) | **PASS** | Chuỗi HTML hiển thị dạng văn bản thuần, `window.__xssTriggered` giữ `false`. |
| **QA-E2E-07** | Light/Dark theme & Responsive Desktop (`1440x900`) + Mobile (`390x844`) | High-Risk P0, §8.2 | **PASS** | `data-theme="dark"` hoạt động đúng, `scrollWidth <= innerWidth` trên cả 2 viewport ở cả Light & Dark. Bằng chứng: [patient-desktop-light.png](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/evidence/patient-desktop-light.png), [patient-desktop-dark.png](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/evidence/patient-desktop-dark.png), [patient-mobile-light.png](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/evidence/patient-mobile-light.png), [patient-mobile-dark.png](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity2-qa/evidence/patient-mobile-dark.png). |
| **QA-E2E-08** | Hồi quy luồng đặt lịch & hủy lịch cũ trên trình duyệt thật | `WL-BR-14`, `FR-014` | **PASS** | Bệnh nhân Huy đặt slot trống và hủy lịch thành công trên UI. |

---

## 3. Các Defects và Hành vi bất thường được phát hiện

| Defect ID | Mức độ | Ca phát hiện | Vị trí | Mô tả chi tiết & Tác động |
| --- | :---: | --- | --- | --- |
| **DEF-01** | **Major (P1)** | `QA-API-04` | [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js#L89-L102), [#L173-L206](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js#L173-L206) | Backend không bắt buộc `priorityReason` khi `staff` gọi `POST /api/waiting-list` hoặc `PATCH /api/waiting-list/:id/priority` với `priority = 'high'` hoặc `'urgent'` (trả `201`/`200` thay vì `400`). Vi phạm quyết định §8.1.3 trong QA Context. |
| **DEF-02** | **Major (P1)** | `QA-E2E-03` | [patient.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/patient.js#L272-L338) | Trên trình duyệt Chrome thật, khi offer có `expiresAt` sắp hết hạn (`Còn 00:01`), sau 3.5 giây (đã quá `expiresAt` 1.8 giây), nhãn vẫn giữ `'Còn 00:01'` và nút `Chấp nhận` không chuyển sang `disabled = true` / `'Đã hết hạn'`. Người dùng vẫn bấm được nút (dù backend chặn an toàn bằng `409`). Cần Dev kiểm tra nguyên nhân `offerCountdownTimer` không tick tiếp trong `loadMyOffers()`. |
| **OBS-01** | **Minor (UI)** | `QA-E2E-07` | [styles.css](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/styles.css), [index.html](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/index.html#L235-L248) | Quan sát ảnh chụp Desktop `1440x900`: ô select `#wlPreferredType` hiển thị `"Khám trực tiế"` hơi bị cắt chữ `p` cuối do chiều rộng cột hẹp khi đặt cạnh `Từ ngày` / `Đến ngày`; ngoài ra `#toast` nằm nổi ở vùng giữa màn hình đè nhẹ lên danh sách bác sĩ khi mới đăng nhập. |

---

## 4. Những Acceptance Criteria đã được xác minh

- **`US-01` (`AC-01.1`, `AC-01.2`, `AC-01.3`, `AC-01.4`):** Đã xác minh đầy đủ qua API, Integration và UI E2E (tạo yêu cầu chờ, chống trùng `409`, hủy yêu cầu `waiting`/`offered`, phân quyền `403`, validate `400`/`404`).
- **`US-02` (`AC-02.1`, `AC-02.2`, `AC-02.3`, `AC-02.4`, `AC-02.5`):** Đã xác minh Accept, Decline, xung đột lịch cá nhân, tranh chấp đồng thời (`FOR UPDATE` + `UNIQUE INDEX`), và backend `409` + sweeper khi quá hạn *(lưu ý `AC-02.3` còn `DEF-02` ở lớp UI countdown)*.
- **`US-03` (`AC-03.1`, `AC-03.2`, `AC-03.3`, `AC-03.4`, `AC-03.5`):** Đã xác minh kích hoạt khi hủy/mở lại slot `>= 30` phút, xếp hạng, hàng chờ trống, tất cả từ chối/hết hạn, sát giờ `< 30` phút, và thu hồi `revoked` khi staff chặn slot.
- **`US-04` (Staff Management):** Đã xác minh lọc, tạo hộ, đổi ưu tiên, hủy yêu cầu trên cả UI và API *(trừ `DEF-01` thiếu validate `priorityReason` ở Backend)*.
- **`US-05` (In-app Notifications):** Đã xác minh polling `15000ms`, badge chưa đọc, đánh dấu đã đọc trên cả UI và API.
- **`US-07` (Config) & `FR-014`/`SC-005` (Regression):** Đã xác minh qua `envConfig.unit.test.js`, E2E với env rút ngắn, `14/14` `tests/api.test.js` và `QA-E2E-08`.

---

## 5. Những nội dung chưa được kiểm thử

1. **Ngoài phạm vi QA Context (`Out of Scope`):** Thông báo SMS/Email/Push, giao diện riêng cho Bác sĩ/Admin, đổi lịch trực tiếp từ lịch cũ, chặn trùng giờ trên luồng đặt lịch thường cũ, xác thực production thay `X-Demo-User-Id`.
2. **Kiểm thử chéo nhiều trình duyệt (Cross-browser):** Chỉ thực thi E2E trên **Google Chrome (`155.0.8059.84`)**; chưa kiểm thử trên Firefox, Safari, hoặc Microsoft Edge.
3. **Chụp ảnh & kiểm tra riêng giao diện Staff ở Mobile (`390x844`):** `QA-E2E-07` đã kiểm tra responsive `1440x900` và `390x844` trên màn hình Patient; màn hình Staff mới được kiểm thử E2E ở `1440x900`, chưa chụp kiểm tra tràn ngang riêng ở `390x844`.
4. **Kịch bản `C-2` (bệnh nhân giữ đồng thời nhiều offer `pending` khác khung giờ) trên trình duyệt thật:** Đã có unit/integration coverage ở lớp backend, chưa chạy một kịch bản E2E riêng hiển thị cùng lúc nhiều `.offer-card--pending` trên màn hình Patient.
