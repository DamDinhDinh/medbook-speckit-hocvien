# Development Handoff — Batch 2: T02 + T03 + T04 + T06

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Vai trò đánh giá**: Technical Lead  
**Phạm vi**: Lượt 1 (`T02 + T03 + T04 + T06`) — Nền nghiệp vụ & Phát hành Offer  
**Tài liệu tham chiếu**:
- Task Plan: [02-task-breakdown.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/02-task-breakdown.md), [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/03-next-batches-plan.md)
- Development Context: [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/development-context.md)
- Coding Log: [coding-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/coding-log.md)
- Unit Test Report: [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/unit-test-report.md)
- Code Review Report: [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/review-report.md)

---

## 1. Đánh giá mức độ sẵn sàng trước khi bàn giao QA

| # | Tiêu chí | Đánh giá | Bằng chứng |
| --- | --- | --- | --- |
| 1 | Coding task được thực hiện đúng phạm vi | **Đạt** | Triển khai đúng 4 task của Lượt 1 (`T02`, `T03`, `T04`, `T06`) và 8 quyết định Phương án A tại §10b của [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/development-context.md). Không sửa 16 endpoint cũ, 6 bảng cũ, `slotRepository.js`, `appointmentService.js`, `slotService.js`, `public/`, `package.json`. |
| 2 | Business Rules và Acceptance Criteria liên quan đã được hiện thực | **Đạt** *(ở tầng code)* | Đã hiện thực trong mã nguồn: `US-01` (`AC-01.1` → `AC-01.4`), `US-03` (`AC-03.1` → `AC-03.5` phần T03/T04/T06), `US-04`, `US-05`, `US-07` và các rule `WL-BR-01`, `WL-BR-02`, `WL-BR-03`, `WL-BR-04`, `WL-BR-05`, `WL-BR-09`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`. *(Lưu ý: chưa xác minh thực thi trên HTTP + PostgreSQL 16 thật)*. |
| 3 | Unit Tests đã được thực thi và đạt yêu cầu | **Đạt** *(Unit Test & Lint)* / **Chưa đạt** *(Integration Test)* | `node --test tests/*.unit.test.js` đạt **60/60 pass** (`0 fail`, `0 skipped`; gồm 32 unit test của Batch 2 và 28 unit test của T01/T05); `npm run lint` (`eslint .`) **pass** (0 lỗi, 0 cảnh báo). Tuy nhiên `npm test` (chạy cả `tests/api.test.js` và `tests/waitlist.test.js`) fail **36/96** (`hookFailed`: `connect ECONNREFUSED 127.0.0.1:55432`) do môi trường thiếu PostgreSQL 16. |
| 4 | Code Review đã hoàn thành | **Đạt** | [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/review-report.md) đã review đầy đủ `T02 + T03 + T04 + T06`, phân loại 6 issue (`CR-01`..`CR-03` Major, `CR-04`..`CR-06` Minor) và ghi nhận quyết định Human chỉ sửa `Major`. |
| 5 | Không còn Critical Issue chưa được xử lý | **Đạt** *(với lưu ý `CR-03`)* | Không có issue mức `Critical`. Hai issue `Major` về logic code (`CR-01` retry ứng viên trong `offerEngine.js`, `CR-02` đồng bộ thứ tự khóa trong `waitingListService.cancelEntry`) đã được sửa ở commit `ea3a900`. Riêng phần chạy thực thi của `CR-03` (`npm test` trên PostgreSQL 16) chưa hoàn thành do thiếu DB. |
| 6 | Các hạn chế, giả định và rủi ro còn lại đã được ghi nhận | **Đạt** | Đã ghi nhận rõ trong `coding-log-batch-2.md`, `unit-test-report-batch-2.md` (§4–§6) và `review-report-batch-2.md` (§4, §6): thiếu DB PostgreSQL 16 để chạy integration test, unit test stub `require.cache`, 3 Minor issues (`CR-04`..`CR-06`) giữ lại có chủ đích, và chưa có các task Lượt 2 (`T07`–`T12`). |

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

Xác minh trực tiếp tại thư mục `medbook/` sau commit `ea3a900`:
- **`node --test tests/*.unit.test.js`**: **60/60 pass** (`0 fail`, `0 skipped`), gồm:
  - `envConfig.unit.test.js`: 5/5 pass (`UT-E1`..`UT-E5`)
  - `notificationService.unit.test.js`: 7/7 pass (`UT-N1`..`UT-N7`)
  - `waitingListService.unit.test.js`: 9/9 pass (`UT-W1`..`UT-W9`)
  - `offerEngine.unit.test.js`: 11/11 pass (`UT-O1`..`UT-O10`, `UT-O7b`)
  - Unit test nền T01/T05 (`waitlistMigration.unit.test.js`, `waitingListRepository.unit.test.js`): 28/28 pass
- **`npm run lint` (`eslint .`)**: **Pass** (0 lỗi, 0 cảnh báo).
- **`npm test` (`node --test --test-concurrency=1 tests/*.test.js`)**: **60 pass / 36 fail** — toàn bộ 36 integration test (`tests/api.test.js` và `tests/waitlist.test.js`) fail ở `before` hook với lỗi `connect ECONNREFUSED 127.0.0.1:55432` do môi trường hiện tại không có PostgreSQL 16 chạy trên cổng `55432`.

---

## 6. Kết quả Code Review

Theo [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-2/review-report.md):
- **Đã xử lý (Major)**:
  - `CR-01`: Bổ sung retry tối đa 5 lần trong `offerEngine.onSlotBecameAvailable` khi ứng viên bị tranh chấp trạng thái `waiting`.
  - `CR-02`: Đồng bộ thứ tự khóa trong `waitingListService.cancelEntry` (`appointment_offers` `FOR UPDATE` trước `waiting_list_entries` `FOR UPDATE`).
  - `CR-03` *(phần code test)*: Bổ sung assertion cho `GET /api/my-waiting-list`, `GET /api/waiting-list` (filter) và thông báo `offer_revoked` trong `IT-20`/`IT-21`.
- **Chưa xử lý**:
  - `CR-03` *(phần thực thi)*: Chưa chạy được `npm test` trên PostgreSQL 16 thật.
  - `CR-04`, `CR-05`, `CR-06` *(Minor)*: Parse ID lỏng qua `toInt` và thiếu guard `user.patientId`, chưa khôi phục `require.cache` trong `test.after()`, lặp logic tra cứu user/staff giữa các service — được Human giữ lại theo phạm vi.

---

## 7. Known Issues và rủi ro còn lại

1. **Rủi ro cao — Chưa kiểm chứng SQL, HTTP routes và hồi quy trên PostgreSQL 16 thật**: Toàn bộ SQL mới (`notificationRepository.js`, `offerRepository.js`, hàm CRUD mới của `waitingListRepository.js`), middleware/routes mới và **14/14 test hồi quy cũ (`tests/api.test.js`, `WL-BR-14`)** chưa được chạy xác minh trên DB thật.
2. **Phạm vi Lượt 1 chưa khép kín luồng nghiệp vụ cho QA**: Các task Lượt 2 (`T07` tạm giữ slot, `T08` hook sau commit, `T09`/`T10` accept/decline offer, `T11` sweeper, `T12` API xem offer) chưa triển khai, nên chưa thể chạy E2E luồng đặt/nhận/hết hạn offer.
3. **Các issue Minor giữ lại (`CR-04`, `CR-05`, `CR-06`)**: Rủi ro thấp trong phạm vi hiện tại, cần lưu ý nếu mở rộng sau này.

---

## 8. Kết luận của AI

- **Đề xuất**: **FAIL – Not Ready for QA**
- **Lý do**:
  1. Integration test & regression suite (`npm test`: 36 test trong `tests/api.test.js` và `tests/waitlist.test.js`) **chưa chạy được trên PostgreSQL 16 thật** (`ECONNREFUSED 127.0.0.1:55432`), nên chưa có bằng chứng kiểm chứng SQL thực, HTTP routes mới và 14/14 test cũ (`WL-BR-14`).
  2. Đây mới là Lượt 1 (`T02 + T03 + T04 + T06`); các luồng khóa slot, hook kích hoạt và phản hồi offer (`T07`–`T12`) chưa được xây dựng.
- **Công việc cần hoàn thành trước khi bàn giao QA**:
  1. Khởi động PostgreSQL 16 (cổng `55432` hoặc qua Docker) và chạy `cd medbook && npm test` đạt **96/96 pass** (bao gồm 14/14 test cũ `tests/api.test.js` và `IT-01`..`IT-22` trong `tests/waitlist.test.js`).
  2. Hoàn thành Lượt 2 (`T07`–`T12`) nếu bàn giao QA theo mốc hoàn chỉnh Backend API.

---

## 9. Quyết định cuối cùng của Human

- [ ] **PASS – Ready for QA**
- [x] **FAIL – Return to Development**

**Ghi chú của Human**: Đã xác nhận `FAIL – Return to Development` (2026-12-03). Cần chạy pass `npm test` trên PostgreSQL 16 thật (96/96 test, gồm 14/14 test hồi quy cũ) và/hoặc hoàn thiện Lượt 2 trước khi bàn giao lại.
