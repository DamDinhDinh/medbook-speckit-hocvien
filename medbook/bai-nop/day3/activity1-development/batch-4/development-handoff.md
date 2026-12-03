# Development Handoff — Lượt 3 (`T13` + `T14` + `T15`): Giao diện Bệnh nhân/Nhân viên, Test đồng thời & Truy vết Nghiệm thu

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Vai trò đánh giá**: Technical Lead  
**Nguồn đánh giá**:
- Task Plan: [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md) (§3 Lượt 3)
- Development Context: [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/development-context.md)
- Coding Log: [coding-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/coding-log.md)
- Unit Test Report: [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/unit-test-report.md)
- Code Review Report: [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/review-report.md)
- Testing Package: [03-testing-package.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-testing-package.md)

---

## 1. Đánh giá mức độ sẵn sàng bàn giao QA

| # | Tiêu chí | Đánh giá | Bằng chứng |
| --- | --- | --- | --- |
| 1 | **Coding task được thực hiện đúng phạm vi** | **Đạt** | Hoàn thành đủ 3 task Lượt 3 (`T13`, `T14`, `T15`) theo [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md#L84-L101) và [coding-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/coding-log.md#L3-L18): cập nhật UI bệnh nhân (`patient.js`), UI nhân viên (`staff.js`), điều phối & polling (`main.js`, `state.js`, `ui.js`, `index.html`, `styles.css`), bổ sung test đồng thời (`IT-30`–`IT-32` trong `waitlist.test.js`) và lập bảng truy vết `03-testing-package.md`. Không sửa `tests/api.test.js` và giữ nguyên 16 endpoint cũ. |
| 2 | **Business Rules và Acceptance Criteria liên quan đã được hiện thực** | **Đạt** | Hiện thực đầy đủ `WL-BR-01`, `WL-BR-02`, `WL-BR-05`, `WL-BR-07`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`, `WL-BR-14` và các AC thuộc `US-01` (`AC-01.1`–`AC-01.4`), `US-02` (`AC-02.1`–`AC-02.5`), `US-03` (`AC-03.1`–`AC-03.5`), `US-04`, `US-05`, `FR-013`, `FR-014` đúng theo 5 quyết định đã chốt tại [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/development-context.md#L166-L176). |
| 3 | **Unit Tests đã được thực thi và đạt yêu cầu** | **Đạt** | Xác minh trực tiếp sau commit cuối (`9065e53`): `node --test tests/*.unit.test.js` đạt **114/114 pass** (`0 fail`, `0 skipped`, gồm `20` unit test frontend trong `frontendWaitlist.unit.test.js` và `94` unit test backend); `npm run lint` đạt **0 errors, 0 warnings**; `npm test` trên PostgreSQL thật (`127.0.0.1:55432`) đạt **160/160 pass** (gồm `14/14` `tests/api.test.js` và `32/32` `tests/waitlist.test.js`). |
| 4 | **Code Review đã hoàn thành** | **Đạt** | Đã hoàn tất review trong [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/review-report.md): phát hiện 7 issues (0 Critical, 3 Major: `RV-01`–`RV-03`, 4 Minor: `RV-04`–`RV-07`). Toàn bộ 7/7 issues đã được xử lý ở commit `9065e53` theo quyết định Human (`"ok fix hết"`) và chạy lại toàn bộ test + lint sau sửa. |
| 5 | **Không còn Critical Issue chưa được xử lý** | **Đạt** | Không có Critical issue nào. Cả 3 Major issues (`RV-01` rò rỉ timer/null `state.user` khi logout, `RV-02` giữ bộ lọc bác sĩ cũ khi đổi tài khoản, `RV-03` thiếu unit test cho `main.js` & tick/XSS `staff.js`) và 4 Minor issues (`RV-04`–`RV-07`) đều đã được khắc phục và kiểm chứng bằng test tự động. |
| 6 | **Các hạn chế, giả định và rủi ro còn lại đã được ghi nhận** | **Đạt** | Đã ghi nhận đầy đủ tại [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/development-context.md#L154-L163), [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/unit-test-report.md#L79-L93) và [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/review-report.md#L68-L70). |

---

## 2. Coding task đã thực hiện

Hoàn thiện giao diện người dùng, kiểm thử đồng thời và truy vết nghiệm thu cho Lượt 3 (`T13` + `T14` + `T15`):
- **T13 (Giao diện Bệnh nhân)**:
  - Bổ sung khu vực **Đề xuất khung giờ** (`#patientOffersPanel`) hiển thị thẻ đề xuất `pending` kèm đồng hồ đếm ngược theo `expiresAt` (`MM:SS`), tự vô hiệu hóa nút khi quá hạn và gọi `POST /api/offers/:id/accept` hoặc `decline` (xử lý lỗi `409` qua `toast`).
  - Bổ sung form **Đăng ký danh sách chờ** (chuyên khoa bắt buộc, bác sĩ tùy chọn, hình thức khám, khoảng ngày) và danh sách **Yêu cầu chờ của tôi** (`#patientWaitlistPanel`) hiển thị mức ưu tiên chỉ đọc + nút Hủy cho mục `waiting`/`offered`.
  - Bổ sung **Hộp thông báo** (`#patientNotificationsPanel`) với badge số chưa đọc và nút đánh dấu đã đọc.
- **T14 (Giao diện Nhân viên)**:
  - Bổ sung khu vực **Quản lý danh sách chờ** (`#staffWaitlistPanel`): bộ lọc (`specializationId`, `doctorId`, `priority`, `status`), form tạo yêu cầu chờ hộ bệnh nhân kèm lý do ưu tiên bắt buộc ở UI khi chọn `high`/`urgent` (có sẵn lựa chọn nhanh + `"Khác"`), thao tác đổi mức ưu tiên và hủy yêu cầu.
  - Bổ sung bảng **Theo dõi đề xuất điều phối** (`#staffOffersPanel`) và **Hộp thông báo** (`#staffNotificationsPanel`) kèm đánh dấu đã đọc.
- **T15 (Test đồng thời & Truy vết AC)**:
  - Bổ sung `IT-30` (`acceptOffer` vs `bookAppointment`), `IT-31` (`sweepExpiredOffers` vs `acceptOffer`/`declineOffer`), `IT-32` (2 lần `onSlotBecameAvailable` cùng lúc) dùng `Promise.all` trong `medbook/tests/waitlist.test.js`.
  - Chạy lại toàn bộ suite `160/160` pass (gồm `14/14` `tests/api.test.js`), lập bảng truy vết AC → test tại `medbook/bai-nop/day3/activity1-development/03-testing-package.md`.

---

## 3. Các thành phần chính đã thay đổi

- **Frontend Production**:
  - [index.html](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/index.html): Bổ sung markup cho `#patientOffersPanel`, `#patientWaitlistPanel`, `#patientNotificationsPanel`, `#staffWaitlistPanel`, `#staffOffersPanel`, `#staffNotificationsPanel`.
  - [main.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/main.js): Cập nhật `NAV.patient` & `NAV.staff`, nạp dữ liệu mới trong `loadAll()`, reset bộ lọc bác sĩ trong `loadAfterLogin()`, polling `15000ms` (`startPolling`/`stopPolling`), dừng timer khi đăng xuất, và export các hàm phục vụ unit test với cờ `__MEDBOOK_SKIP_BOOT__`.
  - [patient.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/patient.js): Hiện thực các luồng đăng ký chờ, danh sách chờ, thẻ đề xuất đếm ngược (`stopOfferCountdown`, `updateOfferCountdowns`), chấp nhận/từ chối và thông báo bệnh nhân kèm role guard & chống stale state khi logout giữa request.
  - [staff.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/views/staff.js): Hiện thực bộ lọc danh sách chờ, tạo hộ kèm lý do ưu tiên, đổi ưu tiên, hủy yêu cầu, theo dõi đề xuất và thông báo nhân viên.
  - [ui.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/ui.js): Trích xuất helper dùng chung `priorityChip`, `waitlistStatusChip`, `formatDateRange`.
  - [state.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/js/state.js): Bổ sung nhãn tiếng Việt trong `labels` cho trạng thái waitlist, priority và offer.
  - [styles.css](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/public/styles.css): Bổ sung tối thiểu CSS dùng biến màu sẵn có cho `.offer-card`, `.waitlist-item`, `.notif-item`, `.badge-count`, `.chip--urgent`, `.chip--high`, `.chip--normal`.
- **Kiểm thử & Tài liệu**:
  - [frontendWaitlist.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/frontendWaitlist.unit.test.js): Mới — `20` unit tests (`UT-LB1`, `UT-P1`–`UT-P10`, `UT-ST1`–`UT-ST8`, `UT-M1`).
  - [waitlist.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js): Bổ sung `IT-30`, `IT-31`, `IT-32` và siết assertion `IT-31`.
  - [03-testing-package.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-testing-package.md): Báo cáo kiểm thử và bảng truy vết AC → test.

---

## 4. Business Rules và Acceptance Criteria đã hiện thực

- **Business Rules**: `WL-BR-01`, `WL-BR-02`, `WL-BR-05`, `WL-BR-07`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`, `WL-BR-14`.
- **User Stories / Acceptance Criteria**:
  - `US-01` (`AC-01.1`–`AC-01.4`): Đăng ký chờ, xem danh sách chờ, tự hủy yêu cầu đang mở.
  - `US-02` (`AC-02.1`–`AC-02.5`): Thẻ đề xuất đếm ngược, Chấp nhận/Từ chối, hết hạn `409`, xung đột lịch, tranh chấp đồng thời.
  - `US-03` (`AC-03.1`–`AC-03.5`): Điều phối tự động khi hủy/mở lại slot, sát giờ `< 30` phút, hết ứng viên, hàng chờ trống, chặn slot thu hồi offer.
  - `US-04`: Giao diện nhân viên lọc danh sách chờ, tạo hộ, gán/đổi mức ưu tiên kèm lý do, hủy yêu cầu.
  - `US-05` / `FR-013`: Polling `15000ms` (`my-offers` & `notifications`), badge chưa đọc, đánh dấu đã đọc.
  - `FR-014` / `SC-005`: Bảo toàn 16 endpoint cũ và `14/14` test hồi quy trong `tests/api.test.js`.

---

## 5. Kết quả Unit Tests

Xác minh trực tiếp trên workspace hiện tại (sau commit cuối `9065e53`):
- `cd medbook && npm run lint`: **Pass** — `0 errors, 0 warnings` (`eslint .`).
- `cd medbook && node --test tests/*.unit.test.js`: **114/114 pass** (`0 fail`, `0 skipped`), gồm `20` unit test frontend mới (`frontendWaitlist.unit.test.js`) và `94` unit test backend.
- `cd medbook && DATABASE_URL=postgres://medbook:medbook@127.0.0.1:55432/medbook npm test`: **160/160 pass** (`0 fail`, `0 skipped`):
  - `tests/api.test.js`: **14/14 pass** (không sửa đổi, không hồi quy).
  - `tests/*.unit.test.js`: **114/114 pass**.
  - `tests/waitlist.test.js`: **32/32 pass** (`IT-01`–`IT-32`, gồm `IT-30`, `IT-31`, `IT-32` và `IT-12` đã pass).

---

## 6. Kết quả Code Review

- Tổng số issue phát hiện trong [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/review-report.md): **7** (0 Critical, 3 Major, 4 Minor).
- **Đã xử lý toàn bộ (7/7)** tại commit `9065e53`:
  - `RV-01` (Major): Bảo vệ `state.user?.role`, bổ sung guard và kiểm tra `state.user?.id !== userId` sau `await` ở `patient.js` & `staff.js` để tránh rò rỉ `offerCountdownTimer` hoặc ghi đè DOM sau logout.
  - `RV-02` (Major): Reset `#specializationFilter` và `#doctorSearch` trong `loadAfterLogin()` trước khi nạp `loadDoctors()`.
  - `RV-03` (Major): Export hàm điều phối trong `main.js` và bổ sung `UT-P10`, `UT-ST8`, `UT-M1` trong `frontendWaitlist.unit.test.js`.
  - `RV-04` (Minor): Kiểm tra `Number.isNaN(expiresAtMs)` và tự dừng `stopOfferCountdown()` khi mọi thẻ đề xuất đã hết hạn.
  - `RV-05` (Minor): Bổ sung `loadPatientNotifications()` sau `declineOffer()`.
  - `RV-06` (Minor): Trích xuất `priorityChip`, `waitlistStatusChip`, `formatDateRange` sang `public/js/ui.js`.
  - `RV-07` (Minor): Siết assertion `IT-31` trong `waitlist.test.js` để kiểm tra `sweepRes.expiredCount >= 1` và trạng thái DB cuối của `expiredOffer2`.

---

## 7. Known Issues và rủi ro còn lại

1. **Chưa kiểm thử E2E trên trình duyệt thật**: Toàn bộ unit test frontend dùng `MockElement` trong Node.js (0 dependency), chưa kiểm chứng trực quan bố cục CSS, responsive, Light/Dark theme (`styles.css`, `index.html`) và tương tác DOM thật trên trình duyệt. Cần QA thực hiện khi nghiệm thu E2E.
2. **Sai lệch số liệu cũ giữa các báo cáo trước khi fix review**:
   - [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/unit-test-report.md) được lập tại commit `831c1c3` (ghi `17/17` frontend, `111/111` unit tests và ghi `main.js` chưa có unit test) trước khi `RV-03` được sửa ở commit `9065e53`.
   - [03-testing-package.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-testing-package.md) được lập tại commit `59726e8` (ghi `140/140` tổng suite trước khi thêm 20 frontend unit tests).
   - Số liệu thực tế mới nhất đã xác minh ở hiện tại là **114/114** unit tests và **160/160** toàn bộ suite (khớp [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-4/review-report.md#L58-L65)).
3. **Cảnh báo `MODULE_TYPELESS_PACKAGE_JSON` khi chạy unit test frontend**: Do `medbook/package.json` không đặt `"type": "module"`, Node v22 in cảnh báo khi `import()` các file ES Module ở `public/js/`; không ảnh hưởng chức năng hoặc kết quả assert.

---

## 8. Kết luận của AI

- **Đề xuất**: **PASS – Ready for QA**
- **Lý do**: Toàn bộ coding task Lượt 3 (`T13` + `T14` + `T15`) đã hoàn thành đúng phạm vi, hiện thực đầy đủ Business Rules và Acceptance Criteria liên quan, 7/7 issue từ Code Review đã được khắc phục triệt để, `npm run lint` sạch (`0 errors, 0 warnings`), `114/114` unit tests và `160/160` full suite (bao gồm `14/14` regression tests `api.test.js` và `32/32` `waitlist.test.js` trên PostgreSQL thật) đều pass. Phần còn lại là kiểm thử E2E giao diện trực quan trên trình duyệt thật thuộc phạm vi QA.

---

## 9. Quyết định cuối cùng của Human

- [x] **PASS – Ready for QA**
- [ ] **FAIL – Return to Development**

**Ghi chú của Human (nếu có)**:
- Đã chốt PASS Batch 4 (Lượt 3: `T13`–`T15`) ngày 2026-12-03.
