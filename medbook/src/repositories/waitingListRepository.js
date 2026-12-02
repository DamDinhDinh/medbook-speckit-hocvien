const { query } = require("../db/pool");

const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

// WL-BR-03/04/10: chọn tối đa 1 ứng viên phù hợp nhất cho slot. Chỉ đọc, không khóa.
// slots.date + start_time là giờ địa phương không kèm múi giờ -> quy đổi bằng `at time zone $3`.
// `client` tùy chọn để T06 gọi trong transaction của nó.
async function findBestCandidateForSlot(slotId, leadMinutes, { client, timezone = DEFAULT_TIMEZONE } = {}) {
  // null/undefined làm điều kiện lead time thành NULL (luôn rỗng, im lặng); số âm cho phép slot đã qua giờ.
  if (!Number.isInteger(leadMinutes) || leadMinutes < 0) {
    throw new TypeError(`leadMinutes phải là số nguyên >= 0, nhận: ${leadMinutes}`);
  }
  const sql = `
    select
      w.id,
      w.patient_id as "patientId",
      w.preferred_type as "preferredType"
    from slots s
    join doctors d on d.id = s.doctor_id
    join waiting_list_entries w on w.specialization_id = d.specialization_id
    where s.id = $1
      and (s.date + s.start_time) at time zone $3 >= now() + $2 * interval '1 minute'
      and w.status = 'waiting'
      and (w.doctor_id is null or w.doctor_id = s.doctor_id)
      and (w.desired_date_from is null or s.date >= w.desired_date_from)
      and (w.desired_date_to is null or s.date <= w.desired_date_to)
      and not exists (
        select 1 from appointment_offers o
        where o.slot_id = s.id
          and o.patient_id = w.patient_id
          and o.status in ('declined', 'expired')
      )
      and not exists (
        select 1 from appointments a
        join slots s2 on s2.id = a.slot_id
        where a.patient_id = w.patient_id
          and a.status in ('booked', 'confirmed')
          and s2.date = s.date
          and s2.start_time < s.end_time
          and s2.end_time > s.start_time
      )
      and not exists (
        select 1 from appointment_offers o
        join slots s3 on s3.id = o.slot_id
        where o.patient_id = w.patient_id
          and o.status = 'pending'
          and o.expires_at > now()
          and s3.date = s.date
          and s3.start_time < s.end_time
          and s3.end_time > s.start_time
      )
    order by
      case w.priority when 'urgent' then 1 when 'high' then 2 else 3 end asc,
      w.created_at asc,
      w.id asc
    limit 1
  `;
  const params = [slotId, leadMinutes, timezone];
  const rows = client ? (await client.query(sql, params)).rows : await query(sql, params);
  return rows[0] || null;
}

module.exports = { findBestCandidateForSlot };
