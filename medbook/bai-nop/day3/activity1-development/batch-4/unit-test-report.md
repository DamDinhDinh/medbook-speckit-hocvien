# Unit Test Report — Lượt 3 (`T13 + T14 + T15`): Giao diện Bệnh nhân / Nhân viên & Kiểm thử Frontend

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Nguồn**: [development-context.md](./development-context.md), [coding-log.md](./coding-log.md)

---

## 1. Unit Test Source Code & Kết quả chạy

| File | Đối tượng | Số test |
| --- | --- | --- |
| [frontendWaitlist.unit.test.js](../../../../tests/frontendWaitlist.unit.test.js) | `T13` (`public/js/views/patient.js`), `T14` (`public/js/views/staff.js`), `public/js/state.js` | 17 (`UT-LB1`, `UT-P1`…`UT-P9`, `UT-ST1`…`UT-ST7`) |

Kết quả thực thi thực tế sau lần chỉnh sửa cuối:
- `cd medbook && node --test tests/frontendWaitlist.unit.test.js` → **17/17 pass** (`0 fail`, `0 skipped`).
- `cd medbook && node --test tests/*.unit.test.js` → **111/111 pass** (`17` unit test mới của Lượt 3 + `94` unit test nền/Lượt 1–2, `0 fail`, `0 skipped`).
- `cd medbook && npm run lint` (`eslint .`) → **0 errors, 0 warnings**.

---

## 2. Các Scenarios đã kiểm thử

### Nhóm 1 — Nhãn trạng thái & mức ưu tiên (`public/js/state.js`)

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-LB1` | Kiểm tra `labels` cho các trạng thái mới (`waiting`, `offered`, `fulfilled`, `normal`, `high`, `urgent`, `pending`, `accepted`, `declined`, `expired`, `revoked`) | `T13`, `T14` | Mọi khóa đều ánh xạ tới chuỗi tiếng Việt không rỗng | Không (mock DOM tối thiểu khi nạp module) |

### Nhóm 2 — Giao diện Bệnh nhân (`T13`: `public/js/views/patient.js`)

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-P1` | `renderWaitlistOptions()` nạp danh sách chuyên khoa, bác sĩ (tùy chọn) và xử lý chuỗi có HTML độc hại | `WL-BR-01`, Coding Standards (XSS) | `#wlSpecialization` có `<option>` theo `state.specializations` (hoặc option rỗng nếu trống); `#wlDoctor` luôn có `"Bất kỳ bác sĩ"`; nội dung được thoát qua `escapeHtml` | `document`, `window`, `state` |
| `UT-P2` | `createWaitingListEntry(event)` gửi đăng ký danh sách chờ hợp lệ | `WL-BR-01`, `WL-BR-02`, `AC-01.1` | Gọi `preventDefault()`, gửi `POST /api/waiting-list` kèm `X-Demo-User-Id`, không gửi `patientId`/`priority`, chuyển trường rỗng thành `null`, xóa trắng ô ngày, hiện `toast`, gọi lại `GET /api/my-waiting-list` | `document`, `window`, `fetch`, `state` |
| `UT-P3` | Gọi các hàm `patient.js` khi `state.user.role !== "patient"` | `WL-BR-12` | Không gửi bất kỳ request API nào | `document`, `window`, `fetch`, `state` |
| `UT-P4` | `loadMyWaitingList()` hiển thị danh sách yêu cầu chờ | `AC-01.3`, `AC-01.4`, `WL-BR-02` | Thoát XSS; hiển thị chip ưu tiên chỉ đọc; chỉ render nút `[data-cancel-wl]` cho trạng thái `waiting`/`offered` (không render cho `fulfilled`) | `document`, `window`, `fetch`, `state` |
| `UT-P5` | Bấm nút Hủy yêu cầu chờ thành công và khi server trả `409` | `AC-01.4`, Coding Standards | Thành công: gọi `POST /api/waiting-list/:id/cancel`, hiện `toast`, reload `my-waiting-list` & `my-offers?status=pending`. Lỗi `409`: `onClick` bắt lỗi và hiện thông báo lỗi qua `toast` | `document`, `window`, `fetch`, `state` |
| `UT-P6` | `loadMyOffers()` lọc `pending`, tính đếm ngược `MM:SS` và quản lý timer | `WL-BR-05`, `WL-BR-07`, Quyết định 9.3 | Chỉ render offer `pending`; hiển thị `Còn MM:SS`; tạo 1 `setInterval(..., 1000)`; `stopOfferCountdown()` gọi `clearInterval` | `document`, `window` (`setInterval`/`clearInterval`), `fetch`, `state` |
| `UT-P7` | `loadMyOffers()` khi offer đã quá `expiresAt` (`expiresAt <= Date.now()`) | `WL-BR-05`, `WL-BR-07`, `AC-02.3` | Hiển thị `"Đã hết hạn"`, gắn class `.is-expired`, vô hiệu hóa (`disabled = true`) cả 2 nút Chấp nhận & Từ chối | `document`, `window`, `fetch`, `state` |
| `UT-P8` | `acceptOffer(id)` và `declineOffer(id)` | `AC-02.1`, `AC-02.2` | `acceptOffer` gọi `POST /api/offers/:id/accept`, hiện `toast`, phát `CustomEvent("medbook:reload")` trên `window`; `declineOffer` gọi `POST /api/offers/:id/decline`, hiện `toast`, reload `my-offers` & `my-waiting-list` | `document`, `window` (`dispatchEvent`), `fetch`, `state` |
| `UT-P9` | `loadPatientNotifications()` & `markPatientNotificationRead(id)` | `WL-BR-13`, `US-05` | Cập nhật số trên `#patientUnreadBadge` (ẩn `.hidden` khi `0`); bấm `[data-read-notif]` gọi `POST /api/notifications/:id/read` và reload danh sách thông báo | `document`, `window`, `fetch`, `state` |

