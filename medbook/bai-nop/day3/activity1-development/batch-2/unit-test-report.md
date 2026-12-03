# Unit Test Report — Batch 2: T02 + T03 + T04 + T06 (Nền nghiệp vụ & Phát hành Offer)

**Feature**: `001-waiting-list` | **Ngày**: 2026-12-03  
**Nguồn**: [development-context.md](./development-context.md), [coding-log.md](./coding-log.md), [02-task-breakdown.md](../../02-task-breakdown.md)

## 1. Source test

| File | Đối tượng | Số test |
| --- | --- | --- |
| [envConfig.unit.test.js](../../../tests/envConfig.unit.test.js) | T02 `src/config/env.js` (`loadConfig`, `DEFAULTS`) | 5 (`UT-E1`…`UT-E5`) |
| [notificationService.unit.test.js](../../../tests/notificationService.unit.test.js) | T03 `src/services/notificationService.js` | 7 (`UT-N1`…`UT-N7`) |
| [waitingListService.unit.test.js](../../../tests/waitingListService.unit.test.js) | T04 `src/services/waitingListService.js` | 9 (`UT-W1`…`UT-W9`) |
| [offerEngine.unit.test.js](../../../tests/offerEngine.unit.test.js) | T06 `src/services/offerEngine.js` (`onSlotBecameAvailable`) | 11 (`UT-O1`…`UT-O10`, `UT-O7b`) |

Chạy: `cd medbook && node --test tests/*.unit.test.js && npm run lint` → **60/60 pass** (32 test mới của Batch 2 + 28 test unit cũ của T01/T05); chạy trọn `npm test` trên PostgreSQL 16 (`medbook-db-1`, cổng `55432`) → **96/96 pass** (`0 fail`, `0 skipped`), `eslint .` sạch (0 lỗi, 0 cảnh báo). Unit test không cần PostgreSQL; các file chạy trong process riêng và stub module qua `require.cache`.

## 2. Scenarios đã kiểm thử

### T02 — `src/config/env.js`

| ID | Scenario | Rule / AC | Expected | Mock |
| --- | --- | --- | --- | --- |
| UT-E1 | Không truyền biến môi trường | WL-BR-03, WL-BR-05 | Trả `DEFAULTS` (`15`, `30`, `15000`, `Asia/Ho_Chi_Minh`) | Không (truyền `{}` vào `loadConfig`) |
| UT-E2 | Truyền giá trị có khoảng trắng, `OFFER_MIN_LEAD_MINUTES=0`, `APP_TIMEZONE=" UTC "` | T02 | Trim và parse đúng số nguyên, chấp nhận `0` | Không |
| UT-E3 | Truyền giá trị không phải số nguyên (`"15.5"`, `"abc"`, `""`) | T02 | Ném `Error` chứa tên biến môi trường | Không |
| UT-E4 | Truyền giá trị dưới ngưỡng `min` (`TTL=0`, `SWEEP=0`, `LEAD=-1`) | T02 | Ném `Error` chứa tên biến môi trường | Không |
| UT-E5 | Truyền `APP_TIMEZONE` rỗng hoặc không thuộc IANA (`"Mars/Olympus"`) | T02, §10b | Ném `Error` chứa `APP_TIMEZONE` | Không |

### T03 — `src/services/notificationService.js`

| ID | Scenario | Rule / AC | Expected | Mock |
| --- | --- | --- | --- | --- |
| UT-N1 | `notifyUser(client, payload)` có và không có `client` | WL-BR-13, T03 | Truyền `client` hoặc `null` xuống `notificationRepository.create` | `notificationRepository` |
| UT-N2 | `notifyStaff(client, payload)` | WL-BR-09, T03 | Gọi `listStaffIds(client)` rồi `createManyForUsers(client, staffIds, payload)` | `notificationRepository`, `userRepository` |
| UT-N3 | `listMyNotifications(userId, { unreadOnly })` với `true`, `"true"`, `"false"`, `undefined` | WL-BR-13 | Chuẩn hóa `unreadOnly` thành boolean (`true`/`false`) | `notificationRepository` |
| UT-N4 | `markAsRead` với `notificationId` không hợp lệ (`"abc"`, `0`) | T03 | Ném `httpError` `statusCode = 400` | `notificationRepository` |
| UT-N5 | `markAsRead` khi không tìm thấy thông báo | T03 | Ném `httpError` `statusCode = 404` | `notificationRepository` |
| UT-N6 | `markAsRead` thông báo của user khác (`notification.userId !== userId`) | WL-BR-12 | Ném `httpError` `statusCode = 403`, không gọi `markAsRead` | `notificationRepository` |
| UT-N7 | `markAsRead` đúng chủ sở hữu (`"5"`) | WL-BR-13 | Gọi `notificationRepository.markAsRead(5)` và trả bản ghi đã đọc | `notificationRepository` |

