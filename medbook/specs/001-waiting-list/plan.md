# Implementation Plan: Quản lý linh hoạt danh sách chờ (Waiting List)

**Branch**: `001-waiting-list` | **Date**: 2026-11-26 | **Spec**: [specs/001-waiting-list/spec.md](./spec.md)

**Input**: Feature specification from `specs/001-waiting-list/spec.md`

---

## Summary

Xây dựng tính năng **Quản lý linh hoạt danh sách chờ (Waiting List)** cho MedBook trên ngăn xếp cố định (Node.js 20, Express 4, PostgreSQL 16, SQL thuần, frontend thuần), giữ nguyên 100% hợp đồng của 16 endpoint hiện có và 14 ca kiểm thử tích hợp (`tests/api.test.js`).

Kiến trúc được chọn từ [research.md](./research.md) là **Phương án B — Offer Engine in-process, PostgreSQL làm nguồn sự thật, Sweeper `setInterval` quét offer hết hạn**:
- `AppointmentOffer` (`appointment_offers`) là entity độc lập, không phải trạng thái của `appointments`.
- `Offer Engine` không giữ state trong bộ nhớ, chỉ gọi xuống repository, và được gọi **sau commit và ngoài transaction** của `appointmentService` / `slotService`.
- Khi có đề xuất `pending`, slot được giữ riêng cho bệnh nhân được đề xuất (ẩn khỏi danh sách công khai và chặn đặt trực tiếp bằng kiểm tra trong transaction `FOR UPDATE`).
- Thông báo trong ứng dụng lưu tại PostgreSQL (`notifications`), bệnh nhân polling qua `GET /api/my-offers` và hộp thông báo `GET /api/notifications`.

---

## Technical Context

**Language/Version**: Node.js 20 (CommonJS cho backend, ES module cho frontend)  
**Primary Dependencies**: `express` (`^4.19.2`), `pg` (`^8.12.0`) — **không thêm dependency runtime**  
**Storage**: PostgreSQL 16 (SQL thuần tham số hóa `$1, $2, ...`, không ORM)  
**Testing**: `node --test tests/*.test.js` (HTTP thật + PostgreSQL thật, không mock) & `eslint .`  
**Target Platform**: Linux container (`node:20-alpine` via `docker compose up`) và macOS/Linux dev local; múi giờ nghiệp vụ phòng khám `APP_TIMEZONE` mặc định `Asia/Ho_Chi_Minh` (`UTC+7`) để so sánh `slots.date + start_time` với `now()` nhất quán.
**Project Type**: Web service + Vanilla JS SPA (`public/`)  
**Performance Goals**: Phát hành đề xuất đầu tiên trong `< 3 giây` sau khi slot trống (`SC-001`); độ trễ hết hạn tối đa bằng 1 chu kỳ sweeper (`OFFER_SWEEP_INTERVAL_MS`, mặc định 15 giây)  
**Constraints**:
- Không phá 16 endpoint cũ và 14 test cũ (`Constitution I`).
- Không thêm dependency runtime ngoài `express` và `pg` (`Constitution II`).
- Phân lớp `route → service → repository`; service không gọi service khác (`Constitution III`).
- Khóa dòng `FOR UPDATE` cho mọi thao tác đổi `slots.status` và `UNIQUE INDEX` chống trùng (`Constitution V`).
- Thông báo lỗi tiếng Việt an toàn, không lộ SQL/stack trace.
**Scale/Scope**: Quy mô phòng khám demo/vừa (~vài chục bác sĩ, vài trăm slot/ngày, 1 instance `app`).

---

## Constitution Check

*GATE: Đánh giá trước Phase 0 và tái kiểm tra sau Phase 1 design.*

| Nguyên tắc | Trạng thái | Ghi chú kiểm chứng |
| --- | :---: | --- |
| **I. Không phá hợp đồng đang chạy** | PASS | Không sửa đường dẫn, payload hay mã lỗi của 16 API cũ; chỉ thêm endpoint mới trong [contracts/waiting-list-api.md](./contracts/waiting-list-api.md). `slots.status` giữ nguyên enum `('available', 'booked')`; `appointments.status` giữ nguyên `('booked', 'confirmed', 'cancelled')`. |
| **II. Không thêm dependency runtime** | PASS | Sử dụng `setInterval` chuẩn của Node.js 20 và `pg` + `express` hiện có; không thêm Redis/BullMQ/node-cron. |
| **III. Kiến trúc phân lớp, không nhảy tầng** | PASS | Tuân thủ `route → service → repository`. `offerEngine` chỉ gọi xuống repository và quản lý transaction riêng bằng `getClient()`; được kích hoạt **sau commit** từ route layer (sau khi `appointmentService`/`slotService` trả kết quả) và từ `server.js` sweeper, không tạo phụ thuộc service-gọi-service. |
| **IV. SQL thuần, tham số hóa, không ORM** | PASS | Mọi truy vấn trong `waitingListRepository`, `offerRepository`, `notificationRepository` dùng `$1, $2, ...`. |
| **V. Đổi trạng thái đồng thời phải an toàn** | PASS | `acceptOffer` khóa `appointment_offers` và `slots` bằng `FOR UPDATE`; `slotService.updateSlot` được bọc transaction + `FOR UPDATE`; `declineOffer`/`expireOffer` dùng cập nhật có điều kiện (`WHERE status = 'pending' RETURNING`); sweeper dùng `FOR UPDATE SKIP LOCKED`. Có `one_pending_offer_per_slot` và `one_active_waiting_entry_per_patient_target` `UNIQUE INDEX`. |
| **VI. Quy tắc có mã và nguồn quyết định** | PASS | Mọi quy tắc gắn mã `WL-BR-01` → `WL-BR-14` khớp `spec.md`. |
| **VII. Tài liệu trước, code sau** | PASS | Hoàn thiện `research.md`, `data-model.md`, `contracts/`, `quickstart.md` trước khi sinh `tasks.md` và code. |
| **VIII. Kiểm thử từ tiêu chí chấp nhận** | PASS | `quickstart.md` và giai đoạn test sau sẽ ánh xạ trực tiếp tới `SC-001`..`SC-005` và các Given-When-Then, bao gồm test đồng thời `Promise.all` và test quyền sở hữu `403`. |

