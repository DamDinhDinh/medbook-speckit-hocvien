# Review Report — Lượt 3 (`T13 + T14 + T15`): Dynamic Appointment Rescheduling & Waiting List Management

**Feature**: `001-waiting-list`  
**Ngày**: 2026-12-03  
**Phạm vi review**: `medbook/public/js/main.js`, `medbook/public/js/views/patient.js`, `medbook/public/js/views/staff.js`, `medbook/public/js/ui.js`, `medbook/public/js/state.js`, `medbook/public/index.html`, `medbook/public/styles.css`, `medbook/tests/frontendWaitlist.unit.test.js`, `medbook/tests/waitlist.test.js`.

---

## 1. Các issue quan trọng được phát hiện

| ID | Vấn đề & Vị trí | Mức độ | Tác động |
| --- | --- | --- | --- |
| **RV-01** | Rò rỉ `offerCountdownTimer` khi đăng xuất giữa lúc request `loadMyOffers()` đang bay và truy cập `state.user.role` không an toàn (`patient.js`, `staff.js`) | **Major** | Có thể tạo timer đếm ngược chạy ngầm sau khi đã đăng xuất hoặc ném `TypeError` khi `state.user === null`. |
| **RV-02** | Dropdown Waiting List & Slot dùng chung `state.doctors` đã bị lọc khi chuyển tài khoản (`main.js#loadAfterLogin`, `patient.js#loadDoctors`) | **Major** | Đăng xuất rồi đăng nhập tài khoản khác giữ lại bộ lọc `#specializationFilter`/`#doctorSearch`, làm thiếu bác sĩ trong dropdown Waiting List và Slot. |
| **RV-03** | `main.js` chưa có Unit Test (`startPolling`, `stopPolling`, `loadAll`) và thiếu ca biên tick `setInterval`, XSS/change-event ở `staff.js` (`main.js`, `frontendWaitlist.unit.test.js`) | **Major** | Chưa kiểm chứng tự động cơ chế polling `15000ms` (`WL-BR-13`), dọn timer khi logout, chuyển trạng thái hết hạn theo tick và chống XSS ở `staff.js`. |
| **RV-04** | `updateOfferCountdowns` không tự dừng timer khi toàn bộ thẻ đề xuất đã hết hạn (`patient.js#L290-L311`) | **Minor** | `setInterval` 1 giây tiếp tục chạy vô ích cho tới chu kỳ polling tiếp theo; giá trị `expiresAt` không hợp lệ có thể hiển thị `NaN:NaN`. |
| **RV-05** | `declineOffer()` chưa reload `loadPatientNotifications()` và thiếu role guard ở một số hàm hành động (`patient.js`, `staff.js`) | **Minor** | Thông báo mới không cập nhật ngay sau khi từ chối đề xuất; kiểm tra vai trò không đồng nhất giữa các hàm. |
| **RV-06** | Trùng lặp helper `priorityChip`, `waitlistStatusChip`, `formatDateRange` giữa `patient.js` và `staff.js` | **Minor** | Dễ lệch nhãn/class CSS khi bảo trì về sau. |
| **RV-07** | Assertion ở `IT-31` (`waitlist.test.js#L847-L873`) chấp nhận `[200, 409]` lỏng và bỏ qua kết quả `sweepExpiredOffers()` | **Minor** | Không đối chiếu được kết quả trả về của `sweepExpiredOffers()` và trạng thái DB cuối của `expiredOffer2`. |

---

## 2. Human Decision

- **Quyết định**: Human xác nhận **chấp nhận và yêu cầu sửa toàn bộ 7 issue (`RV-01` → `RV-07`)** (`"ok fix hết"`).
- **Đánh giá sẵn sàng bàn giao QA**:
  - Mã nguồn, Unit Tests (`114/114` pass) và Integration Tests trên PostgreSQL thật (`160/160` pass toàn bộ suite, gồm `14/14` test cũ và `IT-31` đã sửa) đều đạt yêu cầu, sẵn sàng bàn giao sang QA kiểm thử E2E trên trình duyệt.

---

## 3. Các issue đã xử lý

