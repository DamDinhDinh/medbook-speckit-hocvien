# Phân rã Coding Tasks — Dynamic Appointment Rescheduling & Waiting List Management

**Feature**: `001-waiting-list` | **Ngày**: 2026-12-02 | **Vai trò**: Technical Lead
**Nguồn**: [UserStories.md](../../day2/UserStories.md), [AcceptanceCriteria.md](../../day2/AcceptanceCriteria.md), [BusinessRules.md](../../day2/BusinessRules.md), [04-architecture-blueprint.md](../../day2/04-architecture-blueprint.md), [data-model.md](../../../specs/001-waiting-list/data-model.md), [contracts/waiting-list-api.md](../../../specs/001-waiting-list/contracts/waiting-list-api.md)

> Tài liệu này chỉ lập kế hoạch, **không sinh mã nguồn**. Mọi task tuân thủ Constitution I–VIII: SQL tham số hóa, transaction + `FOR UPDATE`, kiểm tra quyền ở service, 0 dependency mới, giữ nguyên 16 endpoint và 14 test cũ (`WL-BR-14`).

**Quy ước ưu tiên**: `P0` = nền tảng (chặn các task khác) · `P1` = Must Have (luồng MVP) · `P2` = Should Have.
**Quy ước kiểm thử**: mỗi task tự mang test tích hợp cho AC của nó trong `tests/waitlist.test.js`; T15 chỉ bổ sung test đồng thời và bảng truy vết.

---

## 1. Danh sách Coding Tasks

### T01 — Migration 3 bảng mới & index ràng buộc

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Tạo `waiting_list_entries`, `appointment_offers`, `notifications` kèm `CHECK` enum và các partial `UNIQUE INDEX` (`one_pending_offer_per_slot`, `one_active_waiting_entry_per_patient_target`) cùng index truy vấn. Không sửa 6 bảng cũ. `resetData` trong `seed.js` thêm `TRUNCATE` 3 bảng mới. |
| **User Story / AC** | Nền cho US-01 → US-05; chốt chặn DB cho AC-02.5 (`WL-BR-11`) |
| **Thành phần** | Database — `src/db/migrate.js`, `src/db/seed.js` |
| **Phụ thuộc** | Không |
| **Ưu tiên** | P0 |
| **Độ phức tạp** | Low |

### T02 — Cấu hình môi trường & quy ước thời gian

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Đọc và validate `OFFER_TTL_MINUTES` (15), `OFFER_MIN_LEAD_MINUTES` (30), `OFFER_SWEEP_INTERVAL_MS` (15000), `APP_TIMEZONE = Asia/Ho_Chi_Minh` tại một chỗ; mọi phép so sánh thời gian chạy trong DB bằng `now()` (rủi ro `R-03` UTC vs UTC+7). |
| **User Story / AC** | US-03 (AC-03.1, AC-03.4), US-07 (cấu hình qua env, không UI) |
| **Thành phần** | Config — module cấu hình dùng chung, `docker-compose.yml` (khai báo env) |
| **Phụ thuộc** | Không |
| **Ưu tiên** | P0 |
| **Độ phức tạp** | Low |

### T03 — Thông báo in-app (repository + service + API)

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `notificationRepository` (tạo, liệt kê theo `user_id`, `markAsRead`), `notificationService` (kiểm tra `notification.user_id === req.user.id`, trả `403`), routes `GET /api/notifications`, `POST /api/notifications/:id/read`. Cung cấp hàm `notify(client, ...)` chạy được trong transaction của caller. |
| **User Story / AC** | US-05; dùng bởi AC-02.1, AC-02.3, AC-03.2, AC-03.3, AC-03.5 (`WL-BR-13`) |
| **Thành phần** | Repository, Service, API — `notificationRepository.js`, `notificationService.js`, `notifications.routes.js`, `server.js` |
| **Phụ thuộc** | T01 |
| **Ưu tiên** | P1 (tạo + đọc) / P2 (đánh dấu đã đọc) |
| **Độ phức tạp** | Low |

