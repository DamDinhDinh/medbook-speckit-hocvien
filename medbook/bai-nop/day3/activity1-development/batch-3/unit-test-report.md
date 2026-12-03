# Unit Test Report — Lượt 2 (T07 + T08 + T09 + T10 + T11 + T12): Khóa Slot, Phản hồi Offer & Sweeper

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Nguồn**: [development-context.md](./development-context.md), [coding-log.md](./coding-log.md)

---

## 1. Source test

| File | Đối tượng | Số test |
| --- | --- | --- |
| [slotHoldAndUpdate.unit.test.js](../../../tests/slotHoldAndUpdate.unit.test.js) | `T07` (`slotRepository.listAvailable*`, `appointmentService.bookAppointment`), `T08` (`slotService.updateSlot*`, `offerEngine.onSlotBlocked`) | 12 (`UT-S1`, `UT-A1`…`UT-A3`, `UT-SL1`…`UT-SL3`, `UT-OB1`…`UT-OB5`) |
| [offerService.unit.test.js](../../../tests/offerService.unit.test.js) | `T09` (`acceptOffer`), `T10` (`declineOffer`), `T12` (`listMyOffers`, `listOffersForStaff`) | 10 (`UT-OF1`…`UT-OF10`) |
| [offerSweeper.unit.test.js](../../../tests/offerSweeper.unit.test.js) | `T11` (`offerEngine.sweepExpiredOffers`, `startSweeper`, `stopSweeper`) | 5 (`UT-SW1`…`UT-SW5`) |
| [offerRoutesHooks.unit.test.js](../../../tests/offerRoutesHooks.unit.test.js) | `T08`/`T09`/`T10`/`T12` routes (`offers.routes.js`, `appointments.routes.js`, `doctors.routes.js`, `waitingList.routes.js`) & `waitingListService.cancelEntryWithResult` | 7 (`UT-RH1`…`UT-RH7`) |

Kết quả chạy:
- `cd medbook && node --test tests/*.unit.test.js && npm run lint` → **94/94 pass** (`34` unit test mới của Lượt 2 + `60` unit test hiện có của Lượt 1/nền), `0 fail`, `0 skipped`, `eslint .` sạch (0 lỗi, 0 cảnh báo).
- `cd medbook && npm test` (PostgreSQL 16) → **130/130 pass** (`94` unit test + `14` test hồi quy `tests/api.test.js` + `22` integration test hiện có `tests/waitlist.test.js`), `0 fail`, `0 skipped`.
- Unit test chạy độc lập không cần PostgreSQL; các dependency được stub theo từng process thông qua `require.cache`.

---

## 2. Scenarios đã kiểm thử

