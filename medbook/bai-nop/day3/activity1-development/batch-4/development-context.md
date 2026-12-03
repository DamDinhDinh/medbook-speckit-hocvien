# Development Context — Lượt 3 (T13 + T14 + T15): Giao diện Bệnh nhân/Nhân viên, Test đồng thời & Nghiệm thu E2E

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03 | **Vai trò**: Senior Full-Stack Software Engineer  
**Loại tài liệu**: Task Context (chỉ truy xuất thông tin, **không** sinh mã nguồn, **không** lập kế hoạch coding)

> Quy ước: mỗi mục trình bày theo 4 nội dung — **(1) Thông tin / thành phần liên quan**, **(2) Mối liên hệ với coding task**, **(3) Cách dự kiến sử dụng, tái sử dụng hoặc thay đổi**, **(4) Requirement, Business Rule hoặc Acceptance Criteria làm căn cứ**. Nội dung chưa có đủ căn cứ trong tài liệu đầu vào được đánh dấu **`[CẦN XÁC NHẬN]`**.

---

## 0. Thông tin Coding Task

| Mục | Nội dung |
| --- | --- |
| **Task ID** | `T13 + T14 + T15` (Lượt 3) |
| **Task name** | Giao diện Bệnh nhân/Nhân viên, Test đồng thời & Nghiệm thu E2E |
| **Task objective** | Xây dựng giao diện bệnh nhân gồm form đăng ký chờ, danh sách chờ, thẻ đề xuất đếm ngược & hộp thông báo (`T13`); xây dựng giao diện nhân viên để quản lý danh sách chờ, gán ưu tiên & theo dõi offer (`T14`); bổ sung test đồng thời `Promise.all`, chạy lại 14 test cũ và lập bảng truy vết AC → test trong `03-testing-package.md` (`T15`). |
| **Related User Story** | `US-01`, `US-02`, `US-03`, `US-04`, `US-05` (toàn bộ `AC-01.x` → `AC-03.x`) |
| **Phụ thuộc đầu vào** | Đã hoàn thành ở Lượt 1 & Lượt 2 (`T01`–`T12`): schema 3 bảng mới, config/timezone, API `waiting-list`, `offers`, `notifications`, `offerEngine`, và `sweeper`. |
| **Nguồn kế hoạch** | `medbook/bai-nop/day3/activity1-development/02-task-breakdown.md` §1 (`T13`–`T15`), `medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md` §3 (Lượt 3) |

---

## 1. Requirement, User Story và Acceptance Criteria liên quan