*Tái kiểm tra sau Phase 1*: Không phát sinh vi phạm Constitution nào. `AppointmentOffer` tách bảng riêng và bảo vệ slot khi `pending` bằng truy vấn + `UNIQUE INDEX` giúp giữ nguyên toàn bộ hành vi cũ mà vẫn đáp ứng `FR-006`.

---

## Project Structure

### Documentation (this feature)

```text
specs/001-waiting-list/
├── plan.md                         # Kế hoạch kỹ thuật (/speckit-plan)
├── research.md                     # Đánh giá 3 phương án A/B/C & ma trận trọng số
├── data-model.md                   # Schema 3 bảng mới, index, chuyển trạng thái
├── quickstart.md                   # Hướng dẫn chạy & kịch bản kiểm chứng E2E
└── contracts/
    └── waiting-list-api.md         # Hợp đồng các endpoint mới (/api/waiting-list, /api/my-offers, /api/offers, /api/notifications)
```

### Source Code (medbook/)

```text
medbook/
├── server.js                                   # Gắn 3 router mới + start/stop Offer Engine sweeper
├── src/
│   ├── db/
│   │   ├── migrate.js                          # Thêm bảng waiting_list_entries, appointment_offers, notifications + indexes
│   │   └── seed.js                             # Giữ nguyên tương thích (resetData bổ sung truncate 3 bảng mới)
│   ├── repositories/
│   │   ├── slotRepository.js                   # Loại trừ slot có offer pending khỏi listAvailable/listAvailableByDoctor; thêm helper kiểm tra pending offer
│   │   ├── waitingListRepository.js            # [MỚI] CRUD danh sách chờ + query chọn ứng viên xếp hạng + kiểm tra xung đột lịch
│   │   ├── offerRepository.js                  # [MỚI] CRUD appointment_offers, findPendingBySlotForUpdate, findExpiredPendingForUpdateSkipLocked
│   │   └── notificationRepository.js           # [MỚI] Tạo & đọc thông báo, đánh dấu đã đọc
│   ├── services/
│   │   ├── appointmentService.js               # bookAppointment kiểm tra slot không có offer pending trong FOR UPDATE; cancelAppointment giữ nguyên transaction
│   │   ├── slotService.js                      # updateSlot bọc transaction FOR UPDATE, trả về trạng thái chuyển đổi để route kích hoạt Offer Engine
│   │   ├── offerEngine.js                      # [MỚI] Điều phối in-process không giữ state RAM, chỉ gọi repository; lọc status='waiting', desired_date_from/to, loại trừ declined/expired cùng slot & xung đột lịch/pending offer; kiểm tra lead time >=30p theo APP_TIMEZONE; sweepExpiredOffers()
│   │   ├── waitingListService.js               # [MỚI] Nghiệp vụ đăng ký, xem, đổi ưu tiên, hủy (trả về slotId nếu thu hồi pending offer) + kiểm tra quyền sở hữu
│   │   ├── offerService.js                     # [MỚI] my-offers, acceptOffer (transaction + conflict + lock), declineOffer
│   │   └── notificationService.js              # [MỚI] Danh sách thông báo, markAsRead + kiểm tra quyền sở hữu
│   └── routes/
│       ├── appointments.routes.js              # Gọi offerEngine.onSlotBecameAvailable() SAU commit cancelAppointment (bọc try/catch an toàn, không làm hỏng HTTP 200)
│       ├── doctors.routes.js                   # Gọi offerEngine sau commit updateSlot (available ↔ booked) trong try/catch an toàn
│       ├── waitingList.routes.js               # [MỚI] Endpoints /api/waiting-list & /api/my-waiting-list; gọi offerEngine.onSlotBecameAvailable() sau commit nếu hủy entry đang offered
│       ├── offers.routes.js                    # [MỚI] Endpoints /api/my-offers, /api/offers, accept/decline
│       └── notifications.routes.js             # [MỚI] Endpoints /api/notifications & mark read
├── public/
│   ├── index.html                              # Khu vực Danh sách chờ, Đề xuất của tôi, Hộp thông báo
│   └── js/
│       ├── main.js                             # Polling GET /api/my-offers & thông báo, lắng nghe medbook:reload
│       ├── views/
│       │   ├── patient.js                      # UI đăng ký chờ, hủy chờ, chấp nhận/từ chối offer
│       │   └── staff.js                        # UI quản lý danh sách chờ, gán ưu tiên, theo dõi offer
│       └── ...
└── tests/
    ├── api.test.js                             # Giữ nguyên 14 ca kiểm thử cũ (100% xanh)
    └── waiting-list.test.js                    # [MỚI] Test tích hợp theo AC/SC, đồng thời & phân quyền
```

**Structure Decision**: Giữ nguyên cấu trúc single-project Node.js/Express + `public/` hiện có của `medbook/`, bổ sung module theo đúng 3 tầng `routes → services → repositories` và `offerEngine.js` chạy in-process.

---

## Complexity Tracking

> Không có vi phạm Constitution nào cần giải trình.
