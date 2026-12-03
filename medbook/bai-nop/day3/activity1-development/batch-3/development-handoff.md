# Development Handoff — Lượt 2 (`T07` + `T08` + `T09` + `T10` + `T11` + `T12`): Khóa Slot, Phản hồi Offer & Sweeper

**Feature**: `001-waiting-list` — Dynamic Appointment Rescheduling & Waiting List Management  
**Ngày**: 2026-12-03  
**Vai trò đánh giá**: Technical Lead  
**Nguồn đánh giá**:
- Task Plan: [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md) (§3 Lượt 2)
- Development Context: [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/development-context.md)
- Coding Log: [coding-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/coding-log.md)
- Unit Test Report: [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/unit-test-report.md)
- Code Review Report: [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/review-report.md)

---

## 1. Đánh giá mức độ sẵn sàng bàn giao QA

| # | Tiêu chí | Đánh giá | Bằng chứng |
| --- | --- | --- | --- |
| 1 | **Coding task được thực hiện đúng phạm vi** | **Đạt** | Hoàn thành đủ 6 task Lượt 2 (`T07`–`T12`) theo [03-next-batches-plan.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/03-next-batches-plan.md#L62-L81) và [coding-log.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/coding-log.md#L9-L45) (11 file chỉnh sửa, 2 file mới `offerService.js` và `offers.routes.js`). Không sửa `medbook/public/` (thuộc Lượt 3) và không sửa schema DB. |
| 2 | **Business Rules và Acceptance Criteria liên quan đã được hiện thực** | **Đạt** | Đã hiện thực đầy đủ `WL-BR-03`, `WL-BR-06`, `WL-BR-07`, `WL-BR-08`, `WL-BR-10`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`, `WL-BR-14` và các AC thuộc `US-02` (`AC-02.1`→`AC-02.5`), `US-03` (`AC-03.1`, `AC-03.3`→`AC-03.5`), `US-05`, `FR-012`, `FR-013`, `FR-014` đúng theo 7 quyết định đã xác nhận trong [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/development-context.md#L195-L205). |
| 3 | **Unit Tests đã được thực thi và đạt yêu cầu** | **Đạt** | Đã chạy thực tế trên repo sau lần sửa cuối: `node --test tests/*.unit.test.js` đạt **94/94 pass** (gồm 34 unit test mới của Lượt 2, 0 fail, 0 skipped); `npm run lint` đạt **0 errors, 0 warnings**; `npm test` trên PostgreSQL đạt **136/137 pass** (gồm `14/14` `tests/api.test.js` và `7/7` integration test Lượt 2 `IT-23`–`IT-29`; 1 fail duy nhất tại `IT-12` của Lượt 1, ngoài phạm vi Lượt 2). |
| 4 | **Code Review đã hoàn thành** | **Đạt** | Đã hoàn tất review trong [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/review-report.md): phát hiện 5 issues (2 Major, 3 Minor); đã sửa triệt để 4 issues được Human chấp nhận (`Issue 1`, `Issue 2`, `Issue 3`, `Issue 5`) và chạy lại toàn bộ kiểm thử + lint sau sửa. |
| 5 | **Không còn Critical Issue chưa được xử lý** | **Đạt** | Không có Critical issue nào. Cả 2 Major issues (`Issue 1` ngược thứ tự khóa `FOR UPDATE` trong `onSlotBecameAvailable`, `Issue 2` thiếu kiểm tra `entry.status === "offered"` và kết quả `markAccepted`/`updateStatusConditional`) đã được xử lý và kiểm chứng. Chỉ còn `Issue 4` (Minor) được Human quyết định giữ nguyên. |
| 6 | **Các hạn chế, giả định và rủi ro còn lại đã được ghi nhận** | **Đạt** | Đã ghi nhận đầy đủ trong [development-context.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/development-context.md#L183-L205), [unit-test-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/unit-test-report.md#L98-L108) và [review-report.md](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/bai-nop/day3/activity1-development/batch-3/review-report.md#L46-L64). |

---

## 2. Coding task đã thực hiện

Hoàn thiện toàn bộ Backend Flow cho Lượt 2 (`T07`–`T12`):
- **T07**: Tạm giữ slot có offer `pending` còn hạn (`expires_at > now()`) khỏi `listAvailable` / `listAvailableByDoctor` và chặn đặt công khai trong `bookAppointment` (`409`).
- **T08**: Bọc transaction `FOR UPDATE` cho `slotService.updateSlotWithTransition` (giữ nguyên chữ ký `updateSlot`), gắn hook `offerEngine.onSlotBecameAvailable(slotId)` sau commit khi hủy lịch hoặc mở lại slot (`booked → available`), và triển khai `offerEngine.onSlotBlocked(slotId)` khi nhân viên chặn slot (`available → booked`).
- **T09**: Triển khai `acceptOffer` với thứ tự khóa nhất quán (`appointment_offers` → `slots` `FOR UPDATE`), kiểm tra quyền sở hữu (`403`), hạn/trạng thái (`409`), xung đột lịch cá nhân (`409` + chuyển `declined`, trả entry `waiting`, gọi engine sau commit), tạo lịch hẹn (`preferred_type`), cập nhật slot `booked`, entry `fulfilled`, tạo thông báo `offer_accepted` & `waitlist_slot_filled`.
- **T10**: Triển khai `declineOffer` và nối `waitingList.routes.js` (qua `waitingListService.cancelEntryWithResult`) gọi `offerEngine.onSlotBecameAvailable(revokedSlotId)` sau commit khi hủy entry đang `offered`.
- **T11**: Triển khai `sweepExpiredOffers()` dùng `FOR UPDATE SKIP LOCKED` theo từng transaction, chuyển offer quá hạn sang `expired`, trả entry `waiting`, gửi `offer_expired`, gọi `onSlotBecameAvailable(slotId)` sau commit; tích hợp `startSweeper()` / `stopSweeper()` trong `server.js`.
- **T12**: Triển khai `GET /api/my-offers` (bệnh nhân) và `GET /api/offers` (`staff`).

---

## 3. Các thành phần chính đã thay đổi

- **Sửa đổi (11 files)**:
  - Repositories: [slotRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/slotRepository.js), [appointmentRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/appointmentRepository.js), [offerRepository.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/repositories/offerRepository.js)
  - Services: [appointmentService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/appointmentService.js), [slotService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/slotService.js), [waitingListService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/waitingListService.js), [offerEngine.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerEngine.js)
  - Routes & Entry: [appointments.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/appointments.routes.js), [doctors.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/doctors.routes.js), [waitingList.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/waitingList.routes.js), [server.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/server.js)
- **Thêm mới (2 files production + 4 files unit test)**:
  - Production: [offerService.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/services/offerService.js), [offers.routes.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/src/routes/offers.routes.js)
  - Unit tests: [slotHoldAndUpdate.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/slotHoldAndUpdate.unit.test.js), [offerService.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/offerService.unit.test.js), [offerSweeper.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/offerSweeper.unit.test.js), [offerRoutesHooks.unit.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/offerRoutesHooks.unit.test.js)
  - Integration tests bổ sung: `IT-23`–`IT-29` trong [waitlist.test.js](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js)

---

## 4. Business Rules và Acceptance Criteria đã hiện thực

- **Business Rules**: `WL-BR-03`, `WL-BR-06`, `WL-BR-07`, `WL-BR-08`, `WL-BR-10`, `WL-BR-11`, `WL-BR-12`, `WL-BR-13`, `WL-BR-14`.
- **User Stories / Acceptance Criteria**:
  - `US-02` (`AC-02.1` → `AC-02.5`): Chấp nhận, từ chối, hết hạn & sweeper, xung đột lịch cá nhân, tranh chấp đồng thời trên cùng slot.
  - `US-03` (`AC-03.1`, `AC-03.3` → `AC-03.5`): Kích hoạt điều phối khi hủy/mở lại slot, tạm giữ slot, hết ứng viên mở lại slot, chặn slot thu hồi offer.
  - `US-05`, `FR-012`, `FR-013`, `FR-014`: API `GET /api/my-offers`, `GET /api/offers`, phân quyền & kiểm tra sở hữu `403`, thông báo in-app và bảo toàn 16 endpoint cũ.

---

## 5. Kết quả Unit Tests

Xác minh trực tiếp trên workspace hiện tại:
- `cd medbook && node --test tests/*.unit.test.js`: **94/94 pass**, 0 fail, 0 skipped (gồm 34 unit test mới của Lượt 2 và 60 unit test hiện có).
- `cd medbook && npm run lint`: **0 errors, 0 warnings** (`eslint .`).
- `cd medbook && npm test` (PostgreSQL): **136/137 pass**
  - `tests/api.test.js`: **14/14 pass** (không hồi quy).
  - `tests/*.unit.test.js`: **94/94 pass**.
  - `tests/waitlist.test.js`: **28/29 pass** — toàn bộ 7 integration test Lượt 2 (`IT-23`–`IT-29`) đều **pass**; có **1 fail có sẵn tại `IT-12`** ([waitlist.test.js#L189](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js#L189)) thuộc Lượt 1 (`findBestCandidateForSlot` với tham số `timezone`), ngoài phạm vi sửa đổi của Lượt 2.

---

## 6. Kết quả Code Review

- Tổng số issue phát hiện: **5** (2 Major, 3 Minor).
- **Đã xử lý (4)**:
  - `Issue 1` (Major): Đồng bộ thứ tự khóa `appointment_offers` → `slots` trong `offerEngine.onSlotBecameAvailable`.
  - `Issue 2` (Major): Kiểm tra chặt `entry.status === "offered"` và kết quả `markAccepted` / `updateStatusConditional` trước khi commit.
  - `Issue 3` (Minor): Xóa dead code `findExpiredPendingForUpdateSkipLocked` trong `offerRepository.js`.
  - `Issue 5` (Minor): Bổ sung unit test `UT-SW5`, `UT-RH2`, `UT-OF2`, `UT-OF7` và assert `markRevoked` trong `UT-OB4`.
- **Giữ nguyên theo quyết định Human (1)**:
  - `Issue 4` (Minor): Coupling qua `error.dispatchSlotId` khi xung đột lịch và `shutdown()` trong `server.js` chưa đợi tick `sweepExpiredOffers()` đang chạy dở.

---

## 7. Known Issues và rủi ro còn lại

1. **Test `IT-12` của Lượt 1 đang fail sẵn**: `IT-12 R-1: slot là giờ địa phương phòng khám, quy đổi theo tham số timezone` tại [waitlist.test.js#L189](file:///home/dinhdd/Projects/medbook-speckit-hocvien/medbook/tests/waitlist.test.js#L189) fail (`AssertionError: Expected "actual" to be strictly unequal to: null`). Không do Lượt 2 gây ra, nhưng cần lưu ý khi đánh giá full suite trước khi release toàn bộ feature.
2. **Graceful shutdown với sweeper (`Issue 4`)**: Nếu server nhận `SIGINT`/`SIGTERM` đúng lúc `sweepExpiredOffers()` đang chạy dở, tiến trình có thể thoát trước khi lượt sweep kết thúc (offer bị bỏ dở sẽ được xử lý lại ở lần sweep sau).
3. **Vòng đời `server.js` chưa có test tự động**: Cơ chế `startSweeper()` chỉ chạy khi `require.main === module` và `stopSweeper()` khi tắt server chưa được kiểm thử tự động.
4. **Phạm vi Lượt 2 chỉ gồm Backend**: Giao diện người dùng (`T13`, `T14`) chưa được triển khai (thuộc Lượt 3), nên QA Lượt 2 tập trung kiểm thử API / Backend E2E.

---

## 8. Kết luận của AI

- **Đề xuất**: **PASS – Ready for QA**
- **Lý do**: Toàn bộ coding task Lượt 2 (`T07`–`T12`) đã hoàn thành đúng phạm vi, hiện thực đầy đủ Business Rules & Acceptance Criteria liên quan, 94/94 unit tests và 7/7 integration tests Lượt 2 (`IT-23`–`IT-29`) cùng 14/14 regression tests (`tests/api.test.js`) đều pass, lint sạch, và không còn Critical/Major issue nào chưa xử lý.

---

## 9. Quyết định cuối cùng của Human

- [x] **PASS – Ready for QA**
- [ ] **FAIL – Return to Development**

**Ghi chú của Human (nếu có)**:
- Đã chốt PASS Batch 3 (Lượt 2: `T07`–`T12`) ngày 2026-12-03.