| # | Thông tin liên quan | Mối liên hệ với coding task | Cách dự kiến sử dụng / thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 1.1 | **US-01 / AC-01.1, AC-01.2, AC-01.3, AC-01.4** — Bệnh nhân đăng ký danh sách chờ (chuyên khoa bắt buộc, bác sĩ tùy chọn, hình thức khám `in_person`/`online`, khoảng ngày tùy chọn), xem danh sách yêu cầu chờ và tự hủy yêu cầu đang mở. | Phạm vi trực tiếp của `T13` (giao diện bệnh nhân) và cần phủ đầy đủ trong bảng truy vết của `T15`. | `T13` dựng form đăng ký chờ và danh sách "Yêu cầu chờ của tôi" (kèm nút Hủy cho mục đang `waiting`/`offered`) trong `patientView`, hiển thị lỗi `400`/`403`/`404`/`409` qua `toast`. `T15` ánh xạ các test `IT-04`, `IT-20` vào bảng AC → test. | `AcceptanceCriteria.md` AC-01.1 → AC-01.4; `spec.md` FR-001, FR-012 |
| 1.2 | **US-02 / AC-02.1 → AC-02.5** — Bệnh nhân xem chi tiết đề xuất (`SlotOffer`), đếm ngược thời hạn phản hồi `X` phút, bấm **Chấp nhận** / **Từ chối**; xử lý đề xuất hết hạn (`409`), xung đột lịch cá nhân (`409`), và tranh chấp đồng thời trên cùng slot. | Phạm vi trực tiếp của `T13` (thẻ đề xuất đếm ngược + nút Chấp nhận/Từ chối) và trọng tâm kiểm thử đồng thời của `T15`. | `T13` render thẻ đề xuất `pending` kèm đồng hồ đếm ngược theo `expiresAt` và nút Chấp nhận / Từ chối (gọi `POST /api/offers/:id/accept` & `decline`, reload UI sau thao tác). `T15` bổ sung test `Promise.all` cho các ca tranh chấp chưa có và ánh xạ toàn bộ `AC-02.1` → `AC-02.5`. | `AcceptanceCriteria.md` AC-02.1 → AC-02.5; `spec.md` FR-005, FR-007, FR-008, FR-010, FR-011 |
| 1.3 | **US-03 / AC-03.1 → AC-03.5** — Tự động điều phối khi hủy lịch / mở lại slot (`>= 30` phút), hàng chờ trống (`waitlist_empty`), tất cả từ chối/hết hạn (`waitlist_no_candidate`), sát giờ (`< 30` phút), và nhân viên chặn slot (`available → booked` thu hồi offer `revoked`). | Liên quan `T13` (nhận offer & thông báo `offer_revoked`/`offer_expired`), `T14` (hiển thị thông báo `waitlist_empty`, `waitlist_no_candidate`, `waitlist_slot_filled` và theo dõi offer), và `T15` (test đồng thời 2 kích hoạt cùng slot + bảng truy vết `AC-03.1` → `AC-03.5`). | `T13` & `T14` hiển thị đúng các trạng thái offer và thông báo tương ứng từ backend qua polling. `T15` bổ sung test `Promise.all` hai kích hoạt cùng slot và ánh xạ `AC-03.1` → `AC-03.5` vào `03-testing-package.md`. | `AcceptanceCriteria.md` AC-03.1 → AC-03.5; `spec.md` FR-003, FR-006, FR-009 |
| 1.4 | **US-04** — Nhân viên xem danh sách chờ theo bộ lọc (`specializationId`, `doctorId`, `priority`, `status`), tạo yêu cầu chờ hộ bệnh nhân, hủy yêu cầu chờ và gán/điều chỉnh mức ưu tiên y tế (`normal` / `high` / `urgent`) kèm lý do. | Phạm vi trực tiếp của `T14` (giao diện nhân viên). | `T14` bổ sung khu vực quản lý danh sách chờ trong `staffView`: bộ lọc, form đăng ký hộ bệnh nhân (chọn bệnh nhân, chuyên khoa, bác sĩ tùy chọn, hình thức khám, khoảng ngày, mức ưu tiên, lý do), thao tác đổi mức ưu tiên và hủy yêu cầu chờ. | `UserStories.md` US-04; `spec.md` FR-001, FR-002; `02-task-breakdown.md` T14 |
| 1.5 | **US-05 / FR-013** — Bệnh nhân và nhân viên nhận thông báo in-app ở các mốc sự kiện (`offer_created`, `offer_accepted`, `offer_expired`, `offer_revoked`, `waitlist_slot_filled`, `waitlist_no_candidate`, `waitlist_empty`), polling `GET /api/my-offers` & `GET /api/notifications`, và đánh dấu đã đọc (`POST /api/notifications/:id/read`). | Phạm vi trực tiếp của `T13` (hộp thông báo bệnh nhân + polling) và `T14` (hộp thông báo nhân viên + bảng theo dõi offer `GET /api/offers`). | `main.js` thực hiện polling định kỳ khi đã đăng nhập; `patient.js` và `staff.js` hiển thị hộp thông báo kèm nút đánh dấu đã đọc. | `UserStories.md` US-05; `spec.md` FR-013; `02-task-breakdown.md` T13, T14 |
| 1.6 | **FR-014 / SC-005** — Bảo toàn hành vi, request/response/status của 16 endpoint cũ và 14/14 test tích hợp cũ trong `tests/api.test.js`. | Ràng buộc trực tiếp đối với `T13` (không phá luồng đặt/hủy lịch cũ trên UI) và `T15` (chạy lại 14 test cũ). | `T13`/`T14` giữ nguyên các thành phần đặt/xác nhận/hủy lịch và quản lý slot hiện có trong `patient.js`/`staff.js`. `T15` chạy `npm test` xác nhận `14/14` test trong `tests/api.test.js` pass, không sửa `tests/api.test.js`. | `spec.md` FR-014, SC-005; `02-task-breakdown.md` T15 |

---

## 2. Business Rules cần hiện thực