### T04 — Đăng ký & quản lý danh sách chờ (CRUD)

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `waitingListRepository` (CRUD), `waitingListService` (validate chuyên khoa/bác sĩ/`preferred_type`/khoảng ngày, mặc định `normal`, chặn bệnh nhân tự truyền `priority != 'normal'` → `403`, kiểm tra sở hữu khi hủy), routes `POST /api/waiting-list`, `GET /api/my-waiting-list`, `GET /api/waiting-list`, `PATCH /api/waiting-list/:id/priority`, `POST /api/waiting-list/:id/cancel`. Hủy entry đang `offered` phải thu hồi offer — phần chuyển tiếp ứng viên làm ở T10. |
| **User Story / AC** | US-01 (AC-01.1, AC-01.2, AC-01.3, AC-01.4), US-04 (`WL-BR-01`, `WL-BR-02`, `WL-BR-12`) |
| **Thành phần** | Repository, Service, API — `waitingListRepository.js`, `waitingListService.js`, `waitingList.routes.js`, `server.js` |
| **Phụ thuộc** | T01 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | Medium |

### T05 — Truy vấn chọn & xếp hạng ứng viên (Matching)

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Hàm repository trả về ứng viên phù hợp nhất cho một `slot_id`: khớp chuyên khoa (và bác sĩ nếu chỉ định), `status = 'waiting'`, trong `desired_date_from..to`, slot còn `>= leadMinutes` (nhận làm tham số; T06 truyền `OFFER_MIN_LEAD_MINUTES` từ T02); loại người có lịch `booked`/`confirmed` hoặc offer `pending` còn hạn giao giờ; loại người từng `declined`/`expired` đúng slot này; xếp `(priority DESC, created_at ASC, id ASC)`. |
| **User Story / AC** | US-03 (AC-03.1, AC-03.4), AC-02.2 (không mời lại slot đã từ chối), AC-02.4 phần chọn (`WL-BR-03`, `WL-BR-04`, `WL-BR-10`) |
| **Thành phần** | Repository — `waitingListRepository.js` (SQL thuần) |
| **Phụ thuộc** | T01 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | High |

### T06 — Offer Engine: phát hành đề xuất khi slot trống

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `offerRepository` (tạo, `findPendingBySlotForUpdate`). `offerEngine.onSlotBecameAvailable(slotId)`: trong transaction riêng, gọi T05, tạo offer `pending` (`expires_at = now() + TTL`), chuyển entry sang `offered`, thông báo bệnh nhân. Không có ứng viên thì kết thúc vòng: slot giữ `available` công khai, thông báo `staff`. Engine không giữ state RAM; vi phạm `one_pending_offer_per_slot` được coi là đã có offer, không lỗi. |
| **User Story / AC** | US-03 (AC-03.1, AC-03.2, AC-03.3 phần kết thúc vòng) (`WL-BR-05`, `WL-BR-09`) |
| **Thành phần** | Service (engine), Repository — `offerEngine.js`, `offerRepository.js` |
| **Phụ thuộc** | T02, T03, T05 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | High |

### T07 — Tạm giữ slot khỏi đặt công khai

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `listAvailable` / `listAvailableByDoctor` loại slot có offer `pending` còn hạn; `bookAppointment` sau khi `slots FOR UPDATE` kiểm tra offer `pending` → `409` tiếng Việt. Không đổi shape response của API cũ. |
| **User Story / AC** | US-03 (`WL-BR-06`), AC-02.5 (đặt trực tiếp đụng offer) |
| **Thành phần** | Repository, Service hiện có — `slotRepository.js`, `appointmentService.js` |
| **Phụ thuộc** | T01 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | Medium (rủi ro hồi quy 14 test cũ) |