### Nhóm 3 — Giao diện Nhân viên (`T14`: `public/js/views/staff.js`)

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-ST1` | `renderStaffWaitlistOptions()` & `syncCreatePriorityReasonUI()` | `US-04`, Quyết định 9.2 | Lọc `state.users` chỉ lấy `role === "patient" && patientId`; nạp filter/create chuyên khoa & bác sĩ; ẩn `#staffWlCreateReasonCustomWrap` mặc định và hiện khi chọn `"__other__"` | `document`, `window`, `state` |
| `UT-ST2` | `createStaffWaitingListEntry(event)` kiểm tra lý do bắt buộc cho `high`/`urgent` và gửi payload tạo hộ | `WL-BR-01`, `WL-BR-02`, `US-04`, Quyết định 9.2 | Ném lỗi tiếng Việt (không gọi `fetch`) nếu chọn `high`/`urgent` mà thiếu lý do; chấp nhận lý do tự nhập `"__other__"` (trim); gửi `POST /api/waiting-list` với `patientId`, `priority`, `priorityReason`, reset form và reload | `document`, `window`, `fetch`, `state` |
| `UT-ST3` | `loadStaffWaitingList()` ghép query bộ lọc, phân quyền render nút quản lý và guard role | `US-04`, `WL-BR-12` | Chỉ đưa tham số khác rỗng vào query string; chỉ render nút sửa ưu tiên/Hủy cho `waiting`/`offered` (ẩn với `cancelled`); bỏ qua nếu `role !== "staff"` | `document`, `window`, `fetch`, `state` |
| `UT-ST4` | `updateWaitingListPriority(id, container)` | `WL-BR-02`, `US-04` | Chặn nếu `high`/`urgent` thiếu lý do; gọi `PATCH /api/waiting-list/:id/priority` với `{ priority, priorityReason }`, hiện `toast`, reload danh sách chờ | `document`, `window`, `fetch`, `state` |
| `UT-ST5` | `cancelStaffWaitingListEntry(id)` | `US-04` | Gọi `POST /api/waiting-list/:id/cancel`, hiện `toast`, reload `GET /api/waiting-list` và `GET /api/offers` | `document`, `window`, `fetch`, `state` |
| `UT-ST6` | `loadStaffOffers()` lọc theo trạng thái và hiển thị danh sách rỗng | `US-05` | Có `staffOfferStatus` → gọi `/api/offers?status=...`; rỗng → gọi `/api/offers` và render `"Chưa có đề xuất điều phối nào."` | `document`, `window`, `fetch`, `state` |
| `UT-ST7` | `loadStaffNotifications()` & `markStaffNotificationRead(id)` | `WL-BR-13`, `US-05` | Cập nhật `#staffUnreadBadge` (ẩn khi `0`); bấm `[data-staff-read-notif]` gọi `POST /api/notifications/:id/read` và reload thông báo | `document`, `window`, `fetch`, `state` |

---

## 3. Tóm tắt phạm vi kiểm thử (Business Rules & AC đã bao phủ)