| # | Business Rule | Mối liên hệ với coding task | Cách hiện thực trong phạm vi task | Căn cứ |
| --- | --- | --- | --- | --- |
| 2.1 | **WL-BR-01** — Đăng ký danh sách chờ (bệnh nhân tự đăng ký hoặc nhân viên đăng ký hộ) với chuyên khoa bắt buộc, bác sĩ (tùy chọn), hình thức khám (`in_person`/`online`), khoảng ngày (tùy chọn). | `T13` (form bệnh nhân), `T14` (form nhân viên tạo hộ). | UI cung cấp đúng các trường đầu vào gửi tới `POST /api/waiting-list`; phía bệnh nhân không gửi `patientId` và `priority`. | `BusinessRules.md` WL-BR-01; `waiting-list-api.md` §2.1 |
| 2.2 | **WL-BR-02** — Kiểm soát mức ưu tiên y tế (`urgent > high > normal`): bệnh nhân tự đăng ký mặc định `normal`, chỉ `staff` được gán/đổi mức ưu tiên. | `T13` (ẩn/không cho bệnh nhân chọn ưu tiên), `T14` (cho `staff` chọn/đổi ưu tiên + lý do). | `T13` hiển thị nhãn mức ưu tiên ở chế độ chỉ đọc; `T14` cho phép chọn `normal`/`high`/`urgent` khi tạo hộ và gọi `PATCH /api/waiting-list/:id/priority` trên từng entry còn mở. | `BusinessRules.md` WL-BR-02; `waiting-list-api.md` §2.1, §2.4 |
| 2.3 | **WL-BR-05 & WL-BR-07** — Đề xuất có thời hạn `X = 15` phút (`expiresAt`), bệnh nhân phản hồi Chấp nhận hoặc Từ chối. | `T13` (thẻ đề xuất đếm ngược & 2 nút hành động). | Tính thời gian còn lại dựa trên `expiresAt` từ API; hiển thị đếm ngược rõ ràng và vô hiệu hóa/ẩn nút khi không còn `pending` hoặc đã quá hạn, đồng thời xử lý thông báo lỗi `409` nếu bấm muộn. | `BusinessRules.md` WL-BR-05, WL-BR-07; `waiting-list-api.md` §3.1, §3.3, §3.4 |
| 2.4 | **WL-BR-11** — An toàn tranh chấp đồng thời: tối đa 1 lịch hẹn hoạt động và 1 đề xuất `pending` trên 1 slot; yêu cầu thua nhận `409` tiếng Việt. | Trọng tâm kiểm thử của `T15`. | Bổ sung các ca `Promise.all` trong `tests/waitlist.test.js` kiểm chứng: (1) `acceptOffer` đụng `bookAppointment`, (2) `sweepExpiredOffers` đụng `acceptOffer` / `declineOffer`, (3) hai lần kích hoạt `onSlotBecameAvailable` cùng lúc trên 1 slot (bên cạnh ca 2 `acceptOffer` đã có tại `IT-26`). | `BusinessRules.md` WL-BR-11; `02-task-breakdown.md` T15 |
| 2.5 | **WL-BR-12** — Kiểm tra quyền sở hữu ở service (`403`): UI tách biệt vai trò `patient` và `staff`. | `T13`, `T14`. | `T13` chỉ gọi endpoint của `patient` (`/api/my-waiting-list`, `/api/my-offers`, `/api/notifications`); `T14` chỉ gọi endpoint của `staff` (`/api/waiting-list`, `/api/offers`, `/api/notifications`). | `BusinessRules.md` WL-BR-12; `waiting-list-api.md` §1 |
| 2.6 | **WL-BR-13** — Thông báo in-app qua `notifications`, polling `GET /api/my-offers` và hỗ trợ đánh dấu đã đọc. | `T13`, `T14`. | Polling `GET /api/my-offers` (khi là `patient`) và `GET /api/notifications` (cả `patient` và `staff`) trong `main.js`; hỗ trợ bấm đánh dấu đã đọc qua `POST /api/notifications/:id/read`. | `BusinessRules.md` WL-BR-13; `04-architecture-blueprint.md` §2.1 |
| 2.7 | **WL-BR-14** — Bảo toàn 16 endpoint cũ và 14/14 test tích hợp cũ. | Ràng buộc bắt buộc cho `T13`, `T14`, `T15`. | Không sửa `tests/api.test.js`; chạy lại toàn bộ `tests/api.test.js` ở `T15` và xác nhận 14/14 pass. | `BusinessRules.md` WL-BR-14; `02-task-breakdown.md` T15 |

---

## 3. Module, màn hình hoặc UI component liên quan

| # | Thành phần | Mối liên hệ với coding task | Cách dùng / thay đổi | Căn cứ |
| --- | --- | --- | --- | --- |
| 3.1 | `medbook/public/index.html` — Khung SPA gồm `#patientView` và `#staffView`, thanh điều hướng `#nav` | Chứa toàn bộ markup cho cả `T13` và `T14`. | • Trong `#patientView`: bổ sung khu vực **Đề xuất khung giờ** (thẻ đề xuất đếm ngược), **Đăng ký & Danh sách chờ của tôi**, và **Hộp thông báo**.<br>• Trong `#staffView`: bổ sung khu vực **Quản lý danh sách chờ** (bộ lọc + form tạo hộ + danh sách gán ưu tiên/hủy), **Theo dõi đề xuất điều phối**, và **Hộp thông báo**. | `04-architecture-blueprint.md` §2.1; `02-task-breakdown.md` T13, T14; `index.html` |
| 3.2 | `medbook/public/js/main.js` — Điều phối khởi động, `NAV`, `loadAll()`, `bindEvents()`, lắng nghe `medbook:reload` | Điểm tích hợp chung cho `T13` và `T14`, đồng thời giữ vòng lặp polling. | • Cập nhật `NAV.patient` và `NAV.staff` để điều hướng tới các section mới.<br>• Bổ sung nạp dữ liệu danh sách chờ/đề xuất/thông báo trong `loadAll()` theo `state.user.role`.<br>• Thiết lập polling định kỳ `GET /api/my-offers` (cho `patient`) và `GET /api/notifications` (cho cả 2 vai trò) khi đang đăng nhập, dừng khi đăng xuất (`showLogin`). | `04-architecture-blueprint.md` §2.1; `main.js` dòng 46–140 |
| 3.3 | `medbook/public/js/views/patient.js` — Màn hình Bệnh nhân | Phạm vi chính của `T13`. | Bổ sung các hàm render/thao tác: form đăng ký danh sách chờ (lấy chuyên khoa từ `state.specializations`, bác sĩ từ `state.doctors`), danh sách yêu cầu chờ của tôi + nút Hủy, thẻ đề xuất `pending` có đếm ngược `expiresAt` + nút Chấp nhận / Từ chối, hộp thông báo + nút đánh dấu đã đọc. | `04-architecture-blueprint.md` §2.1; `02-task-breakdown.md` T13; `patient.js` |
| 3.4 | `medbook/public/js/views/staff.js` — Màn hình Nhân viên | Phạm vi chính của `T14`. | Bổ sung các hàm render/thao tác: lọc và xem `GET /api/waiting-list`, form tạo yêu cầu chờ hộ bệnh nhân (danh sách bệnh nhân lấy từ `state.users` lọc `role === "patient"`), đổi mức ưu tiên `normal`/`high`/`urgent` (+ lý do) và hủy yêu cầu chờ, theo dõi `GET /api/offers`, hộp thông báo `staff` + nút đánh dấu đã đọc. | `04-architecture-blueprint.md` §2.1; `02-task-breakdown.md` T14; `staff.js` |
| 3.5 | `medbook/public/styles.css` — Stylesheet chung | Hỗ trợ hiển thị đồng nhất (sáng/tối) cho các thẻ đề xuất, chip ưu tiên/trạng thái, hộp thông báo mới trong `T13`, `T14`. | Tái sử dụng tối đa `.panel`, `.controls`, `.field`, `.btn`, `.chip`, `.rail`; bổ sung tối thiểu class mới (dùng biến màu CSS có sẵn) cho thẻ đề xuất đếm ngược, badge chưa đọc và chip mức ưu tiên (`urgent`/`high`/`normal`). | `index.html`; `styles.css`; Quyết định Human 9.4 |
| 3.6 | Bộ kiểm thử tích hợp & tài liệu truy vết (`medbook/tests/waitlist.test.js`, `medbook/bai-nop/day3/activity1-development/03-testing-package.md`) | Phạm vi chính của `T15`. | Bổ sung test đồng thời `Promise.all` vào `waitlist.test.js`; chạy lại `tests/api.test.js` (không sửa); lập bảng truy vết AC → test tại `03-testing-package.md`. | `02-task-breakdown.md` T15; `HUONG-DAN-DAY-DU.md` dòng 479, 487 |

