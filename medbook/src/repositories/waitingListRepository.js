const { query } = require("../db/pool");

const DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";

// WL-BR-03/04/10: chọn tối đa 1 ứng viên phù hợp nhất cho slot. Chỉ đọc, không khóa.
// slots.date + start_time là giờ địa phương không kèm múi giờ -> quy đổi bằng `at time zone $3`.
// `client` tùy chọn để T06 gọi trong transaction của nó.
async function findBestCandidateForSlot(
  slotId,
  leadMinutes,
  { client, timezone = DEFAULT_TIMEZONE } = {},
) {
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
          and a.id is distinct from w.source_appointment_id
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
      and (w.source_appointment_id is null or exists (
        select 1 from appointments src
        join slots ss on ss.id = src.slot_id
        where src.id = w.source_appointment_id
          and src.status in ('booked', 'confirmed')
          and (s.date + s.start_time) < (ss.date + ss.start_time)
          and (ss.date + ss.start_time) at time zone $3 >= now() + coalesce(nullif(current_setting('medbook.reschedule_notice_minutes', true), ''), '120')::int * interval '1 minute'
      ))
      and not exists (
        select 1 from appointment_reschedules r
        where r.patient_id = w.patient_id and r.from_slot_id = s.id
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

function waitingListSelect(where = "", orderBy = "") {
  return `
    select
      w.id,
      w.patient_id as "patientId",
      p.name as "patientName",
      w.specialization_id as "specializationId",
      sp.name as specialization,
      w.doctor_id as "doctorId",
      d.name as "doctorName",
      w.preferred_type as "preferredType",
      to_char(w.desired_date_from, 'YYYY-MM-DD') as "desiredDateFrom",
      to_char(w.desired_date_to, 'YYYY-MM-DD') as "desiredDateTo",
      w.priority,
      w.priority_reason as "priorityReason",
      w.source_appointment_id as "sourceAppointmentId",
      w.status,
      w.created_at as "createdAt"
    from waiting_list_entries w
    join patients p on p.id = w.patient_id
    join specializations sp on sp.id = w.specialization_id
    left join doctors d on d.id = w.doctor_id
    ${where}
    ${orderBy}
  `;
}

async function findById(id, client = null) {
  const sql = waitingListSelect("where w.id = $1");
  const rows = client ? (await client.query(sql, [id])).rows : await query(sql, [id]);
  return rows[0] || null;
}

async function findByIdForUpdate(client, id) {
  const result = await client.query(
    `select
       id,
       patient_id as "patientId",
       specialization_id as "specializationId",
       doctor_id as "doctorId",
       preferred_type as "preferredType",
       priority,
       source_appointment_id as "sourceAppointmentId",
       status
     from waiting_list_entries
     where id = $1
     for update`,
    [id],
  );
  return result.rows[0] || null;
}

async function create({
  patientId,
  specializationId,
  doctorId = null,
  preferredType = "in_person",
  desiredDateFrom = null,
  desiredDateTo = null,
  priority = "normal",
  priorityReason = null,
  priorityUpdatedBy = null,
  createdByUserId,
  sourceAppointmentId = null,
}) {
  const rows = await query(
    `insert into waiting_list_entries (
       patient_id,
       specialization_id,
       doctor_id,
       preferred_type,
       desired_date_from,
       desired_date_to,
       priority,
       priority_reason,
       priority_updated_by,
       priority_updated_at,
       status,
       created_by_user_id,
       source_appointment_id
     )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::integer, case when $9::integer is not null then now() else null end, 'waiting', $10, $11)
     returning id`,
    [
      patientId,
      specializationId,
      doctorId,
      preferredType,
      desiredDateFrom,
      desiredDateTo,
      priority,
      priorityReason,
      priorityUpdatedBy,
      createdByUserId,
      sourceAppointmentId,
    ],
  );
  return findById(rows[0].id);
}

async function listByPatient(patientId) {
  return query(waitingListSelect("where w.patient_id = $1", "order by w.created_at desc, w.id desc"), [patientId]);
}

async function listForStaff({ specializationId, doctorId, priority, status } = {}) {
  const params = [];
  const filters = [];
  if (specializationId) {
    params.push(specializationId);
    filters.push(`w.specialization_id = $${params.length}`);
  }
  if (doctorId) {
    params.push(doctorId);
    filters.push(`w.doctor_id = $${params.length}`);
  }
  if (priority) {
    params.push(priority);
    filters.push(`w.priority = $${params.length}`);
  }
  if (status) {
    params.push(status);
    filters.push(`w.status = $${params.length}`);
  }
  const where = filters.length ? `where ${filters.join(" and ")}` : "";
  const orderBy = `order by
    case w.priority when 'urgent' then 1 when 'high' then 2 else 3 end asc,
    w.created_at asc,
    w.id asc`;
  return query(waitingListSelect(where, orderBy), params);
}

async function updatePriority(id, { priority, priorityReason = null, updatedBy }) {
  const rows = await query(
    `update waiting_list_entries
     set
       priority = $2,
       priority_reason = $3,
       priority_updated_by = $4,
       priority_updated_at = now(),
       updated_at = now()
     where id = $1 and status in ('waiting', 'offered')
     returning id`,
    [id, priority, priorityReason, updatedBy],
  );
  return rows[0] ? findById(rows[0].id) : null;
}

async function findActiveBySourceAppointment(appointmentId, client = null) {
  const sql = waitingListSelect("where w.source_appointment_id = $1 and w.status in ('waiting', 'offered')");
  const rows = client ? (await client.query(sql, [appointmentId])).rows : await query(sql, [appointmentId]);
  return rows[0] || null;
}

async function updateStatusConditional(client, id, expectedStatuses, nextStatus) {
  const statuses = Array.isArray(expectedStatuses) ? expectedStatuses : [expectedStatuses];
  const result = await client.query(
    `update waiting_list_entries
     set status = $2, updated_at = now()
     where id = $1 and status = any($3::varchar[])
     returning id, status`,
    [id, nextStatus, statuses],
  );
  return result.rows[0] || null;
}

module.exports = {
  findBestCandidateForSlot,
  findById,
  findByIdForUpdate,
  findActiveBySourceAppointment,
  create,
  listByPatient,
  listForStaff,
  updatePriority,
  updateStatusConditional,
};