- **WL-BR-01**: Form đăng ký chờ bệnh nhân (`UT-P1`, `UT-P2`) và form tạo hộ của nhân viên (`UT-ST2`).
- **WL-BR-02**: Bệnh nhân không gửi `patientId`/`priority` và xem ưu tiên chỉ đọc (`UT-P2`, `UT-P4`); nhân viên bắt buộc lý do cho `high`/`urgent` khi tạo hoặc đổi ưu tiên (`UT-ST1`, `UT-ST2`, `UT-ST4`).
- **WL-BR-05 & WL-BR-07**: Thẻ đề xuất `pending` đếm ngược `MM:SS`, vô hiệu hóa nút khi hết hạn (`UT-P6`, `UT-P7`) và phản hồi Chấp nhận/Từ chối (`UT-P8`).
- **WL-BR-12**: Tách biệt quyền và endpoint giữa `patient.js` và `staff.js` (`UT-P3`, `UT-ST3`).
- **WL-BR-13 / US-05**: Hộp thông báo in-app, badge số chưa đọc và đánh dấu đã đọc (`UT-P9`, `UT-ST7`), bảng theo dõi offer của nhân viên (`UT-ST6`).
- **AC-01.1, AC-01.3, AC-01.4, AC-02.1, AC-02.2, AC-02.3, US-04**: Đều được kiểm chứng hành vi UI tương ứng trong `patient.js` và `staff.js`.
- **Coding Standards**: Kiểm tra `escapeHtml` chống XSS (`UT-P1`, `UT-P4`) và xử lý lỗi API `409` qua `toast` (`UT-P5`).

---

## 4. Các dependency được mock

- **`document` (`getElementById`) & `MockElement`**: Mô phỏng DOM nhẹ trong Node.js (hỗ trợ `value`, `textContent`, `classList`, `dataset`, `disabled`, `innerHTML` parser, `querySelector`/`querySelectorAll`, `addEventListener`).
- **`window`**: Mô phỏng `setTimeout`/`clearTimeout`, `setInterval`/`clearInterval` (kiểm chứng vòng đời timer đếm ngược) và `dispatchEvent` (kiểm chứng `CustomEvent("medbook:reload")`).
- **`fetch`**: Mock theo từng endpoint (`METHOD /path`) để kiểm chứng URL, header `X-Demo-User-Id`, JSON body, status `200`/`201`/`409` mà không cần server HTTP hay PostgreSQL.
- **`state` (`public/js/state.js`)**: Reset `state.user`, `state.users`, `state.specializations`, `state.doctors` trước mỗi test để đảm bảo cô lập hoàn toàn.

---

## 5. Những trường hợp chưa được bao phủ hoặc khó kiểm thử

1. **`medbook/public/js/main.js` (`startPolling`, `stopPolling`, `loadAll`, `NAV`, `bindEvents`)**:
   - Các hàm điều phối trong `main.js` không được `export` và file có lời gọi `boot()` ở top-level khi import module, nên không thể unit test trực tiếp trong Node.js nếu không sửa code nguồn `main.js`.
2. **Tương tác trình duyệt thật, CSS (`styles.css`) và Light/Dark theme (`index.html`)**:
   - Mock DOM không kiểm chứng được bố cục CSS, responsive, contrast light/dark theme hay cuộn trang `scrollIntoView`. Cần kiểm thử thủ công trên trình duyệt như đã ghi trong `coding-log.md`.
3. **Test đồng thời `T15` (`IT-30`, `IT-31`, `IT-32` trong `tests/waitlist.test.js`)**:
   - Đây là integration tests chạy `Promise.all` trên HTTP server + PostgreSQL thật (không thuộc unit test cô lập); đã được báo cáo kết quả riêng tại [03-testing-package.md](../../03-testing-package.md).

---

## 6. Giả định và hạn chế

- **Mock DOM tự viết (0 dependency)**: Để giữ ràng buộc không thêm thư viện ngoài (`package.json` chỉ có `express`, `pg`, `eslint`), test dùng `MockElement` hỗ trợ tập selector sử dụng trong `patient.js` và `staff.js` (`#id`, `.class`, `[attr]`, `[attr="val"]`, `tag[attr]`). Nếu code frontend sau này dùng selector phức tạp hơn (như `:not()`, `>`), cần mở rộng helper tương ứng.
- **Node.js ESM auto-detection**: `medbook/package.json` không đặt `"type": "module"`, nên Node v22 phát cảnh báo `MODULE_TYPELESS_PACKAGE_JSON` khi `import()` các file `public/js/*.js` từ test CommonJS; hành vi thực thi và kết quả assert không bị ảnh hưởng.