---

## 4. Service, API hoặc utility có thể tái sử dụng hoặc cần thay đổi

### 4.1. Frontend utilities & state hiện có (tái sử dụng)

| # | Thành phần | Mối liên hệ với coding task | Cách tái sử dụng | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.1 | `medbook/public/js/api.js` (`el`, `today`, `escapeHtml`, `updateMetric`, `toast`, `api`, `roleLabel`) | Dùng cho mọi gọi API, render an toàn chống XSS và thông báo lỗi/thành công ở `T13`, `T14`. | • Dùng `api(path, options)` (tự gắn `X-Demo-User-Id` và ném `Error(payload.error)` khi `!response.ok`).<br>• Dùng `escapeHtml` cho toàn bộ dữ liệu API render ra HTML.<br>• Dùng `el`, `toast`, `updateMetric`. | `api.js` dòng 1–48; `02-task-breakdown.md` T13 |
| 4.2 | `medbook/public/js/state.js` (`state`, `labels`) | Chứa dữ liệu dùng chung (`state.user`, `state.users`, `state.specializations`, `state.doctors`) và bảng nhãn tiếng Việt `labels`. | • Tái sử dụng `state.specializations`, `state.doctors` cho dropdown chuyên khoa/bác sĩ ở form đăng ký chờ (`T13`, `T14`).<br>• Tái sử dụng `state.users` (lọc `role === 'patient' && patientId`) cho dropdown chọn bệnh nhân trong form tạo hộ của `staff` (`T14`).<br>• Mở rộng `labels` cho các trạng thái/mức ưu tiên mới (`waiting`, `offered`, `fulfilled`, `normal`, `high`, `urgent`, `pending`, `accepted`, `declined`, `expired`, `revoked`). | `state.js` dòng 1–18; `userRepository.js` dòng 3–6 |
| 4.3 | `medbook/public/js/ui.js` (`empty`, `onClick`, `renderRail`, `dayLabel`, `appointmentChip`, `slotChip`) | Helper dựng danh sách và gắn sự kiện click an toàn (`try/catch` → `toast`) cho `T13`, `T14`. | Dùng `empty()` cho trạng thái rỗng; dùng `onClick(node, selector, handler)` để mọi nút hành động (Hủy, Chấp nhận, Từ chối, Đổi ưu tiên, Đánh dấu đã đọc) tự bắt lỗi `409`/`403`/`400` hiện `toast`. | `ui.js` dòng 51–151 |
| 4.4 | `medbook/public/js/views/login.js` (`showLogin`) | Quản lý đăng xuất và chuyển màn hình. | Khi `showLogin()` được gọi (đăng xuất hoặc hết phiên), cần đảm bảo dừng timer polling và timer đếm ngược (qua callback/event hoặc export từ `main.js`/`patient.js`). | `login.js` dòng 4–9; `main.js` dòng 123 |

### 4.2. Backend APIs sẵn sàng tiêu thụ (từ Lượt 1 & Lượt 2, không sửa đổi)