### T04 — `src/services/waitingListService.js`

| ID | Scenario | Rule / AC | Expected | Mock |
| --- | --- | --- | --- | --- |
| UT-W1 | `patient` tạo entry tối thiểu (`specializationId`) | WL-BR-01, AC-01.1 | Lấy `patientId` từ `user`, mặc định `in_person`, `normal`, ngày `null` | `waitingListRepository`, `doctorRepository`, `userRepository` |
| UT-W2 | `patient` gửi `priority` khác `"normal"` (`"urgent"`) | WL-BR-02, AC-01.3 | Ném `403`, không gọi `create` | Repositories |
| UT-W3 | `staff` tạo hộ bệnh nhân + gán `urgent` + reason; thiếu `patientId` hoặc bệnh nhân không tồn tại | WL-BR-01, WL-BR-02 | Gán `priorityUpdatedBy = user.id`; thiếu `patientId` → `400`; `patientExists=false` → `404` | Repositories |
| UT-W4 | Validate ngày không có thật (`2026-02-30`), `from > to`, bác sĩ khác chuyên khoa, không tìm thấy bác sĩ/chuyên khoa | WL-BR-01 | Trả lần lượt `400` / `404` tương ứng | `doctorRepository` |
| UT-W5 | DB trả mã lỗi `23505` khi tạo entry trùng mục tiêu | AC-01.1 | Dịch sang `httpError(409, ...)` | `waitingListRepository` |
| UT-W6 | `listEntriesForStaff` với `priority`/`status` sai và đúng | WL-BR-04 | Sai → `400`; đúng → truyền filter chuẩn hóa xuống `listForStaff` | `waitingListRepository` |
| UT-W7 | `updatePriority` khi không thấy (`404`), đã `fulfilled` (`409`), và hợp lệ | WL-BR-02 | Từ chối `404`/`409`; hợp lệ → cập nhật kèm `updatedBy` | `waitingListRepository` |
| UT-W8 | `cancelEntry` với `patient` hủy của người khác (`403`), đã `cancelled` (`409`), và hủy `waiting` | AC-01.4, WL-BR-12 | Rollback khi lỗi; hủy `waiting` commit bình thường, không thu hồi offer | `db/pool`, Repositories |
| UT-W9 | `cancelEntry` với entry đang `offered` | AC-01.4, §10b | Thu hồi offer qua `revokePendingByWaitingEntryId`, tạo thông báo `offer_revoked` cùng transaction và `commit` | `db/pool`, `offerRepository`, `notificationRepository`, `userRepository` |

### T06 — `src/services/offerEngine.js` (`onSlotBecameAvailable`)

| ID | Scenario | Rule / AC | Expected | Mock |
| --- | --- | --- | --- | --- |
| UT-O1 | `slotId` không hợp lệ (`"abc"`) | T06 | Trả `{ status: "skipped", reason: "invalid_slot_id" }`, không gọi `getClient` | `db/pool` |
| UT-O2 | Slot không tồn tại hoặc `status !== "available"` | T06 | `rollback`, `release`, trả `slot_not_found` / `slot_not_available` | `db/pool`, `slotRepository` |
| UT-O3 | Slot đã có offer `pending` | WL-BR-11 | `rollback`, không gọi `findBestCandidateForSlot`, trả `pending_offer_exists` | `offerRepository`, `waitingListRepository` |
| UT-O4 | Slot sát giờ (`hasEnoughLeadTime = false`) | WL-BR-03, AC-03.4 | `rollback`, không tìm ứng viên, không gửi `waitlist_empty`, trả `insufficient_lead_time` | `offerRepository`, `waitingListRepository`, `notificationRepository` |
| UT-O5 | Không có ứng viên và `hasTried = false` | WL-BR-09, AC-03.3 | Gửi `waitlist_empty` cho toàn bộ `staffIds`, `commit`, trả `no_candidate` | `waitingListRepository`, `offerRepository`, `userRepository`, `notificationRepository` |
| UT-O6 | Không có ứng viên và `hasTried = true` | WL-BR-09, §10b | Gửi `waitlist_no_candidate` cho `staffIds`, `commit` | Như trên |
| UT-O7 | `updateStatusConditional` trả `null` liên tiếp | T06 | Retry tối đa 5 lần rồi `rollback`, trả `candidate_unavailable` | `waitingListRepository`, `offerRepository` |
| UT-O7b | Ứng viên đầu mất trạng thái `waiting`, ứng viên thứ 2 hợp lệ | T06, CR-01 | Tự động chọn ứng viên thứ 2 và phát hành offer thành công | `waitingListRepository`, `offerRepository` |
| UT-O8 | Phát hành offer thành công | WL-BR-05, AC-03.1, AC-03.5 | Tạo offer `ttlMinutes=15`, gửi `offer_created` có giờ `09:15` (Asia/Ho_Chi_Minh), `commit`, `release` | Toàn bộ repo + `env` |
| UT-O9 | DB ném `23505` (`one_pending_offer_per_slot`) khi tạo offer | WL-BR-11 | `rollback`, `release`, trả `{ status: "skipped", reason: "concurrent_pending_offer" }` | `offerRepository` |
| UT-O10 | DB ném lỗi bất ngờ | T06 | `rollback`, `release`, ném lại lỗi cho caller | `offerRepository` |