### T07 — Tạm giữ slot có offer `pending` khỏi đặt công khai

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-S1` | `slotRepository.listAvailable()` và `listAvailableByDoctor(7, "2026-12-20")` | `WL-BR-06`, `AC-03.1` | SQL chứa `not exists (... appointment_offers ... status = 'pending' ... expires_at > now())` và truyền đúng tham số `[7, "2026-12-20"]` | `db/pool` (`query`) |
| `UT-A1` | `bookAppointment` khi slot `available` nhưng đang có offer `pending` | `WL-BR-06`, `AC-02.5` | `rollback`, `release`, ném `409` tiếng Việt chứa `"tạm giữ"`, không cập nhật `slots` và không tạo `appointments` | `db/pool`, `slotRepository`, `offerRepository`, `appointmentRepository` |
| `UT-A2` | `bookAppointment` khi slot `available` và không có offer `pending` | `WL-BR-14` | Cập nhật slot `booked`, tạo `appointments`, `commit`, trả chi tiết lịch hẹn | `db/pool`, `slotRepository`, `offerRepository`, `appointmentRepository` |
| `UT-A3` | `bookAppointment` khi slot không tồn tại hoặc đã `booked` | `WL-BR-14`, `AC-02.5` | Ném `404` / `409`, `rollback`, không gọi `offerRepository.hasPendingBySlot` | `db/pool`, `slotRepository`, `offerRepository` |

### T08 — Transaction `FOR UPDATE` cho `slotService.updateSlot` & `offerEngine.onSlotBlocked`

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-SL1` | `updateSlotWithTransition` mở lại `available` khi slot đang có lịch hẹn active | `WL-BR-11`, `WL-BR-14` | Mở transaction `begin`, khóa `findForUpdate`, kiểm tra `countActiveBySlot(slotId, client) > 0` → `rollback`, `release`, ném `409` | `db/pool`, `slotRepository`, `appointmentRepository` |
| `UT-SL2` | `updateSlotWithTransition` với `status` không hợp lệ hoặc slot không tồn tại | `T08` | `status` sai → `400` không mở transaction; không thấy slot → `404` + `rollback` | `db/pool`, `slotRepository` |
| `UT-SL3` | `updateSlotWithTransition` thành công và `updateSlot` giữ nguyên chữ ký cũ | `WL-BR-14`, Quyết định 9.2 | `updateSlotWithTransition` trả `{ slot, previousStatus }`; `updateSlot` trả `slot` | `db/pool`, `slotRepository`, `appointmentRepository` |
| `UT-OB1` | `onSlotBlocked` với `slotId` không hợp lệ (`"abc"`) | `T08` | Trả `{ status: "skipped", reason: "invalid_slot_id" }`, không gọi `getClient` | `db/pool` |
| `UT-OB2` | `onSlotBlocked` khi không có offer `pending` trên slot | `T08` | `rollback`, `release`, trả `{ status: "skipped", reason: "no_pending_offer" }` | `db/pool`, `offerRepository` |
| `UT-OB3` | `onSlotBlocked` khi slot vẫn ở trạng thái `available` | `T08` | `rollback`, `release`, trả `{ status: "skipped", reason: "slot_still_available" }` | `db/pool`, `offerRepository`, `slotRepository` |
| `UT-OB4` | `onSlotBlocked` thành công khi slot `booked` và có offer `pending` | `AC-03.5`, `WL-BR-07`, `WL-BR-13` | `markRevoked`, trả entry `offered → waiting`, tạo thông báo `offer_revoked` cho bệnh nhân, `commit`, trả `{ status: "revoked", offerId }` | `db/pool`, `offerRepository`, `slotRepository`, `waitingListRepository`, `userRepository`, `notificationRepository` |
| `UT-OB5` | `onSlotBlocked` gặp lỗi DB bất ngờ | `T08` | `rollback`, `release`, ném lại lỗi | `db/pool`, `offerRepository`, `slotRepository` |