| # | Endpoint | Mối liên hệ với coding task | Cách tiêu thụ ở `T13`, `T14`, `T15` | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.5 | `POST /api/waiting-list` | Đăng ký chờ (`T13` bệnh nhân, `T14` nhân viên tạo hộ). | `T13` gửi `{ specializationId, doctorId?, preferredType, desiredDateFrom?, desiredDateTo? }`. `T14` gửi kèm `patientId`, `priority`, `priorityReason?`. | `waitingList.routes.js` dòng 9–19; `waiting-list-api.md` §2.1 |
| 4.6 | `GET /api/my-waiting-list` | Hiển thị danh sách yêu cầu chờ của bệnh nhân (`T13`). | Gọi khi tải `patientView` và sau khi tạo/hủy/chấp nhận offer. | `waitingList.routes.js` dòng 21–28; `waiting-list-api.md` §2.2 |
| 4.7 | `GET /api/waiting-list` | Hiển thị toàn bộ danh sách chờ cho nhân viên (`T14`), lọc theo `specializationId`, `doctorId`, `priority`, `status`. | Gọi khi tải `staffView` và khi thay đổi bộ lọc. | `waitingList.routes.js` dòng 30–37; `waiting-list-api.md` §2.3 |
| 4.8 | `PATCH /api/waiting-list/:id/priority` | Nhân viên đổi mức ưu tiên y tế (`T14`). | Gửi `{ priority, priorityReason }` khi nhân viên cập nhật mức ưu tiên trên entry `waiting`/`offered`. | `waitingList.routes.js` dòng 39–50; `waiting-list-api.md` §2.4 |
| 4.9 | `POST /api/waiting-list/:id/cancel` | Bệnh nhân hủy yêu cầu chờ (`T13`) hoặc nhân viên hủy (`T14`). | Gọi khi bấm nút Hủy trên entry `waiting`/`offered`; sau đó reload danh sách chờ (và offer nếu có). | `waitingList.routes.js` dòng 52–69; `waiting-list-api.md` §2.5 |
| 4.10 | `GET /api/my-offers` | Bệnh nhân polling nhận đề xuất khung giờ (`T13`). | `main.js` polling định kỳ; `patient.js` hiển thị các đề xuất (đặc biệt `status === 'pending'`) với đếm ngược theo `expiresAt`. | `offers.routes.js` dòng 9–19; `waiting-list-api.md` §3.1 |
| 4.11 | `GET /api/offers` | Nhân viên theo dõi đề xuất điều phối (`T14`), lọc theo `status`, `slotId`. | Gọi khi tải `staffView` và khi đổi bộ lọc trạng thái offer. | `offers.routes.js` dòng 21–31; `waiting-list-api.md` §3.2 |
| 4.12 | `POST /api/offers/:id/accept` & `POST /api/offers/:id/decline` | Bệnh nhân phản hồi đề xuất (`T13`); cũng là đối tượng test đồng thời của `T15`. | `T13` gọi khi bấm Chấp nhận / Từ chối; reload lịch hẹn, danh sách chờ, đề xuất và slot; hiện `toast` khi thành công hoặc khi nhận `409`. `T15` gọi qua `Promise.all` trong `waitlist.test.js`. | `offers.routes.js` dòng 33–69; `waiting-list-api.md` §3.3, §3.4 |
| 4.13 | `GET /api/notifications` & `POST /api/notifications/:id/read` | Hộp thông báo in-app cho cả bệnh nhân (`T13`) và nhân viên (`T14`). | `main.js` polling `GET /api/notifications`; bấm đánh dấu đã đọc gọi `POST /api/notifications/:id/read`. | `notifications.routes.js` dòng 7–28; `waiting-list-api.md` §4.1, §4.2 |
| 4.14 | API hiện có: `GET /api/specializations`, `GET /api/doctors`, `GET /api/demo-users`, `POST /api/appointments` | Nguồn dữ liệu dropdown cho UI (`T13`, `T14`) và đối tượng tranh chấp với `acceptOffer` (`T15`). | `T13`/`T14` dùng lại `state.specializations`, `state.doctors`, `state.users` đã tải sẵn. `T15` gọi `POST /api/appointments` song song với `POST /api/offers/:id/accept` bằng `Promise.all`. | `auth.routes.js`; `doctors.routes.js`; `appointments.routes.js` |

### 4.3. Backend service dùng trực tiếp trong test đồng thời (`T15`)

| # | Thành phần | Mối liên hệ với coding task | Cách sử dụng trong `T15` | Căn cứ |
| --- | --- | --- | --- | --- |
| 4.15 | `offerEngine.sweepExpiredOffers()` & `offerEngine.onSlotBecameAvailable(slotId)` | Cần kiểm thử tranh chấp đồng thời với `accept`/`decline` và hai kích hoạt cùng slot (`T15`). | Gọi song song trong `Promise.all` cùng với `fetch` tới `/api/offers/:id/accept` hoặc `/api/offers/:id/decline` hoặc gọi 2 lần `onSlotBecameAvailable(slotId)` trong `tests/waitlist.test.js`. | `02-task-breakdown.md` T15; `waitlist.test.js` dòng 8, 725 |

