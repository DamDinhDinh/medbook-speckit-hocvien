# Data Model: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature**: `001-waiting-list` | **Date**: 2026-11-26 | **Database**: PostgreSQL 16 (SQL thuần)

---

## 1. Tổng quan thực thể và quan hệ

Tính năng bổ sung **3 bảng độc lập** vào schema hiện có (`src/db/migrate.js`) và **không sửa đổi** cấu trúc cột hay `CHECK` constraint của 6 bảng hiện có (`patients`, `users`, `specializations`, `doctors`, `slots`, `appointments`).

```text
specializations (1) ◄──── (N) waiting_list_entries (N) ────► (1) patients
doctors         (1) ◄──── (0..N) waiting_list_entries
                                      │ (1)
                                      ▼ (N)
slots           (1) ◄──── (N) appointment_offers (N) ────► (1) patients
                                      │ (0..1)
                                      ▼ (1)
                                 appointments (tạo mới khi accepted)

users           (1) ◄──── (N) notifications
```

---

## 2. Chi tiết các thực thể mới

### 2.1. `WaitingListEntry` (`waiting_list_entries`)

Đại diện cho một yêu cầu chờ khám của bệnh nhân theo chuyên khoa (hoặc bác sĩ cụ thể).

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `serial` | `primary key` | Mã yêu cầu danh sách chờ |
| `patient_id` | `integer` | `not null references patients(id)` | Bệnh nhân đăng ký chờ |
| `specialization_id` | `integer` | `not null references specializations(id)` | Chuyên khoa mong muốn |
| `doctor_id` | `integer` | `null references doctors(id)` | Bác sĩ cụ thể (tùy chọn; `null` = bất kỳ bác sĩ thuộc chuyên khoa) |
| `preferred_type` | `varchar(20)` | `not null default 'in_person' check (preferred_type in ('in_person', 'online'))` | Hình thức khám mong muốn |
| `desired_date_from` | `date` | `null` | Ngày bắt đầu khoảng mong muốn (tùy chọn) |
| `desired_date_to` | `date` | `null` | Ngày kết thúc khoảng mong muốn (tùy chọn) |
| `priority` | `varchar(20)` | `not null default 'normal' check (priority in ('urgent', 'high', 'normal'))` | Mức ưu tiên y tế (`WL-BR-02`) |
| `priority_reason` | `text` | `null` | Lý do gán/điều chỉnh mức ưu tiên (nhân viên nhập) |
| `priority_updated_by` | `integer` | `null references users(id)` | Nhân viên cập nhật mức ưu tiên gần nhất |
| `priority_updated_at` | `timestamptz` | `null` | Thời điểm cập nhật mức ưu tiên gần nhất |
| `status` | `varchar(20)` | `not null default 'waiting' check (status in ('waiting', 'offered', 'fulfilled', 'cancelled', 'expired'))` | Trạng thái yêu cầu chờ |
| `created_by_user_id` | `integer` | `not null references users(id)` | Tài khoản tạo yêu cầu (bệnh nhân hoặc nhân viên tạo hộ) |
| `created_at` | `timestamptz` | `not null default now()` | Thời điểm vào danh sách chờ (dùng để xếp hạng) |
| `updated_at` | `timestamptz` | `not null default now()` | Thời điểm cập nhật gần nhất |

**Ràng buộc & Chỉ mục**:
- `CHECK (desired_date_from is null or desired_date_to is null or desired_date_from <= desired_date_to)`
- **Partial `UNIQUE INDEX` chống trùng yêu cầu chờ đang hoạt động** (1 bệnh nhân không tạo nhiều yêu cầu đang mở `waiting`/`offered` cho cùng cặp `(specialization_id, coalesce(doctor_id, 0))`):
  ```sql
  create unique index if not exists one_active_waiting_entry_per_patient_target
    on waiting_list_entries (patient_id, specialization_id, coalesce(doctor_id, 0))
    where status in ('waiting', 'offered');
  ```
- Index phục vụ xếp hạng chọn ứng viên:
  ```sql
  create index if not exists idx_waiting_list_matching
    on waiting_list_entries (specialization_id, status, created_at, id);
  ```