### T09, T10, T12 — `offerService` (`acceptOffer`, `declineOffer`, `listMyOffers`, `listOffersForStaff`)

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-OF1` | `listMyOffers` có/không truyền `status`, truyền `status` sai | `WL-BR-12`, `US-05`, Quyết định 9.6 | Không truyền → `status: undefined`; truyền đúng → chuyển xuống `listByPatient`; sai → `400` | `offerRepository` |
| `UT-OF2` | `listOffersForStaff` với `status` & `slotId` hợp lệ và không hợp lệ | `US-05`, Quyết định 9.6 | Parse `slotId` sang số nguyên truyền `listForStaff`; `status` hoặc `slotId` sai → `400` | `offerRepository` |
| `UT-OF3` | `acceptOffer` với `offerId` sai (`400`), không tồn tại (`404`), sai chủ sở hữu (`403`) | `FR-012`, `WL-BR-12` | `400` trước transaction; `404`/`403` → `rollback`, `release` | `db/pool`, `offerRepository` |
| `UT-OF4` | `acceptOffer` khi offer không `pending` hoặc đã hết hạn (`isNotExpired = false`) | `AC-02.3`, `WL-BR-07` | `rollback`, `release`, ném `409` | `db/pool`, `offerRepository` |
| `UT-OF5` | `acceptOffer` khi slot không còn `available` | `AC-02.5`, `WL-BR-11` | `rollback`, `release`, ném `409`, không tạo `appointments` | `db/pool`, `offerRepository`, `slotRepository`, `appointmentRepository` |
| `UT-OF6` | `acceptOffer` gặp xung đột lịch cá nhân (`hasPatientScheduleConflict = true`) | `AC-02.4`, `WL-BR-10`, Quyết định 9.3 | Đóng offer `declined`, trả entry `offered → waiting`, `commit`, không tạo lịch/thông báo, ném `409` kèm `error.dispatchSlotId = offer.slotId` | `db/pool`, `offerRepository`, `slotRepository`, `waitingListRepository`, `appointmentRepository`, `notificationRepository` |
| `UT-OF7` | `acceptOffer` thành công | `AC-02.1`, `WL-BR-07`, `WL-BR-13` | Tạo lịch `booked` theo `preferredType`, slot `booked`, offer `accepted`, entry `fulfilled`, gửi `offer_accepted` (bệnh nhân) & `waitlist_slot_filled` (`staff`), `commit`, trả `{ offer, appointment }` | `db/pool`, `offerRepository`, `slotRepository`, `waitingListRepository`, `appointmentRepository`, `userRepository`, `notificationRepository` |
| `UT-OF8` | `acceptOffer` gặp lỗi DB bất ngờ | `T09` | `rollback`, `release`, ném lại lỗi | `db/pool`, `offerRepository` |
| `UT-OF9` | `declineOffer` với id sai (`400`), không thấy (`404`), sai chủ (`403`), hết hạn/đã xử lý (`409`) | `AC-02.2`, `AC-02.3`, `WL-BR-12` | Từ chối đúng mã lỗi và `rollback` khi đã mở transaction | `db/pool`, `offerRepository` |
| `UT-OF10` | `declineOffer` thành công | `AC-02.2`, `WL-BR-07` | `markDeclinedConditional`, trả entry `offered → waiting`, `commit`, trả `{ offer: { id, status: "declined" }, slotId }` | `db/pool`, `offerRepository`, `waitingListRepository` |

### T11 — Sweeper (`offerEngine.sweepExpiredOffers`, `startSweeper`, `stopSweeper`)

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-SW1` | `sweepExpiredOffers` khi không có offer quá hạn | `WL-BR-08` | Trả `{ expiredCount: 0, slotIds: [] }`, không mở transaction | `db/pool`, `offerRepository` |
| `UT-SW2` | `sweepExpiredOffers` với 2 offer quá hạn | `AC-02.3`, `WL-BR-08`, `WL-BR-13` | Mỗi offer chạy 1 transaction riêng (`expired`, entry `waiting`, thông báo `offer_expired`, `commit`), sau commit gọi `onSlotBecameAvailable(slotId)` cho từng slot | `db/pool`, `offerRepository`, `slotRepository`, `waitingListRepository`, `userRepository`, `notificationRepository` |
| `UT-SW3` | `sweepExpiredOffers` khi 1 offer bị phiên khác khóa (`SKIP LOCKED` trả `null`) | `WL-BR-11` | Rollback offer bị khóa và bỏ qua, vẫn xử lý offer còn lại | `db/pool`, `offerRepository`, `slotRepository`, `waitingListRepository`, `userRepository`, `notificationRepository` |
| `UT-SW4` | `sweepExpiredOffers` khi 1 offer lỗi DB hoặc `onSlotBecameAvailable` lỗi | `WL-BR-08` | Log lỗi, không làm gián đoạn việc xử lý các offer/slot còn lại | `db/pool`, `offerRepository`, `slotRepository`, `waitingListRepository`, `userRepository`, `notificationRepository` |
| `UT-SW5` | `startSweeper` và `stopSweeper` | `T11` | `startSweeper` idempotent (trả cùng timer); `stopSweeper` dọn interval an toàn kể cả khi gọi nhiều lần | Không (timer Node.js) |

### T08, T09, T10, T12 — Route hooks, phân quyền & `cancelEntryWithResult`

| ID | Scenario | Rule / AC | Expected behavior | Dependency được mock |
| --- | --- | --- | --- | --- |
| `UT-RH1` | `GET /api/my-offers` & `GET /api/offers` | `FR-012`, `US-05` | Chặn `403` khi sai role; truyền đúng `patientId`/`status`/`slotId` xuống `offerService` | `authService`, `offerService` |
| `UT-RH2` | `POST /api/offers/:id/accept` khi thành công và khi `409` kèm `dispatchSlotId` | `AC-02.4`, `T09` | Trả `200` khi thành công; khi `409` có `dispatchSlotId` gọi `onSlotBecameAvailable(dispatchSlotId)` và vẫn trả `409` dù engine lỗi | `authService`, `offerService`, `offerEngine` |
| `UT-RH3` | `POST /api/offers/:id/decline` | `AC-02.2`, `T10` | Gọi `onSlotBecameAvailable(slotId)` sau commit; vẫn trả `200 { data: offer }` dù engine lỗi | `authService`, `offerService`, `offerEngine` |
| `UT-RH4` | `POST /api/appointments/:id/cancel` | `WL-BR-03`, `WL-BR-14` | Gọi `onSlotBecameAvailable(appointment.slotId)` sau commit; vẫn trả `200 { data: appointment }` dù engine lỗi | `authService`, `appointmentService`, `offerEngine` |
| `UT-RH5` | `PUT /api/slots/:id` theo từng chuyển trạng thái | `AC-03.1`, `AC-03.5`, `WL-BR-03` | `booked → available` gọi `onSlotBecameAvailable`; `available → booked` gọi `onSlotBlocked`; `available → available` không gọi engine; engine lỗi vẫn trả `200` | `authService`, `slotService`, `offerEngine` |
| `UT-RH6` | `POST /api/waiting-list/:id/cancel` | `T10` | Có `revokedSlotId` → gọi `onSlotBecameAvailable(revokedSlotId)`; `null` → không gọi engine; vẫn trả `200 { data: entry }` | `authService`, `waitingListService`, `offerEngine` |
| `UT-RH7` | `waitingListService.cancelEntryWithResult` | `T10`, Quyết định 9.4 | Entry `offered` trả `revokedSlotId = slotId`; entry `waiting` trả `revokedSlotId = null` | `db/pool`, `waitingListRepository`, `offerRepository`, `userRepository`, `notificationRepository` |