### T08 — Hook kích hoạt sau commit (hủy lịch, mở/chặn slot)

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Bọc `slotService.updateSlot` trong transaction + `FOR UPDATE` (vá `HT-GAP-10`) và trả về trạng thái chuyển đổi. Tại route, **sau commit và ngoài transaction**: hủy lịch → `onSlotBecameAvailable`; `booked → available` → `onSlotBecameAvailable`; `available → booked` → `offerEngine.onSlotBlocked` (offer `pending` → `revoked`, entry về `waiting`, thông báo bệnh nhân). Lỗi engine chỉ log, không đổi response của API cũ. |
| **User Story / AC** | US-03 (AC-03.1, AC-03.4, AC-03.5) (`WL-BR-03`) |
| **Thành phần** | Service, API hiện có — `slotService.js`, `appointments.routes.js`, `doctors.routes.js`, `offerEngine.js` |
| **Phụ thuộc** | T06 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | Medium |

### T09 — Chấp nhận đề xuất (`acceptOffer`)

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `offerService.acceptOffer` + `POST /api/offers/:id/accept`: `BEGIN` → khóa offer `FOR UPDATE` → khóa slot `FOR UPDATE` → kiểm tra sở hữu (`403`), `status = 'pending'`, `expires_at > now()` (`409` hết hạn), slot `available`, xung đột lịch cá nhân (`409`) → tạo `appointments` (`booked`, `type = preferred_type`), slot `booked`, offer `accepted`, entry `fulfilled`, thông báo bệnh nhân + `staff` → `COMMIT`. Khi xung đột lịch: đóng offer và sau commit chuyển tiếp ứng viên kế. |
| **User Story / AC** | US-02 (AC-02.1, AC-02.3 chấp nhận muộn, AC-02.4, AC-02.5) (`WL-BR-07`, `WL-BR-10`, `WL-BR-11`, `WL-BR-12`) |
| **Thành phần** | Service, API — `offerService.js`, `offers.routes.js` |
| **Phụ thuộc** | T06, T07 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | High |

### T10 — Từ chối đề xuất & chuyển tiếp ứng viên

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `offerService.declineOffer` + `POST /api/offers/:id/decline`: `UPDATE ... WHERE status = 'pending' RETURNING`, kiểm tra sở hữu, entry về `waiting`; sau commit gọi `onSlotBecameAvailable` để mời người kế. Áp dụng cùng cơ chế chuyển tiếp khi bệnh nhân hủy entry đang `offered` (nối từ T04). |
| **User Story / AC** | US-02 (AC-02.2), US-03 (AC-03.3) (`WL-BR-07`) |
| **Thành phần** | Service, API — `offerService.js`, `offers.routes.js`, `waitingList.routes.js` |
| **Phụ thuộc** | T04, T06 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | Medium |

### T11 — Sweeper hết hạn đề xuất

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `offerEngine.sweepExpiredOffers()`: `findExpiredPendingForUpdateSkipLocked`, mỗi offer một transaction → `expired`, entry về `waiting`, thông báo bệnh nhân; sau commit mời người kế. `startSweeper()` / `stopSweeper()` trong `server.js` (`setInterval`, dừng khi `SIGINT`/`SIGTERM`). Lượt đầu sau restart tự dọn offer treo. |
| **User Story / AC** | US-02 (AC-02.3), US-03 (AC-03.3) (`WL-BR-08`) |
| **Thành phần** | Service (engine), Repository, Server — `offerEngine.js`, `offerRepository.js`, `server.js` |
| **Phụ thuộc** | T02, T06 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | Medium |

### T12 — API xem đề xuất (`my-offers`, `offers`)

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | `GET /api/my-offers` (bệnh nhân, chỉ offer của mình, mới nhất trước, kèm bác sĩ/chuyên khoa/giờ/`expires_at`) và `GET /api/offers` (chỉ `staff`, lọc theo trạng thái). |
| **User Story / AC** | US-02 (xem chi tiết đề xuất), US-05 (Must Have phần hiển thị) (`WL-BR-12`, `WL-BR-13`) |
| **Thành phần** | Service, API — `offerService.js`, `offers.routes.js` |
| **Phụ thuộc** | T06 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | Low |