---

## 5. Data entity, DTO và trạng thái dữ liệu liên quan

### 5.1. `WaitingListEntry` DTO (từ `POST /api/waiting-list`, `GET /api/my-waiting-list`, `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`, `POST /api/waiting-list/:id/cancel`)

- **Trường trả về** (theo `waitingListRepository.js` dòng 65–80): `id`, `patientId`, `patientName`, `specializationId`, `specialization`, `doctorId` (`null` nếu bất kỳ bác sĩ), `doctorName` (`null` nếu bất kỳ bác sĩ), `preferredType` (`"in_person"` | `"online"`), `desiredDateFrom` (`YYYY-MM-DD` hoặc `null`), `desiredDateTo` (`YYYY-MM-DD` hoặc `null`), `priority` (`"urgent"` | `"high"` | `"normal"`), `priorityReason` (`string` | `null`), `status` (`"waiting"` | `"offered"` | `"fulfilled"` | `"cancelled"`), `createdAt` (ISO-8601).
- **Mối liên hệ với `T13`/`T14`**: Dùng để hiển thị danh sách yêu cầu chờ ở bệnh nhân và nhân viên; chỉ cho phép hủy khi `status` là `waiting` hoặc `offered`; chỉ cho phép đổi mức ưu tiên (`staff`) khi `status` là `waiting` hoặc `offered`.
- **Căn cứ**: `data-model.md` §2.1; `waiting-list-api.md` §2.1–§2.5; `waitingListRepository.js` dòng 63–87.

### 5.2. `AppointmentOffer` DTO (từ `GET /api/my-offers` và `GET /api/offers`)

- **Trường trả về của `GET /api/my-offers`** (theo `offerRepository.js` dòng 256–272): `id`, `slotId`, `waitingEntryId`, `patientId`, `status` (`"pending"` | `"accepted"` | `"declined"` | `"expired"` | `"revoked"`), `expiresAt` (ISO-8601), `respondedAt` (ISO-8601 | `null`), `createdAt` (ISO-8601), `doctorId`, `doctorName`, `specialization`, `room`, `date` (`YYYY-MM-DD`), `startTime` (`HH:MM`), `endTime` (`HH:MM`), `preferredType`.
- **Trường bổ sung của `GET /api/offers` (staff)** (theo `offerRepository.js` dòng 297–316): có thêm `patientName`, `appointmentId`, `priority`.
- **Mối liên hệ với `T13`/`T14`**: `T13` dùng `expiresAt` để tính đếm ngược và chỉ hiển thị nút Chấp nhận / Từ chối khi `status === "pending"`. `T14` hiển thị `patientName`, `priority`, `status`, `expiresAt` để nhân viên theo dõi điều phối.
- **Căn cứ**: `data-model.md` §2.2; `waiting-list-api.md` §3.1, §3.2; `offerRepository.js` dòng 256–327.

### 5.3. `Notification` DTO (từ `GET /api/notifications` và `POST /api/notifications/:id/read`)

- **Trường trả về** (theo `notificationRepository.js` dòng 3–13): `id`, `eventType` (`"offer_created"`, `"offer_accepted"`, `"offer_expired"`, `"offer_revoked"`, `"waitlist_slot_filled"`, `"waitlist_no_candidate"`, `"waitlist_empty"`), `title`, `message`, `relatedEntityType`, `relatedEntityId`, `isRead` (`boolean`), `readAt` (ISO-8601 | `null`), `createdAt` (ISO-8601).
- **Mối liên hệ với `T13`/`T14`**: Render hộp thông báo, phân biệt trạng thái chưa đọc (`!isRead`) / đã đọc (`isRead`), gọi `POST /api/notifications/:id/read` khi người dùng bấm đánh dấu đã đọc.
- **Căn cứ**: `data-model.md` §2.3; `waiting-list-api.md` §4.1, §4.2; `notificationRepository.js` dòng 3–13.

---

## 6. Source code hoặc file hiện có cần xem xét

