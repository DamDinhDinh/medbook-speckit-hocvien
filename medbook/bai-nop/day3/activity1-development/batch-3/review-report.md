# Review Report — Lượt 2 (`T07`–`T12`): Khóa Slot, Phản hồi Offer & Sweeper

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Nguồn ngữ cảnh**: [development-context.md](./development-context.md), [coding-log.md](./coding-log.md), [unit-test-report.md](./unit-test-report.md)

---

## 1. Các issue quan trọng được phát hiện

| ID | Mức độ | Vị trí | Mô tả vấn đề & Tác động |
| --- | --- | --- | --- |
| **Issue 1** | **Major** | [offerEngine.js](../../../src/services/offerEngine.js#L92-L106) (`onSlotBecameAvailable`) | Ngược thứ tự khóa `FOR UPDATE` (`slots` → `appointment_offers`) so với `acceptOffer` và `onSlotBlocked` (`appointment_offers` → `slots`). Khi chạy đồng thời trên cùng `slotId` đang có offer `pending`, dễ phát sinh deadlock (`40P01`) và làm rớt lượt điều phối. |
| **Issue 2** | **Major** | [offerService.js](../../../src/services/offerService.js#L126-L142), [offerEngine.js](../../../src/services/offerEngine.js#L224-L229), [offerEngine.js](../../../src/services/offerEngine.js#L276-L281) | Không kiểm tra `entry.status === "offered"` trước khi tạo appointment trong `acceptOffer`, và bỏ qua giá trị trả về của `markAccepted` / `updateStatusConditional`. Nếu có lệch trạng thái, transaction vẫn `commit` với dữ liệu không nhất quán. |
| **Issue 3** | **Minor** | [offerRepository.js](../../../src/repositories/offerRepository.js#L248-L265) | Hàm `findExpiredPendingForUpdateSkipLocked` là dead code (không được gọi ở service hay test; `sweepExpiredOffers` dùng `listExpiredPendingIds` + `findExpiredPendingByIdForUpdateSkipLocked`). |
| **Issue 4** | **Minor** | [offerService.js](../../../src/services/offerService.js#L121-L123), [offers.routes.js](../../../src/routes/offers.routes.js#L41-L47), [server.js](../../../server.js#L65-L70) | Coupling ngầm qua thuộc tính `error.dispatchSlotId` khi xung đột lịch; `shutdown()` trong `server.js` chưa đợi tick `sweepExpiredOffers()` đang chạy dở hoàn tất trước `process.exit(0)`. |
| **Issue 5** | **Minor** | [offerSweeper.unit.test.js](../../../tests/offerSweeper.unit.test.js), [offerRoutesHooks.unit.test.js](../../../tests/offerRoutesHooks.unit.test.js), [offerService.unit.test.js](../../../tests/offerService.unit.test.js), [slotHoldAndUpdate.unit.test.js](../../../tests/slotHoldAndUpdate.unit.test.js) | Thiếu kiểm thử tick `setInterval` & guard `isSweeping` (`UT-SW5`), nhánh `409` không có `dispatchSlotId` (`UT-RH2`), `listOffersForStaff({})` / `slotId` âm (`UT-OF2`), `preferredType: "in_person"` & rollback khi entry sai trạng thái (`UT-OF7`), và assert `markRevoked` (`UT-OB4`). |

---

## 2. Human Decision

- **Chấp nhận xử lý**: **Issue 1, Issue 2, Issue 3, Issue 5**.
- **Không xử lý (giữ nguyên thiết kế hiện tại)**: **Issue 4** (giữ nguyên cơ chế `error.dispatchSlotId` và `shutdown()` hiện tại để tránh thay đổi cấu trúc ngoài phạm vi cần thiết).

---

## 3. Các issue đã xử lý

1. **Issue 1 — Đồng bộ thứ tự khóa `appointment_offers` → `slots` trong `offerEngine.onSlotBecameAvailable`**:
   - Chuyển `offerRepository.findPendingBySlotForUpdate` lên trước `slotRepository.findForUpdate` trong [offerEngine.js](../../../src/services/offerEngine.js#L92-L106).
   - Bổ sung stub `findPendingBySlotForUpdate: async () => null` trong [offerSweeper.unit.test.js](../../../tests/offerSweeper.unit.test.js#L87-L90).
2. **Issue 2 — Kiểm tra chặt chuyển đổi trạng thái trong transaction**:
   - Trong [offerService.js](../../../src/services/offerService.js#L126-L152) (`acceptOffer`) và `declineOffer`: kiểm tra `entry && entry.status === "offered"`, kiểm tra kết quả `markAccepted` và `updateStatusConditional` (ném `409` để rollback nếu trả `null`).
   - Trong [offerEngine.js](../../../src/services/offerEngine.js#L224-L233) (`onSlotBlocked`) và [offerEngine.js](../../../src/services/offerEngine.js#L280-L289) (`expireSingleOffer`): kiểm tra kết quả `updateStatusConditional(..., "offered", "waiting")`, nếu `null` thì `rollback` và bỏ qua.
3. **Issue 3 — Xóa dead code**:
   - Xóa hàm và export `findExpiredPendingForUpdateSkipLocked` khỏi [offerRepository.js](../../../src/repositories/offerRepository.js).
4. **Issue 5 — Bổ sung Unit Tests & assertions**:
   - [offerSweeper.unit.test.js](../../../tests/offerSweeper.unit.test.js): `UT-SW5` kiểm tra thực thi callback `setInterval` và re-entrancy guard `isSweeping`.
   - [offerRoutesHooks.unit.test.js](../../../tests/offerRoutesHooks.unit.test.js): `UT-RH2` kiểm tra lỗi `409` thường (không có `dispatchSlotId`) không gọi `onSlotBecameAvailable`.
   - [offerService.unit.test.js](../../../tests/offerService.unit.test.js): `UT-OF2` kiểm tra gọi `listOffersForStaff({})` và từ chối `slotId: "-1"`; `UT-OF7` kiểm tra `preferredType: "in_person"` và rollback `409` khi entry không ở trạng thái `offered`.
   - [slotHoldAndUpdate.unit.test.js](../../../tests/slotHoldAndUpdate.unit.test.js): `UT-OB4` assert `markRevoked` được gọi với `[77]`.

---

## 4. Các issue chưa xử lý

- **Issue 4** (Coupling qua `error.dispatchSlotId` và graceful shutdown đợi sweep in-flight): giữ nguyên theo quyết định của Human.

---

## 5. Kết quả chạy lại kiểm thử sau khi sửa

- **Unit Tests (`cd medbook && node --test tests/*.unit.test.js`)**: **94/94 pass**, 0 fail, 0 skipped.
- **Lint (`cd medbook && npm run lint`)**: **0 errors, 0 warnings** (`eslint .`).
- **Full Suite với PostgreSQL (`cd medbook && npm test`)**: **129/130 pass** (`14/14` test hồi quy `tests/api.test.js` pass, `94/94` unit test pass; `1` fail tại `IT-12` ở [waitlist.test.js](../../../tests/waitlist.test.js#L189-L195) thuộc Lượt 1 `findBestCandidateForSlot`, không thuộc phạm vi sửa đổi của Lượt 2).
- **Integration Tests Lượt 2 bổ sung (`cd medbook && node --test --test-concurrency=1 tests/waitlist.test.js`, theo báo cáo mới nhất)**: **28/29 pass** — toàn bộ 7 integration test mới cho Lượt 2 (`IT-23`–`IT-29` cho `T07`–`T12` trên PostgreSQL 16) đều **pass** (`1` fail có sẵn tại `IT-12` thuộc Lượt 1, ngoài phạm vi Lượt 2).

---

## 6. Rủi ro còn lại

1. **Lỗi có sẵn tại `IT-12` (Lượt 1)**: Test `IT-12` (`findBestCandidateForSlot` với tham số `timezone`) trong [waitlist.test.js](../../../tests/waitlist.test.js#L189-L195) đang fail từ trước; không thuộc phạm vi Lượt 2 nhưng nên kiểm tra lại trước khi phát hành toàn bộ feature.
2. **Graceful shutdown với sweeper (Issue 4)**: Nếu server nhận `SIGINT`/`SIGTERM` đúng lúc `sweepExpiredOffers()` đang chạy, tiến trình có thể thoát trước khi lượt sweep hoàn tất.
