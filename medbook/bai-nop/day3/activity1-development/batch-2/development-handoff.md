# Development Handoff — Batch 2: T02 + T03 + T04 + T06

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Vai trò đánh giá**: Technical Lead  
**Phạm vi**: Lượt 1 (`T02 + T03 + T04 + T06`) — Nền nghiệp vụ & Phát hành Offer  
**Tài liệu tham chiếu**:
- Task Plan: [02-task-breakdown.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/02-task-breakdown.md), [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md)
- Development Context: [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/development-context.md)
- Coding Log: [coding-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/coding-log.md)
- Unit Test Report: [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/unit-test-report.md)
- Code Review Report: [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/review-report.md)

---

## 1. Đánh giá mức độ sẵn sàng trước khi bàn giao QA

| # | Tiêu chí | Đánh giá | Bằng chứng |
| --- | --- | --- | --- |
| 1 | Coding task được thực hiện đúng phạm vi | **Đạt** | Triển khai đúng 4 task của Lượt 1 (`T02`, `T03`, `T04`, `T06`) và 8 quyết định Phương án A tại §10b của [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/development-context.md). Không sửa 16 endpoint cũ, 6 bảng cũ, `slotRepository.js`, `appointmentService.js`, `slotService.js`, `public/`, `package.json`. |
| 2 | Business Rules và Acceptance Criteria liên quan đã được hiện thực | **Đạt** | Đã hiện thực và kiểm chứng trên HTTP + PostgreSQL 16 thật: `US-01` (`AC-01.1` → `AC-01.4`), `US-03` (`AC-03.1` → `AC-03.5` phần T03/T04/T06), `US-04`, `US-05`, `US-07` và các rule `WL-BR-01`, `WL-BR-02`, `WL-BR-03`, `WL-BR-04`, `WL-BR-05`, `WL-BR-09`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`, `WL-BR-14`. |
| 3 | Unit Tests đã được thực thi và đạt yêu cầu | **Đạt** | Chạy trực tiếp sau commit `aef64ee`: `npm test` đạt **96/96 pass** (`0 fail`, `0 skipped` — gồm 60 unit test, 22 integration test `waitlist.test.js` và 14 test hồi quy `api.test.js` trên PostgreSQL 16); `npm run lint` (`eslint .`) **pass** (0 lỗi, 0 cảnh báo). |
| 4 | Code Review đã hoàn thành | **Đạt** | [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/review-report.md) đã review đầy đủ `T02 + T03 + T04 + T06`, phân loại 6 issue (`CR-01`..`CR-03` Major, `CR-04`..`CR-06` Minor), xử lý xong toàn bộ `Major` và ghi nhận quyết định Human giữ lại `Minor`. |
| 5 | Không còn Critical Issue chưa được xử lý | **Đạt** | Không có issue mức `Critical` hay `Major` còn mở: `CR-01` (retry ứng viên), `CR-02` (thứ tự khóa `FOR UPDATE`) đã sửa ở `ea3a900`; `CR-03` (chạy DB thật + sửa lỗi `42P08` ép kiểu `$9::integer` trong `waitingListRepository.create`) đã hoàn tất ở `aef64ee`. |
| 6 | Các hạn chế, giả định và rủi ro còn lại đã được ghi nhận | **Đạt** | Đã ghi nhận rõ trong `coding-log.md`, `unit-test-report.md` (§4–§6) và `review-report.md` (§4, §6): phạm vi mock của unit test, 3 Minor issues (`CR-04`..`CR-06`) giữ lại có chủ đích, và ranh giới Lượt 1 chưa gồm `T07`–`T15`. |

---

## 2. Coding task đã thực hiện

- **T02 — Config & Timezone**: Đọc và validate `OFFER_TTL_MINUTES` (`15`), `OFFER_MIN_LEAD_MINUTES` (`30`), `OFFER_SWEEP_INTERVAL_MS` (`15000`), `APP_TIMEZONE` (`Asia/Ho_Chi_Minh`) trong một module dùng chung; khai báo env trong Docker Compose và `.env.example`.
- **T03 — Notifications**: Xây dựng repository, service (`notifyUser`, `notifyStaff`, `listMyNotifications`, `markAsRead`) và routes (`GET /api/notifications`, `POST /api/notifications/:id/read`) hỗ trợ chạy trong transaction của caller qua `client`.
- **T04 — Waiting List CRUD & Phân quyền**: Mở rộng repository và tạo service/routes cho 5 endpoint (`/api/waiting-list`, `/api/my-waiting-list`, `/api/waiting-list/:id/priority`, `/api/waiting-list/:id/cancel`); thu hồi offer `pending → revoked` và gửi thông báo `offer_revoked` khi hủy entry đang `offered`.
- **T06 — Offer Engine**: Xây dựng `offerRepository` và `offerEngine.onSlotBecameAvailable(slotId)` chạy trong transaction, khóa slot `FOR UPDATE`, kiểm tra trạng thái/pending offer/lead time trước khi gọi `findBestCandidateForSlot`, retry chọn ứng viên khi tranh chấp, phát hành offer `pending` (`now() + TTL`) hoặc thông báo `waitlist_empty` / `waitlist_no_candidate` cho `staff`.

---

## 3. Các thành phần chính đã thay đổi

| Thành phần | Trạng thái | Mô tả thay đổi |
| --- | --- | --- |
| [env.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/config/env.js) | Mới (`T02`) | Đọc/validate 4 biến môi trường, throw lỗi lúc khởi động nếu sai định dạng hoặc timezone không hợp lệ. |
| [docker-compose.yml](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/docker-compose.yml), [.env.example](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/.env.example) | Sửa (`T02`) | Khai báo và đồng bộ 4 biến môi trường `OFFER_*`, `APP_TIMEZONE`. |
| [notificationRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/notificationRepository.js), [notificationService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/notificationService.js), [notifications.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/notifications.routes.js) | Mới (`T03`) | CRUD thông báo in-app, kiểm tra quyền sở hữu `403`, hỗ trợ `client` transaction. |
| [waitingListRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/waitingListRepository.js), [userRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/userRepository.js), [doctorRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/doctorRepository.js) | Sửa (`T04`/`T06`) | Giữ nguyên hàm cũ; bổ sung CRUD danh sách chờ và helper tra cứu `patientId`/`staff`/`doctor`/`specialization`. |
| [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js), [waitingList.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/waitingList.routes.js) | Mới (`T04`) | Validate input, phân quyền `patient`/`staff`, đồng bộ thứ tự khóa khi hủy entry `offered` (`CR-02`). |
| [offerRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/offerRepository.js), [offerEngine.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerEngine.js) | Mới (`T06`) | `onSlotBecameAvailable(slotId)` kèm retry chọn ứng viên (`CR-01`), xử lý `23505` an toàn. |
| [server.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/server.js) | Sửa (`T02`–`T04`) | Nạp `env.js` và mount `waitingList.routes.js`, `notifications.routes.js` dưới `/api`. |
| [waitlist.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js) & 4 file `*.unit.test.js` | Mới / Sửa | Bổ sung `IT-20`..`IT-22` và 32 unit test cho Batch 2. |

---

## 4. Business Rules và Acceptance Criteria đã hiện thực

- **US-01 (`AC-01.1` → `AC-01.4`) & `WL-BR-01`, `WL-BR-02`, `WL-BR-12`**: Đăng ký danh sách chờ, validate chuyên khoa/bác sĩ/ngày `YYYY-MM-DD`, chặn `patient` tự gán `priority != 'normal'` (`403`), chặn hủy bản ghi của người khác (`403`), bắt trùng mục tiêu `23505` (`409`), thu hồi offer `pending → revoked` và tạo thông báo `offer_revoked` khi hủy entry đang `offered`.
- **US-03 (`AC-03.1` → `AC-03.5` phần T03/T04/T06) & `WL-BR-03`, `WL-BR-04`, `WL-BR-05`, `WL-BR-09`, `WL-BR-11`**: Phát hành offer khi slot `available` đủ lead time (`>= 30` phút theo `Asia/Ho_Chi_Minh`), retry chọn ứng viên kế tiếp khi tranh chấp, thông báo `waitlist_empty` / `waitlist_no_candidate` cho `staff` khi không có ứng viên, xử lý an toàn `one_pending_offer_per_slot` (`23505`).
- **US-04, US-05, US-07 & `WL-BR-13`**: API xem/lọc danh sách chờ và cập nhật ưu tiên cho `staff`; API hộp thông báo in-app (`GET /api/notifications`, `POST /api/notifications/:id/read`); cấu hình `OFFER_TTL_MINUTES` và các tham số qua biến môi trường.

---

## 5. Kết quả Unit Tests

Xác minh trực tiếp tại thư mục `medbook/` sau commit `aef64ee` (PostgreSQL 16 Docker `medbook-db-1`, cổng `55432`):
- **`npm test` (`node --test --test-concurrency=1 tests/*.test.js`)**: **96/96 pass** (`0 fail`, `0 skipped`), gồm:
  - `tests/api.test.js` (hồi quy hệ thống cũ, `WL-BR-14`): **14/14 pass**
  - `tests/waitlist.test.js` (`IT-01`..`IT-22` trên HTTP + PostgreSQL 16 thật): **22/22 pass**
  - `envConfig.unit.test.js`: **5/5 pass** (`UT-E1`..`UT-E5`)
  - `notificationService.unit.test.js`: **7/7 pass** (`UT-N1`..`UT-N7`)
  - `waitingListService.unit.test.js`: **9/9 pass** (`UT-W1`..`UT-W9`)
  - `offerEngine.unit.test.js`: **11/11 pass** (`UT-O1`..`UT-O10`, `UT-O7b`)
  - Unit test nền T01/T05 (`waitlistMigration.unit.test.js`, `waitingListRepository.unit.test.js`): **28/28 pass**
- **`npm run lint` (`eslint .`)**: **Pass** (0 lỗi, 0 cảnh báo).

---

## 6. Kết quả Code Review

Theo [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/review-report.md):
- **Đã xử lý (Major)**:
  - `CR-01`: Bổ sung retry tối đa 5 lần trong `offerEngine.onSlotBecameAvailable` khi ứng viên bị tranh chấp trạng thái `waiting`.
  - `CR-02`: Đồng bộ thứ tự khóa trong `waitingListService.cancelEntry` (`appointment_offers` `FOR UPDATE` trước `waiting_list_entries` `FOR UPDATE`).
  - `CR-03` *(đã hoàn tất)*: Bổ sung assertion cho `GET /api/my-waiting-list`, `GET /api/waiting-list` (filter) và thông báo `offer_revoked` trong `IT-20`/`IT-21`; chạy `npm test` trên PostgreSQL 16 thật (phát hiện & sửa lỗi `42P08` ép kiểu `$9::integer` trong `waitingListRepository.create` ở commit `aef64ee`).
- **Chưa xử lý**:
  - `CR-04`, `CR-05`, `CR-06` *(Minor)*: Parse ID lỏng qua `toInt` và thiếu guard `user.patientId`, chưa khôi phục `require.cache` trong `test.after()`, lặp logic tra cứu user/staff giữa các service — được Human giữ lại theo phạm vi.

---

## 7. Known Issues và rủi ro còn lại

1. **Phạm vi Lượt 1 chưa khép kín toàn bộ luồng E2E**: Các task Lượt 2 (`T07` tạm giữ slot, `T08` hook sau commit, `T09`/`T10` accept/decline offer, `T11` sweeper, `T12` API xem offer) và Lượt 3 (`T13`–`T15` UI & concurrency) chưa triển khai. QA ở mốc này kiểm thử theo phạm vi API của Lượt 1 (`T02`–`T04`, `T06`) và hồi quy 16 endpoint cũ.
2. **Các issue Minor giữ lại (`CR-04`, `CR-05`, `CR-06`)**: Rủi ro thấp trong phạm vi hiện tại, cần lưu ý nếu mở rộng sau này.

---

## 8. Kết luận của AI

- **Đề xuất**: **PASS – Ready for QA** *(trong phạm vi Lượt 1: `T02 + T03 + T04 + T06`)*
- **Căn cứ**:
  1. Toàn bộ **96/96** test (60 unit test + 22 integration test trên PostgreSQL 16 + 14 test hồi quy cũ `WL-BR-14`) và `eslint .` đã chạy pass sau commit sửa lỗi cuối (`aef64ee`).
  2. Toàn bộ issue `Major` (`CR-01`, `CR-02`, `CR-03`) đã được xử lý và kiểm chứng; không còn `Critical` issue.
  3. Lần chạy trên PostgreSQL 16 thật đã phát hiện và vá triệt để lỗi `42P08` ở `waitingListRepository.create`.
- **Lưu ý bàn giao QA**: QA kiểm thử các thành phần của Lượt 1 (Config/TZ, Notifications API, Waiting List CRUD & phân quyền, `offerEngine.onSlotBecameAvailable`, hồi quy 16 endpoint cũ); luồng khép kín (`T07`–`T12`) sẽ bàn giao ở Lượt 2.

---

## 9. Quyết định cuối cùng của Human

- [x] **PASS – Ready for QA**
- [ ] **FAIL – Return to Development**

**Ghi chú của Human**: Đã xác nhận `PASS – Ready for QA` cho Batch 2 (`T02 + T03 + T04 + T06`) ngày 2026-12-03 sau khi xác minh `npm test` đạt 96/96 pass trên PostgreSQL 16 (commit `aef64ee`) và `eslint .` sạch.
