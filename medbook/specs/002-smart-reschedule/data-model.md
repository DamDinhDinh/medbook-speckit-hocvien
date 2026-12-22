# Data model (chỉ thêm)

- `waiting_list_entries.source_appointment_id` → `appointments(id)`, null = yêu cầu chờ thường.
- `one_active_earlier_request_per_appointment`: unique `(source_appointment_id)` khi `status in ('waiting','offered')`.
- `appointment_reschedules(id, patient_id, root_appointment_id, from_appointment_id, to_appointment_id, from_slot_id, to_slot_id, kind 'manual'|'waitlist', actor_user_id, reason, created_at)`.
  - `root_appointment_id`: lịch đầu tiên của chuỗi, dùng đếm RS-BR-07.
