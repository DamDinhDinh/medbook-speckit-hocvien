# Code Review Report — Batch 2: T02 + T03 + T04 + T06

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Phạm vi**: Config/TZ (`T02`), Notifications (`T03`), Waiting List CRUD & phân quyền (`T04`), Offer Engine (`T06`), và bộ Unit Test / Integration Test liên quan (`US-01`, `US-03`, `US-04`, `US-05`, `US-07`).

---

## 1. Các issue quan trọng được phát hiện

| ID | Mức độ | Vị trí | Vấn đề | Tác động |
| --- | --- | --- | --- | --- |
| **CR-01** | **Major** | `medbook/src/services/offerEngine.js`, `medbook/src/repositories/waitingListRepository.js` | `onSlotBecameAvailable` gọi `findBestCandidateForSlot` (chỉ đọc, không khóa dòng) 1 lần rồi gọi `updateStatusConditional`. Nếu 2 slot cùng chuyên khoa mở đồng thời và chọn cùng 1 ứng viên, transaction thứ hai thoát với `candidate_unavailable` thay vì chọn ứng viên kế tiếp. | Slot trống thứ hai bị bỏ qua không phát hành offer dù danh sách chờ vẫn còn bệnh nhân phù hợp (`WL-BR-04`, `AC-03.1`). |
| **CR-02** | **Major** | `medbook/src/services/waitingListService.js` (`cancelEntry`) | `cancelEntry` khóa `waiting_list_entries` trước (`findByIdForUpdate`) rồi mới cập nhật `appointment_offers` (`revokePendingByWaitingEntryId`), ngược thứ tự khóa với luồng `acceptOffer`/`declineOffer` (T09: khóa `appointment_offers` trước rồi mới cập nhật `waiting_list_entries`). | Nguy cơ deadlock (`40P01`) trong PostgreSQL khi hủy entry đang `offered` đồng thời với thao tác phản hồi offer. |
| **CR-03** | **Major** | `medbook/tests/waitlist.test.js` (`IT-20`..`IT-22`), `medbook/tests/api.test.js` | 36 test tích hợp HTTP + PostgreSQL chưa chạy được trong môi trường hiện tại (`ECONNREFUSED 127.0.0.1:55432`); `IT-20`/`IT-21` còn thiếu assertion cho `GET /api/my-waiting-list`, `GET /api/waiting-list` (filter) và thông báo `offer_revoked` trong DB. | SQL thực trong các repository mới, HTTP routes mới và 14/14 test hồi quy cũ (`WL-BR-14`) chưa được kiểm chứng trên PostgreSQL thật. |
| **CR-04** | **Minor** | `medbook/src/utils/validate.js`, `waitingListService.js`, `notificationService.js`, `offerEngine.js` | `toInt` dùng `Number.parseInt` nên chuỗi rác như `"1abc"` vẫn pass; `createEntry` chưa guard `user.patientId == null` khi `role === "patient"`. | Chấp nhận ID sai định dạng một cách âm thầm; có thể phát sinh `500` nếu bản ghi user patient thiếu `patientId`. |
| **CR-05** | **Minor** | `medbook/tests/notificationService.unit.test.js`, `waitingListService.unit.test.js`, `offerEngine.unit.test.js` | Chưa khôi phục `require.cache` trong `test.after()`; thiếu một số nhánh biên (như `preferredType` sai, `staff` gửi `priority` sai, `staffIds = []`, `23505` từ constraint khác). | Rủi ro rò rỉ mock nếu chạy chung process; độ phủ nhánh biên chưa tối đa. |
| **CR-06** | **Minor** | `medbook/src/services/notificationService.js`, `waitingListService.js`, `offerEngine.js` | Logic ánh xạ `patientId -> userId` và lấy `staffIds` để ghi thông báo lặp lại giữa các service do tuân thủ Constitution III (service không gọi service khác). | Thay đổi định dạng/luồng gửi thông báo sau này cần cập nhật ở nhiều nơi. |

---

## 2. Human Decision

- **Quyết định**: **Chỉ sửa các issue mức `Major` (`CR-01`, `CR-02`, `CR-03`)**; giữ nguyên các issue mức `Minor` (`CR-04`, `CR-05`, `CR-06`) để không mở rộng phạm vi thay đổi ngoài mức cần thiết cho lượt hiện tại.