**Quy tắc chuyển trạng thái (`WaitingListEntry.status`)**:
- `waiting` → `offered`: Khi Offer Engine gửi một `AppointmentOffer` cho yêu cầu này.
- `offered` → `fulfilled`: Khi bệnh nhân **Chấp nhận** đề xuất thành công.
- `offered` → `waiting`: Khi bệnh nhân **Từ chối** hoặc đề xuất **Hết hạn** / **Bị thu hồi** (yêu cầu giữ nguyên `created_at` ban đầu để xét cho các slot khác).
- `waiting` / `offered` → `cancelled`: Khi bệnh nhân tự hủy hoặc nhân viên hủy yêu cầu chờ (nếu đang `offered`, đề xuất `pending` tương ứng bị thu hồi/chuyển tiếp).

---

### 2.2. `AppointmentOffer` (`appointment_offers`)

Entity **độc lập** (tương ứng khái niệm `SlotOffer` trong `spec.md`), đại diện cho một đề xuất khung giờ gửi tới một bệnh nhân từ danh sách chờ. **Không phải** là một trạng thái của `appointments`.

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `serial` | `primary key` | Mã đề xuất |
| `slot_id` | `integer` | `not null references slots(id)` | Khung giờ được đề xuất |
| `waiting_entry_id` | `integer` | `not null references waiting_list_entries(id)` | Yêu cầu chờ được chọn |
| `patient_id` | `integer` | `not null references patients(id)` | Bệnh nhân nhận đề xuất |
| `appointment_id` | `integer` | `null references appointments(id)` | Lịch hẹn được tạo khi `status = 'accepted'` |
| `status` | `varchar(20)` | `not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired', 'revoked'))` | Trạng thái đề xuất |
| `expires_at` | `timestamptz` | `not null` | Thời điểm hết hạn phản hồi (`now() + OFFER_TTL_MINUTES`) |
| `responded_at` | `timestamptz` | `null` | Thời điểm bệnh nhân chấp nhận/từ chối hoặc hệ thống đóng |
| `created_at` | `timestamptz` | `not null default now()` | Thời điểm phát hành đề xuất |

**Ràng buộc & Chỉ mục (Phòng thủ đồng thời theo Constitution V)**:
- **Tối đa 1 đề xuất `pending` trên cùng 1 slot tại mọi thời điểm**:
  ```sql
  create unique index if not exists one_pending_offer_per_slot
    on appointment_offers (slot_id)
    where status = 'pending';
  ```
- **Chống đề xuất lặp lại cho cùng bệnh nhân trên cùng slot sau khi đã từ chối/hết hạn** (kết hợp truy vấn lọc ở repository):
  ```sql
  create index if not exists idx_appointment_offers_slot_patient
    on appointment_offers (slot_id, patient_id, status);
  ```
- **Index cho Sweeper quét offer hết hạn**:
  ```sql
  create index if not exists idx_appointment_offers_pending_expires
    on appointment_offers (expires_at)
    where status = 'pending';
  ```
- **Index cho `GET /api/my-offers`**:
  ```sql
  create index if not exists idx_appointment_offers_patient_status
    on appointment_offers (patient_id, status, expires_at);
  ```

**Quy tắc chuyển trạng thái (`AppointmentOffer.status`)**:
- Khởi tạo ở `pending` với `expires_at = now() + interval '<X> minutes'`.
- `pending` → `accepted`: Bệnh nhân sở hữu bấm Chấp nhận khi `expires_at > now()`, slot đang `available`, không trùng lịch; tạo bản ghi `appointments` (`booked`) và cập nhật `appointment_id`, `slots.status = 'booked'`.
- `pending` → `declined`: Bệnh nhân sở hữu bấm Từ chối; cập nhật `responded_at = now()`, trả `waiting_list_entries.status = 'waiting'`, kích hoạt Offer Engine chọn người kế tiếp.
- `pending` → `expired`: Sweeper quét khi `expires_at <= now()`; cập nhật `responded_at = now()`, trả `waiting_list_entries.status = 'waiting'`, thông báo hết hạn cho bệnh nhân, kích hoạt Offer Engine chọn người kế tiếp.
- `pending` → `revoked`: Nhân viên chặn slot (`PUT /api/slots/:id` thành `booked`) hoặc hủy yêu cầu chờ trong lúc offer đang `pending`; thông báo cho bệnh nhân.

