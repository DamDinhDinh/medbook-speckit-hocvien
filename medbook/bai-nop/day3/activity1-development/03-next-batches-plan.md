# Lộ trình gom nhóm Coding Tasks tiếp theo — `001-waiting-list`

**Feature**: `001-waiting-list` | **Ngày**: 2026-12-03  
**Tham chiếu**: [02-task-breakdown.md](./02-task-breakdown.md), [plan.md](../../../specs/001-waiting-list/plan.md)

---

## 1. Hiện trạng đã hoàn thành

- **Đã xong**: **T01 + T05** (commits `262f7e0`, `a7da538`, `8a6c1be`, merged tại `9ce23ec`).
  - Migration 3 bảng mới (`waiting_list_entries`, `appointment_offers`, `notifications`), index ràng buộc và `resetData` trong `medbook/src/db/migrate.js`, `medbook/src/db/seed.js`.
  - Hàm chọn & xếp hạng ứng viên (`findBestCandidateForSlot`) trong `medbook/src/repositories/waitingListRepository.js`.
  - Unit test & integration test trong `medbook/tests/waitlistMigration.unit.test.js`, `medbook/tests/waitingListRepository.unit.test.js`, `medbook/tests/waitlist.test.js`.
- **Còn lại**: 13 tasks (`T02`, `T03`, `T04`, `T06`, `T07`, `T08`, `T09`, `T10`, `T11`, `T12`, `T13`, `T14`, `T15`).

---

## 2. Tiêu chí & cách chọn gom nhóm

1. **Sẵn sàng phụ thuộc (Dependency readiness)**: Lượt tiếp theo chỉ gom các task mà toàn bộ dependency đầu vào đã xong (hoặc nằm trong chính lượt đó).
2. **Độ liên quan & dùng chung file (Coupling & Shared files)**: Gom các task cùng tầng hoặc sửa chung file (`offerService.js`, `offers.routes.js`, `public/index.html`, luồng `slots`/`appointments`) để code mạch lạc, tránh sửa đi sửa lại một file qua nhiều lượt.
3. **Cân đối độ phức tạp & số lượng code**: Dựa trên quy mô hiện tại của `medbook/src/` (~26–100 LOC/file), mỗi lượt giữ ở mức **~400–650 LOC production** (+ ~250–450 LOC test), tối đa 1–2 task `High` trong một lượt.
4. **Cô lập rủi ro hồi quy**: Tách riêng phần thêm mới hoàn toàn (không chạm code cũ) ở Lượt 1, dồn phần sửa luồng đang chạy (`slotRepository.js`, `appointmentService.js`, `slotService.js`) vào Lượt 2 để kiểm soát hồi quy 14 test cũ (`tests/api.test.js`) tập trung một lần.
5. **Mốc kiểm thử đầu-cuối (Integration / E2E milestone)**:
   - Sau **Lượt 2**: hoàn chỉnh 100% Backend API → chạy được **API Integration Test** cho toàn bộ `US-01` → `US-05`, `US-07`.
   - Sau **Lượt 3**: hoàn chỉnh UI + test đồng thời → chạy được **Full E2E Test** (Frontend + API + PostgreSQL thật).

---

## 3. Kế hoạch 3 lượt implement tiếp theo

```mermaid
flowchart LR
  Done["Đã xong: T01 + T05"] --> B1["Lượt 1: T02 + T03 + T04 + T06\n(Nền nghiệp vụ & Phát hành Offer)"]
  B1 --> B2["Lượt 2: T07 + T08 + T09 + T10 + T11 + T12\n(Khóa Slot, Phản hồi Offer & Sweeper)"]
  B2 --> IT["Mốc: Backend API Integration Test"]
  B2 --> B3["Lượt 3: T13 + T14 + T15\n(UI Bệnh nhân/Nhân viên & Concurrency)"]
  B3 --> E2E["Mốc: Full E2E Test (UI + API + DB)"]
```

### Lượt 1 (Thực hiện tiếp theo): `T02 + T03 + T04 + T06`

**Coding task**
- **Task ID**: `T02 + T03 + T04 + T06`
- **Task name**: Nền nghiệp vụ & Phát hành Offer (Config/TZ, Notifications, Waiting List CRUD, Offer Engine)
- **Task objective**: Đọc/validate cấu hình môi trường & múi giờ `Asia/Ho_Chi_Minh` (`T02`); xây dựng repository/service/API thông báo in-app hỗ trợ `notify(client, ...)` trong transaction (`T03`); xây dựng CRUD & phân quyền danh sách chờ (`T04`); và triển khai `offerEngine.onSlotBecameAvailable(slotId)` phát hành đề xuất khi slot trống (`T06`).
- **Related User Story**: `US-01` (AC-01.1 → AC-01.4), `US-03` (AC-03.1 → AC-03.5), `US-04`, `US-05`, `US-07`

| Thuộc tính | Đánh giá |
| --- | --- |
| **Độ phức tạp** | **Medium–High** (`T02` Low, `T03` Low, `T04` Medium, `T06` High) |
| **Ước lượng code** | ~450–600 LOC production + ~250–350 LOC test |
| **File tác động** | Module config + `docker-compose.yml`; `notificationRepository.js`, `notificationService.js`, `notifications.routes.js`; `waitingListRepository.js` (mở rộng), `waitingListService.js`, `waitingList.routes.js`; `offerRepository.js`, `offerEngine.js`; gắn router vào `server.js` |