### T13 — Giao diện bệnh nhân

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Form đăng ký danh sách chờ, danh sách yêu cầu của tôi (hủy), thẻ đề xuất có đếm ngược + nút Chấp nhận / Từ chối, hộp thông báo; polling `GET /api/my-offers` và `GET /api/notifications` trong `main.js`. Dùng helper sẵn có (`el`, `escapeHtml`, `state`, `labels`). |
| **User Story / AC** | US-01, US-02, US-05 |
| **Thành phần** | UI — `public/index.html`, `public/js/main.js`, `public/js/views/patient.js` |
| **Phụ thuộc** | T03, T04, T09, T10, T12 |
| **Ưu tiên** | P1 (đăng ký + thẻ đề xuất) / P2 (hộp thông báo) |
| **Độ phức tạp** | Medium |

### T14 — Giao diện nhân viên

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Xem danh sách chờ theo bộ lọc, thêm bệnh nhân vào hàng chờ hộ, đổi mức ưu tiên `normal`/`high`/`urgent`, theo dõi offer điều phối, xem thông báo `waitlist_empty` / `waitlist_no_candidate` / `waitlist_slot_filled`. |
| **User Story / AC** | US-04, US-05 (`WL-BR-02`) |
| **Thành phần** | UI — `public/index.html`, `public/js/views/staff.js` |
| **Phụ thuộc** | T03, T04, T12 |
| **Ưu tiên** | P1 (tạo hộ + gán ưu tiên) / P2 (theo dõi offer) |
| **Độ phức tạp** | Medium |

### T15 — Test đồng thời & bảng truy vết AC → test

| Mục | Nội dung |
| --- | --- |
| **Mục tiêu** | Test `Promise.all`: hai `accept` cùng offer, `accept` đụng `bookAppointment`, sweeper đụng `accept`/`decline`, hai kích hoạt cùng slot. Chạy lại 14 test cũ. Lập bảng AC → test trong `03-testing-package.md`, không AC nào trống. |
| **User Story / AC** | AC-02.5, AC-03.3, toàn bộ AC-01.x → AC-03.x (`WL-BR-11`, `WL-BR-14`) |
| **Thành phần** | Test — `tests/waitlist.test.js`, `tests/api.test.js` (chỉ chạy, không sửa) |
| **Phụ thuộc** | T08, T09, T10, T11 |
| **Ưu tiên** | P1 |
| **Độ phức tạp** | High |

---

## 2. Dependency giữa các task

```mermaid
flowchart LR
  T01[T01 Migration] --> T03[T03 Notifications]
  T01 --> T04[T04 Waiting list CRUD]
  T01 --> T05[T05 Matching]
  T01 --> T07[T07 Slot hold]
  T02[T02 Config/TZ] --> T06[T06 Offer Engine]
  T03 --> T06
  T05 --> T06
  T06 --> T08[T08 Hook sau commit]
  T06 --> T09[T09 acceptOffer]
  T07 --> T09
  T04 --> T10[T10 declineOffer]
  T06 --> T10
  T02 --> T11[T11 Sweeper]
  T06 --> T11
  T06 --> T12[T12 Offer read API]
  T03 --> T13[T13 UI bệnh nhân]
  T04 --> T13
  T09 --> T13
  T10 --> T13
  T12 --> T13
  T03 --> T14[T14 UI nhân viên]
  T04 --> T14
  T12 --> T14
  T08 --> T15[T15 Test đồng thời]
  T09 --> T15
  T10 --> T15
  T11 --> T15
```

**Lộ trình theo đợt** (khớp Bước 18–21 của hướng dẫn):

| Đợt | Task | Có thể song song |
| --- | --- | --- |
| 1 — Nền dữ liệu & matching | T01, T02 → T03, T04, T05, T07 → T06 | T01 ∥ T02; T03 ∥ T04 ∥ T05 ∥ T07 sau T01 |
| 2 — Accept/decline & đồng thời | T08, T09, T10 | T08 ∥ T10; T09 cần T07 |
| 3 — Hết hạn, API, UI | T11, T12 → T13, T14 | T11 ∥ T12; T13 ∥ T14 |
| 4 — Kiểm thử tổng | T15 | — |

**Đường găng (critical path)**: T01 → T05 → T06 → T09 → T13 / T15.