---

### 2.3. `Notification` (`notifications`)

Lưu thông báo trong ứng dụng cho cả bệnh nhân và nhân viên.

| Cột | Kiểu PostgreSQL | Ràng buộc | Mô tả |
| --- | --- | --- | --- |
| `id` | `serial` | `primary key` | Mã thông báo |
| `user_id` | `integer` | `not null references users(id)` | Người nhận thông báo (patient user hoặc staff user) |
| `event_type` | `varchar(50)` | `not null` | Mã sự kiện: `offer_created`, `offer_accepted`, `offer_expired`, `offer_revoked`, `waitlist_slot_filled`, `waitlist_no_candidate`, `waitlist_empty` |
| `title` | `varchar(200)` | `not null` | Tiêu đề ngắn gọn tiếng Việt |
| `message` | `text` | `not null` | Nội dung tiếng Việt đầy đủ thông tin bác sĩ/chuyên khoa/ngày giờ/hạn |
| `related_entity_type` | `varchar(30)` | `null` | `'offer'`, `'slot'`, `'appointment'`, `'waiting_entry'` |
| `related_entity_id` | `integer` | `null` | ID thực thể liên quan |
| `is_read` | `boolean` | `not null default false` | Đã đọc hay chưa |
| `read_at` | `timestamptz` | `null` | Thời điểm đánh dấu đã đọc |
| `created_at` | `timestamptz` | `not null default now()` | Thời điểm tạo |

**Chỉ mục**:
```sql
create index if not exists idx_notifications_user_created
  on notifications (user_id, is_read, created_at desc);
```

---

## 3. Tác động lên các bảng hiện có

- **`patients`, `users`, `specializations`, `doctors`**: Không thay đổi.
- **`appointments`**: Không thay đổi cấu trúc hay trạng thái (`booked`, `confirmed`, `cancelled`). Lịch hẹn tạo ra từ việc chấp nhận `AppointmentOffer` là một dòng `appointments` chuẩn (`status = 'booked'`, `type = waiting_entry.preferred_type`), chịu sự bảo vệ của `one_active_appointment_per_slot` hiện có.
- **`slots`**: Không thay đổi cấu trúc hay `CHECK (status in ('available', 'booked'))`. Trong thời gian một slot có `appointment_offers.status = 'pending'`, `slots.status` vẫn là `'available'` nhưng được bảo vệ ở tầng truy vấn công khai (`listAvailable`, `listAvailableByDoctor`) và giao dịch đặt lịch trực tiếp (`bookAppointment` kiểm tra trong `FOR UPDATE` trước khi cho phép đặt).

---

## 4. Xếp hạng ứng viên và kiểm tra hợp lệ (Validation Rules)

1. **Điều kiện kích hoạt (`WL-BR-03`)**:
   - Chỉ kích hoạt khi slot chuyển về `available` do hủy lịch hoặc nhân viên mở lại slot.
   - Điều kiện thời gian: `(s.date + s.start_time) >= now() + interval '<OFFER_MIN_LEAD_MINUTES> minutes'` (mặc định 30 phút).
2. **Điều kiện khớp ứng viên (`WL-BR-04`)**:
   - `w.status = 'waiting'`
   - `w.specialization_id = d.specialization_id`
   - `(w.doctor_id is null or w.doctor_id = s.doctor_id)`
   - `(w.desired_date_from is null or s.date >= w.desired_date_from)` và `(w.desired_date_to is null or s.date <= w.desired_date_to)`
   - Bệnh nhân chưa từng có `appointment_offers` với `slot_id = s.id` ở trạng thái `declined` hoặc `expired`.
   - Không có xung đột lịch (`WL-BR-10`): không tồn tại `appointments` (`status in ('booked', 'confirmed')`) hoặc `appointment_offers` (`status = 'pending' and expires_at > now()`) của cùng `patient_id` trên slot có cùng `date` và giao khoảng thời gian (`start_time < target.end_time AND end_time > target.start_time`).
3. **Thứ tự xếp hạng (`WL-BR-04`)**:
   ```sql
   order by
     case w.priority
       when 'urgent' then 1
       when 'high' then 2
       else 3
     end asc,
     w.created_at asc,
     w.id asc
   limit 1
   ```