---

## 3. Business Rules và Acceptance Criteria đã bao phủ

- **US-02 (`AC-02.1` → `AC-02.5`)**: Chấp nhận đề xuất (`UT-OF7`), từ chối đề xuất (`UT-OF10`, `UT-RH3`), từ chối chấp nhận/từ chối muộn khi hết hạn (`UT-OF4`, `UT-OF9`) và dọn hết hạn qua sweeper (`UT-SW2`), xung đột lịch cá nhân khi chấp nhận (`UT-OF6`, `UT-RH2`), tranh chấp slot khi đặt công khai/chấp nhận/sweeper (`UT-A1`, `UT-OF5`, `UT-SW3`).
- **US-03 (`AC-03.1`, `AC-03.3` → `AC-03.5`)**: Ẩn slot đang giữ khỏi đặt công khai (`UT-S1`, `UT-A1`), kích hoạt điều phối sau commit khi hủy lịch / mở lại slot (`UT-RH4`, `UT-RH5`), thu hồi offer khi nhân viên chặn lại slot (`UT-OB4`, `UT-RH5`).
- **US-05 & `FR-012`, `FR-013`, `FR-014`**: API `GET /api/my-offers` và `GET /api/offers` (`UT-OF1`, `UT-OF2`, `UT-RH1`), phân quyền role và kiểm tra chủ sở hữu (`UT-OF3`, `UT-OF9`, `UT-RH1`), phát hành thông báo `offer_accepted`, `waitlist_slot_filled`, `offer_revoked`, `offer_expired` (`UT-OB4`, `UT-OF7`, `UT-SW2`), bảo toàn contract cũ (`UT-A2`, `UT-A3`, `UT-SL3`, `UT-RH4`, `UT-RH5`).
- **Business Rules**: `WL-BR-03`, `WL-BR-06`, `WL-BR-07`, `WL-BR-08`, `WL-BR-10`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`, `WL-BR-14`.

---

## 4. Những trường hợp chưa được bao phủ (cần Integration Test trên PostgreSQL)

1. **Thực thi SQL thực tế trên PostgreSQL 16**: Các truy vấn trong `offerRepository.js` (`hasPatientScheduleConflict` với giao khoảng thời gian cùng ngày, `findByIdForUpdate` tính `expires_at > now()`, `findExpiredPendingByIdForUpdateSkipLocked`, `listByPatient`, `listForStaff`) và `slotRepository.js` chưa chạy với dữ liệu thật trong unit test vì `db/pool` được mock.
2. **Tranh chấp đồng thời thật (`FOR UPDATE`, `FOR UPDATE SKIP LOCKED`, partial unique index `23505`)**: Các kịch bản 2 request `acceptOffer` song song, `acceptOffer` đụng `bookAppointment`, hoặc `acceptOffer` đụng `sweepExpiredOffers`/`updateSlot` trên DB thật cần được kiểm thử ở tầng integration test (`tests/waitlist.test.js`).
3. **Vòng đời `server.js` (`start()` / `SIGINT` / `SIGTERM`)**: Việc `startSweeper()` chỉ chạy khi `require.main === module` và `stopSweeper()` khi tắt server chưa được kiểm thử tự động trong unit test.

---

## 5. Các giả định hoặc hạn chế

- Unit test mock `db/pool` và các repository/service qua `require.cache` để cô lập logic nghiệp vụ và tránh phụ thuộc PostgreSQL; do đó kết quả unit test xác nhận đúng luồng điều khiển, transaction (`begin`/`commit`/`rollback`), phân quyền, mã lỗi HTTP và hook sau commit, không thay thế bộ integration test với DB thật.
- Trong `offerSweeper.unit.test.js`, `slotRepository.findForUpdate` trả `null` để dừng sớm nhánh `onSlotBecameAvailable` sau khi ghi nhận lời gọi `slotId`, giúp tách biệt phạm vi kiểm thử sweeper (`T11`) với logic phát hành offer (`T06` đã được kiểm thử riêng trong `offerEngine.unit.test.js`).