**Câu hỏi mở ảnh hưởng task** (từ [README Day 2](../../day2/README.md), chưa tự quyết):
- Người nhận thông báo phía `staff` (`G-05`) → ảnh hưởng T03, T06.
- Giới hạn số yêu cầu chờ của một bệnh nhân → ảnh hưởng T04.
- Ngưỡng từ chối/hết hạn liên tiếp → ảnh hưởng T05, T10, T11.

---

## 3. Coding Task được lựa chọn cho workshop

### ✅ T01 + T05 — Nền dữ liệu & Chọn ứng viên (gộp thành một task workshop)

**Vì sao gộp**: T05 tự nó không triển khai độc lập được vì cần bảng của T01. T01 riêng lẻ lại chỉ là hạ tầng, không có luật nghiệp vụ để kiểm chứng. Gộp hai task cho ra một đơn vị **không phụ thuộc task nào khác**. Phụ thuộc T02 được bỏ bằng cách cho hàm chọn ứng viên nhận `leadMinutes` làm tham số; việc đọc `OFFER_MIN_LEAD_MINUTES` từ env để lại cho T02 và T06.

**Lý do lựa chọn**:

1. **Triển khai độc lập thật**: không chờ task nào; chỉ cần DB bài tập (`DATABASE_URL`) như hiện tại.
2. **Giá trị nghiệp vụ cao nhất**: "chọn đúng bệnh nhân phù hợp nhất" là lõi của feature (US-03). Mọi luồng sau (offer, accept, decline, sweeper) đều gọi hàm này. Sai ở đây thì cả feature sai.
3. **Nằm đầu đường găng**: xong task này mở khóa trực tiếp T03, T04, T06, T07 và gián tiếp T08–T12.
4. **Đặc tả rõ, kiểm thử được hoàn toàn**: luật đã chốt (`WL-BR-03`, `WL-BR-04`, `WL-BR-10`), thứ tự xếp hạng xác định `(priority DESC, created_at ASC, id ASC)`. AC-03.1 và AC-03.4 viết thẳng thành test; kết quả đúng/sai đo được.
5. **Vừa một buổi, rủi ro hồi quy thấp**: T01 mức Low (thêm bảng mới, không sửa 6 bảng cũ); T05 là một hàm repository SQL thuần, chỉ đọc, không giữ lock. Không UI, không route mới, không đụng 16 API cũ và 14 test cũ (khác T07, T08).
6. **Đủ độ khó để học Spec-Kit**: nhiều điều kiện bẫy để đối chiếu spec với code do AI sinh: múi giờ UTC vs UTC+7 (`R-03`), giao khoảng thời gian, loại trừ người đã `declined`/`expired`, lọc khoảng ngày mong muốn, partial `UNIQUE INDEX`.

**Phạm vi đầu ra**:
- `migrate.js`: 3 bảng mới + `CHECK` + index theo [data-model.md](../../../specs/001-waiting-list/data-model.md); `seed.js` `resetData` thêm `TRUNCATE` 3 bảng mới.
- `waitingListRepository.js`: một hàm nhận `(slotId, leadMinutes)`, trả tối đa 1 ứng viên hoặc rỗng.
- Test tích hợp tối thiểu trong `tests/waitlist.test.js`:
  - xếp hạng theo ưu tiên rồi thời gian chờ, hòa thì theo `id` (AC-03.1);
  - slot còn `< leadMinutes` không trả ứng viên (AC-03.4);
  - bỏ qua người có lịch hoặc offer `pending` trùng giờ (`WL-BR-10`);
  - bỏ qua người đã từ chối hoặc hết hạn đúng slot (AC-02.2);
  - lọc đúng chuyên khoa/bác sĩ và khoảng ngày;
  - `UNIQUE INDEX` chặn 2 offer `pending` cùng slot và 2 yêu cầu chờ mở trùng mục tiêu.
- `npm test`: 14 test cũ vẫn xanh.

**Phương án thay thế (nếu workshop muốn trọng tâm đồng thời)**: T09 `acceptOffer`, minh họa transaction + `FOR UPDATE` + test `Promise.all` (AC-02.5). Không chọn vì cần T06 và T07 xong trước, không triển khai độc lập được.