1. **`RV-01`** ([patient.js](../../../../public/js/views/patient.js), [staff.js](../../../../public/js/views/staff.js)):
   - Chuyển toàn bộ guard sang `state.user?.role` và bổ sung guard cho `cancelWaitingListEntry`, `acceptOffer`, `declineOffer`, `markPatientNotificationRead`, `updateWaitingListPriority`, `cancelStaffWaitingListEntry`, `markStaffNotificationRead`.
   - Lưu `userId = state.user.id` trước `await api(...)` và kiểm tra lại `state.user?.id !== userId` sau `await` ở `loadMyWaitingList`, `loadMyOffers`, `loadPatientNotifications`, `loadStaffWaitingList`, `loadStaffOffers`, `loadStaffNotifications` để ngăn ghi đè DOM hoặc rò rỉ `offerCountdownTimer` sau logout.
2. **`RV-02`** ([main.js](../../../../public/js/main.js)):
   - Reset `#specializationFilter` và `#doctorSearch` về rỗng trong `loadAfterLogin()` trước khi gọi `loadDoctors()`.
3. **`RV-03`** ([main.js](../../../../public/js/main.js), [frontendWaitlist.unit.test.js](../../../../tests/frontendWaitlist.unit.test.js)):
   - Export `stopPolling`, `startPolling`, `loadAll`, `loadAfterLogin` trong `main.js` và bọc `boot()` bằng cờ `globalThis.__MEDBOOK_SKIP_BOOT__`.
   - Bổ sung `UT-P10` (logout giữa request & tick hết hạn), `UT-ST8` (XSS & `change` select lý do ưu tiên ở `staff.js`), `UT-M1` (`startPolling` 15000ms, `stopPolling`, reset bộ lọc ở `loadAfterLogin`), và cập nhật `UT-P8` kiểm tra reload `/api/notifications`.
4. **`RV-04`** ([patient.js](../../../../public/js/views/patient.js)):
   - `updateOfferCountdowns()` kiểm tra `Number.isNaN(expiresAtMs)` và tự gọi `stopOfferCountdown()` khi không còn thẻ nào có `remaining > 0`.
5. **`RV-05`** ([patient.js](../../../../public/js/views/patient.js)):
   - `declineOffer()` gọi thêm `loadPatientNotifications()` cùng `loadMyOffers()` và `loadMyWaitingList()`.
6. **`RV-06`** ([ui.js](../../../../public/js/ui.js), [patient.js](../../../../public/js/views/patient.js), [staff.js](../../../../public/js/views/staff.js)):
   - Trích xuất `priorityChip`, `waitlistStatusChip`, `formatDateRange` sang `public/js/ui.js` để dùng chung.
7. **`RV-07`** ([waitlist.test.js](../../../../tests/waitlist.test.js)):
   - Thu nhận `sweepRes` từ `Promise.all`, assert `sweepRes.expiredCount >= 1` và kiểm tra trạng thái DB của `expiredOffer2` khớp `declineRes.status === 200 ? "declined" : "expired"`.

---

## 4. Các issue chưa xử lý

- Không có issue được chấp nhận nào bị bỏ lại; toàn bộ 7/7 issue đã được xử lý trong mã nguồn và test.

---

## 5. Kết quả chạy lại Unit Tests & Lint (sau lần sửa cuối)

| Lệnh kiểm tra | Phạm vi | Kết quả |
| --- | --- | --- |
| `cd medbook && npm run lint` | Toàn bộ JS (`eslint .`) | **Pass** — `0 errors`, `0 warnings` |
| `cd medbook && node --test tests/*.unit.test.js` | Toàn bộ Unit Tests (bao gồm `20` test frontend trong `frontendWaitlist.unit.test.js` và `94` test backend) | **114/114 pass** (`0 fail`, `0 skipped`) |
| `cd medbook && DATABASE_URL=postgres://medbook:medbook@127.0.0.1:55432/medbook npm test` | Toàn bộ suite gồm cả integration tests (`api.test.js`, `waitlist.test.js`) trên PostgreSQL thật (`medbook-db-1`) | **160/160 pass** (`0 fail`, `0 skipped`; gồm `14/14` test cũ và `IT-01`–`IT-32`) |

---

## 6. Rủi ro còn lại

- **Kiểm thử trình duyệt thật (UI/CSS/Light-Dark theme)**: Chưa chạy E2E trên trình duyệt thật; cần QA kiểm tra trực quan khi nghiệm thu.