| # | Đường dẫn file | Lý do cần xem xét cho `T13 + T14 + T15` | Hướng tác động |
| --- | --- | --- | --- |
| 6.1 | `medbook/public/index.html` | Chứa layout `#patientView` và `#staffView` hiện tại (dòng 149–260). | Chỉnh sửa: thêm section danh sách chờ, đề xuất, hộp thông báo cho `patient` và `staff`. |
| 6.2 | `medbook/public/js/main.js` | Chứa `NAV`, `renderUserShell`, `loadAll`, `bindEvents`, `medbook:reload`. | Chỉnh sửa: cập nhật `NAV`, nạp dữ liệu mới trong `loadAll`, thêm polling `my-offers` & `notifications`. |
| 6.3 | `medbook/public/js/views/patient.js` | Chứa toàn bộ UI logic của bệnh nhân hiện có (`loadSpecializations`, `loadDoctors`, `loadSlots`, `bookAppointment`, `loadMyAppointments`, `cancelAppointment`). | Chỉnh sửa: thêm phần danh sách chờ, thẻ đề xuất đếm ngược, hộp thông báo bệnh nhân; giữ nguyên logic đặt/hủy lịch cũ. |
| 6.4 | `medbook/public/js/views/staff.js` | Chứa toàn bộ UI logic của nhân viên hiện có (`loadStaffAppointments`, `loadManageSlots`, `createSlot`, `updateSlot`). | Chỉnh sửa: thêm quản lý danh sách chờ, gán ưu tiên, theo dõi offer, hộp thông báo nhân viên; giữ nguyên logic cũ. |
| 6.5 | `medbook/public/js/state.js` & `medbook/public/js/api.js` & `medbook/public/js/ui.js` & `medbook/public/js/views/login.js` | Chứa helper dùng chung, nhãn `labels`, danh sách `state.users` và hàm `showLogin()`. | `state.js`: có thể bổ sung nhãn trạng thái/ưu tiên vào `labels`; `api.js`/`ui.js`: tái sử dụng; `login.js`/`main.js`: dọn timer polling khi logout. |
| 6.6 | `medbook/public/styles.css` | Định nghĩa design tokens, `.panel`, `.rail`, `.chip`, `.btn`, theme sáng/tối. | Tham chiếu class sẵn có; chỉ thêm tối thiểu CSS nếu cần cho thẻ đề xuất/đếm ngược/hộp thông báo. |
| 6.7 | `medbook/tests/waitlist.test.js` | Đã có `IT-01`–`IT-29`, các helper (`addSlot`, `addEntry`, `addOffer`, `withHttpServer`, `migrateAndSeed`). | Chỉnh sửa: bổ sung các test đồng thời `Promise.all` của `T15`. |
| 6.8 | `medbook/tests/api.test.js` | Chứa 14 test tích hợp cũ (`WL-BR-14`). | **Chỉ đọc & chạy, không sửa đổi**. |

---

## 7. Coding conventions và technical constraints

1. **ES Module ở Frontend, không framework/build tool**:
   - Toàn bộ `medbook/public/js/` là Vanilla JS dùng ES Modules (`import`/`export`), nạp qua `<script type="module" src="/js/main.js">`, **0 dependency frontend** (không React/Vue/bundler).
2. **ESLint chuẩn repo (`medbook/.eslintrc.json`)**:
   - `eslint:recommended`, `ecmaVersion: 2022`, `sourceType: "module"`; bắt buộc dấu chấm phẩy (`"semi": ["error", "always"]`), cấm biến không dùng (`"no-unused-vars"`, ngoại trừ tiền tố `_`) và biến chưa khai báo (`"no-undef"`). Mọi file mới/sửa trong `public/js/` và `tests/` phải pass `npm run lint` với 0 errors.
3. **Bảo mật XSS & xử lý lỗi UI**:
   - Mọi chuỗi dữ liệu động render qua `innerHTML` phải đi qua `escapeHtml(...)` (`api.js`).
   - Mọi thao tác gọi API qua nút bấm phải đi qua `onClick(...)` (`ui.js`) hoặc `guard(...)` (`main.js`) để lỗi `4xx`/`409` hiển thị qua `toast(error.message)`, không nuốt lỗi im lặng.
4. **Quy ước thời gian & múi giờ (`R-03`)**:
   - DB lưu `expires_at` là `timestamptz` (API trả ISO-8601 UTC); UI tính đếm ngược bằng `new Date(offer.expiresAt).getTime() - Date.now()` nên độc lập với múi giờ trình duyệt. Riêng phần tạo slot hoặc nhập ngày `YYYY-MM-DD` giữ quy ước ngày địa phương qua `today()` (`api.js`).
5. **Chạy kiểm thử tuần tự trên PostgreSQL thật (`T15`)**:
   - `npm test` chạy `node --test --test-concurrency=1 tests/*.test.js` vì `api.test.js` và `waitlist.test.js` cùng dùng `migrateAndSeed({ reset: true })` (có `TRUNCATE`). Test đồng thời `Promise.all` gửi request song song trong nội bộ một ca test, không chạy song song giữa các file test.
6. **Không sửa 16 endpoint cũ và 14 test cũ (`WL-BR-14`)**:
   - `medbook/tests/api.test.js` giữ nguyên tuyệt đối.

---

## 8. Dependencies và technical risks