---

## 3. Các issue đã xử lý

1. **`CR-01` — Retry chọn ứng viên trong `offerEngine.onSlotBecameAvailable`**
   - Cập nhật [offerEngine.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerEngine.js): bổ sung vòng lặp tối đa `MAX_CANDIDATE_ATTEMPTS = 5` khi `updateStatusConditional` trả `null` để chọn ứng viên phù hợp kế tiếp trong giao dịch `READ COMMITTED`, hoặc chuyển sang nhánh `no_candidate` nếu hết ứng viên.
   - Cập nhật [offerEngine.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/offerEngine.unit.test.js): cập nhật `UT-O7` (xác nhận đủ 5 lần retry trước khi rollback `candidate_unavailable`) và thêm `UT-O7b` (ứng viên đầu vừa mất trạng thái `waiting` -> tự động chọn ứng viên thứ 2 thành công).

2. **`CR-02` — Đồng bộ thứ tự khóa trong `waitingListService.cancelEntry`**
   - Bổ sung `findPendingByWaitingEntryIdForUpdate(client, waitingEntryId)` trong [offerRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/offerRepository.js).
   - Cập nhật `cancelEntry` trong [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js): khóa dòng `appointment_offers` (`status = 'pending'`, `FOR UPDATE`) **trước** khi khóa `waiting_list_entries` (`findByIdForUpdate`), thống nhất thứ tự khóa với luồng `acceptOffer`/`declineOffer` (T09).
   - Cập nhật [waitingListService.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitingListService.unit.test.js): stub `findPendingByWaitingEntryIdForUpdate` và kiểm tra thứ tự gọi khóa `offer_for_update:7` -> `entry_for_update` trong `UT-W9`.

3. **`CR-03` (phần bổ sung test tích hợp)**
   - Cập nhật [waitlist.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js): bổ sung kiểm tra `GET /api/my-waiting-list` (`IT-20`), `GET /api/waiting-list?specializationId=1&priority=urgent&status=waiting` (`IT-21`), và assertion bản ghi thông báo `offer_revoked` trong bảng `notifications` (`IT-21`).

---

## 4. Các issue chưa xử lý

- **`CR-04` (Minor)**: Parse ID lỏng qua `toInt` và thiếu guard `user.patientId` khi `role === "patient"`.
- **`CR-05` (Minor)**: Khôi phục `require.cache` trong `test.after()` và bổ sung các case unit test nhánh biên còn thiếu.
- **`CR-06` (Minor)**: Lặp logic ánh xạ `patientId -> userId` và lấy `staffIds` giữa các service.
- **Phần chạy thực thi của `CR-03`**: Chưa chạy được bộ test tích hợp `npm test` (PostgreSQL 16) trên máy hiện tại do thiếu dịch vụ PostgreSQL trên cổng `55432`.

---

## 5. Kết quả chạy lại Unit Tests & Lint (sau khi sửa)

- `cd medbook && node --test tests/*.unit.test.js`: **60/60 pass** (`0 fail`, `0 skipped`), gồm 32 unit test của Batch 2 và 28 unit test của T01/T05.
- `cd medbook && npm run lint` (`eslint .`): **Pass** (0 lỗi, 0 cảnh báo).
- `cd medbook && npm test` (bao gồm `tests/api.test.js` và `tests/waitlist.test.js`): **Chưa chạy lại được trên PostgreSQL thật** trong môi trường này vì không có PostgreSQL chạy tại `127.0.0.1:55432`.

---

## 6. Rủi ro còn lại

1. **Chưa xác minh trên PostgreSQL 16 & HTTP thật**: Các câu lệnh SQL mới trong `notificationRepository.js`, `offerRepository.js`, `waitingListRepository.js`, hai router mới (`waitingList.routes.js`, `notifications.routes.js`), và 14/14 test hồi quy cũ (`tests/api.test.js`) cần được chạy `npm test` trên môi trường có PostgreSQL 16 trước khi bàn giao sang QA.
2. **Các issue Minor giữ lại (`CR-04`, `CR-05`, `CR-06`)**: Chấp nhận rủi ro thấp trong phạm vi demo hiện tại; có thể xử lý bổ sung nếu mở rộng hệ thống ở các lượt sau.