## 3. Business Rules và Acceptance Criteria đã bao phủ

- **Business Rules**: `WL-BR-01`, `WL-BR-02`, `WL-BR-03`, `WL-BR-04` (phần query filter/validate), `WL-BR-05`, `WL-BR-09`, `WL-BR-11` (phần engine check & xử lý `23505`), `WL-BR-12`, `WL-BR-13`.
- **Acceptance Criteria**: `AC-01.1`, `AC-01.3`, `AC-01.4`, `AC-03.1`, `AC-03.3`, `AC-03.4`, `AC-03.5`.

## 4. Các dependency được mock

| Dependency | Cách mock | Lý do |
| --- | --- | --- |
| `src/db/pool` (`getClient`) | Ghi đè `require.cache` với client giả ghi nhận `begin`/`commit`/`rollback`/`release` | Kiểm soát transaction boundary và giải phóng kết nối không cần PostgreSQL |
| `src/config/env` | Ghi đè `require.cache` trong `offerEngine.unit.test.js` | Cố định `OFFER_TTL_MINUTES=15`, `OFFER_MIN_LEAD_MINUTES=30`, `APP_TIMEZONE="Asia/Ho_Chi_Minh"` |
| `waitingListRepository`, `offerRepository`, `notificationRepository`, `slotRepository`, `doctorRepository`, `userRepository` | Ghi đè `require.cache` bằng stub có kiểm soát trạng thái trả về | Cô lập logic service/engine khỏi SQL và DB thật |

## 5. Những trường hợp chưa được kiểm thử / khó kiểm thử

1. **Tầng HTTP routes & middleware** (`waitingList.routes.js`, `notifications.routes.js`, `demoAuth`, `requireRole`) và **SQL thực trong repositories mới** (`notificationRepository.js`, `offerRepository.js`, các hàm CRUD mới của `waitingListRepository.js`): không nằm trong phạm vi unit test (đã được kiểm chứng qua `npm test` trên PostgreSQL 16 với `IT-20`..`IT-22` trong `tests/waitlist.test.js` và `14/14` test hồi quy trong `tests/api.test.js`, tổng **96/96 pass**).
2. **Khóa đồng thời `FOR UPDATE` và ràng buộc unique thật trong PostgreSQL** (`one_pending_offer_per_slot`, `one_active_waiting_entry_per_patient_target`): unit test chỉ mô phỏng mã lỗi `23505` trả về từ mock.
3. **Tính toán thời gian thực trong PostgreSQL** (`now() + ttl * interval '1 minute'`, `hasEnoughLeadTime` theo `APP_TIMEZONE`): unit test giả lập giá trị boolean/timestamp do repository trả về.
4. **Ngoài phạm vi Batch 2**: các task Lượt 2 (`T07`–`T12`) và Lượt 3 (`T13`–`T15`) chưa được hiện thực nên không nằm trong phạm vi unit test này.

## 6. Các giả định hoặc hạn chế

- Mock theo interface export hiện tại của các repository; nếu đổi chữ ký hàm repository thì stub trong `require.cache` phải cập nhật tương ứng.
- Unit test không thay thế cho chạy `npm test` (tích hợp với PostgreSQL 16) trên môi trường có DB.