**Vì sao chọn làm Lượt 1**:
- Toàn bộ dependency đều đã mở khóa sau `T01 + T05`.
- Độ liên quan trực tiếp: `T06` (`offerEngine.js`) cần ngay cấu hình TTL/lead time/timezone từ `T02` và hàm `notify(client, ...)` trong transaction từ `T03`; `T04` mở rộng chính `waitingListRepository.js` (vừa tạo ở T05) để tạo dữ liệu chờ thật qua API.
- **Rủi ro hồi quy gần như bằng 0**: không sửa bất kỳ logic nào của `slotRepository.js`, `appointmentService.js`, `slotService.js`; 14 test cũ không bị ảnh hưởng.

---

### Lượt 2: `T07 + T08 + T09 + T10 + T11 + T12`

**Coding task**
- **Task ID**: `T07 + T08 + T09 + T10 + T11 + T12`
- **Task name**: Khóa Slot, Phản hồi Offer & Sweeper (Hoàn thiện Backend Flow)
- **Task objective**: Tạm giữ slot có offer `pending` khỏi đặt công khai (`T07`); bọc transaction `FOR UPDATE` cho `slotService.updateSlot` và gắn hook kích hoạt Offer Engine sau commit khi hủy lịch hoặc đổi trạng thái slot (`T08`); triển khai `acceptOffer` với khóa đồng thời & kiểm tra xung đột (`T09`), `declineOffer` & chuyển tiếp ứng viên khi hủy entry `offered` (`T10`), sweeper dọn offer hết hạn (`T11`), và API xem danh sách đề xuất `my-offers`/`offers` (`T12`).
- **Related User Story**: `US-02` (AC-02.1 → AC-02.5), `US-03` (AC-03.1, AC-03.3 → AC-03.5), `US-05`

| Thuộc tính | Đánh giá |
| --- | --- |
| **Độ phức tạp** | **High** (transaction + `FOR UPDATE`, `SKIP LOCKED`, sửa luồng cũ) |
| **Ước lượng code** | ~500–650 LOC production + ~350–450 LOC test |
| **File tác động** | `slotRepository.js`, `appointmentService.js`, `slotService.js`, `appointments.routes.js`, `doctors.routes.js` (luồng cũ); `offerService.js`, `offers.routes.js` (mới); `offerRepository.js`, `offerEngine.js`, `waitingList.routes.js`, `server.js` (mở rộng) |

**Vì sao gom vào Lượt 2**:
- `T09`, `T10`, `T12` dùng chung 2 file `offerService.js` và `offers.routes.js` — làm một lần tránh xung đột và trùng helper kiểm tra quyền/trạng thái.
- `T07` và `T08` cùng chạm vào luồng `slots` & `appointments` cũ; gom chung giúp chạy và rà soát hồi quy 14 test cũ (`tests/api.test.js`) tập trung trong một lượt.
- `T11` (Sweeper) tái sử dụng `offerRepository.js` và `offerEngine.js` vừa hoàn thiện ở Lượt 1.
- **Giá trị mốc**: Kết thúc Lượt 2 là xong toàn bộ Backend API, có thể chạy **Integration Test đầu-cuối (API E2E)** cho mọi luồng nghiệp vụ (`US-01` → `US-05`, `US-07`).

---

### Lượt 3: `T13 + T14 + T15`

**Coding task**
- **Task ID**: `T13 + T14 + T15`
- **Task name**: Giao diện Bệnh nhân/Nhân viên, Test đồng thời & Nghiệm thu E2E
- **Task objective**: Xây dựng giao diện bệnh nhân gồm form đăng ký chờ, danh sách chờ, thẻ đề xuất đếm ngược & hộp thông báo (`T13`); xây dựng giao diện nhân viên để quản lý danh sách chờ, gán ưu tiên & theo dõi offer (`T14`); bổ sung test đồng thời `Promise.all`, chạy lại 14 test cũ và lập bảng truy vết AC → test trong `03-testing-package.md` (`T15`).
- **Related User Story**: `US-01`, `US-02`, `US-03`, `US-04`, `US-05` (toàn bộ `AC-01.x` → `AC-03.x`)

| Thuộc tính | Đánh giá |
| --- | --- |
| **Độ phức tạp** | **Medium–High** (`T13`, `T14` Medium; `T15` High) |
| **Ước lượng code** | ~400–550 LOC frontend + ~250–350 LOC concurrency test & tài liệu truy vết |
| **File tác động** | `public/index.html`, `public/js/main.js`, `public/js/views/patient.js`, `public/js/views/staff.js`; `tests/waitlist.test.js`, `03-testing-package.md` |

**Vì sao gom vào Lượt 3**:
- `T13` và `T14` cùng chỉnh `public/index.html` và tiêu thụ toàn bộ API đã ổn định từ Lượt 2.
- `T15` viết các ca test đồng thời (`Promise.all`: 2 `accept`, `accept` đụng `bookAppointment`, sweeper đụng `accept`/`decline`, 2 kích hoạt cùng slot) và khóa bảng truy vết AC → test khi mọi luồng backend đã hoàn tất.
- **Giá trị mốc**: Sẵn sàng **Full E2E Test** (UI + API + PostgreSQL thật) và nghiệm thu toàn bộ `AC-01.x` → `AC-03.x`, `WL-BR-14`.

---

## 4. Lưu ý trước khi bắt đầu Lượt 1

- Đối chiếu lại 3 câu hỏi mở được ghi chú tại [02-task-breakdown.md](./02-task-breakdown.md#L226-L229) (`G-05` người nhận thông báo `staff`, giới hạn số yêu cầu chờ/bệnh nhân, ngưỡng từ chối/hết hạn liên tiếp) với [spec.md](../../../specs/001-waiting-list/spec.md) để đảm bảo các rule đã chốt được áp dụng đúng vào `T03`, `T04`, `T06`.