| # | Dependency / Risk | Mô tả & Mối liên hệ với `T13 + T14 + T15` | Hướng kiểm soát trong phạm vi task | Căn cứ |
| --- | --- | --- | --- | --- |
| 8.1 | **Phụ thuộc hoàn toàn vào Backend Lượt 1 & Lượt 2 (`T01`–`T12`)** | `T13`–`T15` tiêu thụ các API và engine đã hoàn tất ở Lượt 1 & Lượt 2. | Các API đã pass test `IT-20`–`IT-29` và handoff Lượt 2. | `03-next-batches-plan.md`; `batch-3/development-handoff.md` |
| 8.2 | **Rò rỉ `setInterval` khi polling hoặc đếm ngược (`T13`, `T14`)** | Nếu `main.js` tạo `setInterval` mỗi lần `loadAfterLogin()` hoặc `patient.js` tạo timer đếm ngược mỗi lần render mà không `clearInterval`, chuyển tài khoản (logout/login lại) hoặc polling lặp lại sẽ tạo nhiều timer chồng chéo. | Lưu tham chiếu timer và luôn `clearInterval` trước khi tạo mới hoặc khi `showLogin()`. | `main.js`; `login.js` |
| 8.3 | **Trễ hiển thị hoặc đồng hồ đếm ngược lệch với server (`T13`)** | Nếu đồng hồ đếm ngược về `00:00` trên UI nhưng sweeper chưa kịp quét (`OFFER_SWEEP_INTERVAL_MS = 15000`), người dùng có thể thấy thẻ hoặc bấm nhầm. | Khi đếm ngược `<= 0`, hiển thị trạng thái đã hết hạn trên UI và gọi lại polling `my-offers`; nếu vẫn bấm kịp trước khi UI cập nhật, backend trả `409` và `toast` hiển thị thông báo tiếng Việt. | `04-architecture-blueprint.md` §5 rủi ro 7; `waiting-list-api.md` §3.3 |
| 8.4 | **Test `IT-12` của Lượt 1 đang fail sẵn trong `waitlist.test.js`** | Theo `batch-3/development-handoff.md` §7 mục 1, `IT-12 R-1` (`waitlist.test.js#L189`) đang fail sẵn từ Lượt 1 khi chạy toàn bộ `npm test`. | Theo quyết định Human (9.5): giữ nguyên không sửa code Lượt 1 trong phạm vi `T15`; ghi nhận rõ kết quả thực tế của `tests/api.test.js` (`14/14`), các test mới của `T15`, và tình trạng fail sẵn của `IT-12` trong `03-testing-package.md`. | `batch-3/development-handoff.md` §5, §7; Quyết định Human 9.5 |
| 8.5 | **Race condition thật trong test `Promise.all` (`T15`)** | Khi test `acceptOffer` đụng `bookAppointment` hoặc `sweepExpiredOffers` đụng `accept`/`decline`, nếu dữ liệu test chuẩn bị không đúng thời điểm hoặc port server chưa sẵn sàng, test có thể flaky. | Dùng `withHttpServer` / `startTestServer()` trên `127.0.0.1:0`, chuẩn bị fixture DB sạch trước `Promise.all`, và assert bất biến sau khi cả hai promise hoàn tất (ví dụ: tổng lịch hẹn hoạt động `=== 1`, tập status hợp lệ như `[200, 409]`). | `waitlist.test.js` dòng 636–663 (`IT-26`) |

---

## 9. Quyết định đã chốt của Human (sau review các điểm mở)

Toàn bộ 5 điểm mở đã được Human chốt ngày 2026-12-03, sẵn sàng chuyển sang bước lập Implementation Blueprint:

| # | Nội dung | Mối liên hệ với task | Quyết định đã chốt |
| --- | --- | --- | --- |
| 9.1 | **Chu kỳ polling frontend trong `main.js`** | `T13`, `T14` (`main.js`) | **Chọn `15000ms`** (khớp chu kỳ sweeper): polling `GET /api/my-offers` (khi là `patient`) và `GET /api/notifications` (cả `patient` và `staff`), dừng timer khi đăng xuất (`showLogin`). |
| 9.2 | **Trường `priorityReason` trên giao diện Nhân viên** | `T14` (`staff.js`, `index.html`) | **Bắt buộc ở UI** khi nhân viên gán/đổi mức ưu tiên lên `high` hoặc `urgent`: cung cấp sẵn `< 5` lý do phổ biến để chọn nhanh kèm lựa chọn **"Khác"** để tự điền tay. (Backend `waitingListService.js` giữ nguyên không đổi). |
| 9.3 | **Phạm vi hiển thị đề xuất & thông báo trên UI** | `T13`, `T14` | **Gọn tối đa**: khu vực đề xuất của bệnh nhân (`T13`) chỉ hiển thị các offer đang `pending` (nổi bật với đếm ngược + nút Chấp nhận / Từ chối); hộp thông báo (`T13`, `T14`) hiển thị danh sách thông báo kèm nút đánh dấu đã đọc (`POST /api/notifications/:id/read`), không cần bộ lọc/nút phụ phức tạp. |
| 9.4 | **Bổ sung CSS trong `medbook/public/styles.css`** | `T13`, `T14` (`styles.css`) | **Cho phép bổ sung tối thiểu** CSS trong `styles.css` (dùng chung biến màu CSS có sẵn để giữ đồng bộ light/dark theme) cho thẻ đề xuất nổi bật / đếm ngược, badge số thông báo chưa đọc, và chip mức ưu tiên (`urgent`/`high`/`normal`). |
| 9.5 | **Vị trí file `03-testing-package.md` và xử lý `IT-12`** | `T15` | • Xuất file tại `medbook/bai-nop/day3/activity1-development/03-testing-package.md` (khớp `HUONG-DAN-DAY-DU.md` & `02-task-breakdown.md`).<br>• Giữ nguyên `IT-12` (không sửa code Lượt 1 trong phạm vi `T15`), chỉ ghi nhận rõ kết quả fail sẵn của `IT-12` trong báo cáo kiểm thử. |
