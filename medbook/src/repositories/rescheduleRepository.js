const { query } = require("../db/pool");

async function lockPatient(client, patientId) {
  await client.query("select id from patients where id = $1 for update", [patientId]);
}

async function findAppointment(appointmentId) {
  const rows = await query(
    `select a.id, a.patient_id as "patientId", a.slot_id as "slotId", a.status, a.type,
            s.doctor_id as "doctorId", d.specialization_id as "specializationId"
     from appointments a
     join slots s on s.id = a.slot_id
     join doctors d on d.id = s.doctor_id
     where a.id = $1`,
    [appointmentId],
  );
  return rows[0] || null;
}

// Trả về các sự kiện thời gian; service quyết định luật.
async function describeSlot(client, slotId, { leadMinutes, noticeMinutes, timezone }) {
  const result = await client.query(
    `select s.id, s.status, d.specialization_id as "specializationId",
            d.name as "doctorName", sp.name as specialization,
            to_char(s.date, 'DD/MM/YYYY') || ' ' || to_char(s.start_time, 'HH24:MI') as label,
            ((s.date + s.start_time) at time zone $4 >= now() + $2 * interval '1 minute') as "hasEnoughLeadTime",
            ((s.date + s.start_time) at time zone $4 >= now() + $3 * interval '1 minute') as "hasEnoughNotice"
     from slots s
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     where s.id = $1`,
    [slotId, leadMinutes, noticeMinutes, timezone],
  );
  return result.rows[0] || null;
}

async function checkSwapTiming(client, { fromSlotId, toSlotId, noticeMinutes, timezone }) {
  const result = await client.query(
    `select ((t.date + t.start_time) < (f.date + f.start_time)) as "isEarlier",
            ((f.date + f.start_time) at time zone $4 >= now() + $3 * interval '1 minute') as "hasEnoughNotice"
     from slots f, slots t
     where f.id = $1 and t.id = $2`,
    [fromSlotId, toSlotId, noticeMinutes, timezone],
  );
  return result.rows[0] || null;
}

async function listOptions({ appointmentId, patientId, specializationId, currentSlotId, leadMinutes, timezone }) {
  return query(
    `select s.id, d.name as "doctorName", d.room,
            to_char(s.date, 'YYYY-MM-DD') as date,
            to_char(s.start_time, 'HH24:MI') as "startTime",
            to_char(s.end_time, 'HH24:MI') as "endTime"
     from slots s
     join doctors d on d.id = s.doctor_id
     where d.specialization_id = $3
       and s.id <> $4
       and s.status = 'available'
       and (s.date + s.start_time) at time zone $6 >= now() + $5 * interval '1 minute'
       and not exists (
         select 1 from appointment_offers o
         left join waiting_list_entries w on w.id = o.waiting_entry_id
         where o.status = 'pending' and o.slot_id = s.id and w.source_appointment_id is distinct from $1
       )
       and not exists (
         select 1 from appointments a join slots x on x.id = a.slot_id
         where a.patient_id = $2 and a.id <> $1 and a.status in ('booked', 'confirmed')
           and x.date = s.date and x.start_time < s.end_time and x.end_time > s.start_time
       )
       and not exists (
         select 1 from appointment_offers o
         join slots x on x.id = o.slot_id
         join waiting_list_entries w on w.id = o.waiting_entry_id
         where o.patient_id = $2 and o.status = 'pending' and o.expires_at > now()
           and w.source_appointment_id is distinct from $1
           and x.date = s.date and x.start_time < s.end_time and x.end_time > s.start_time
       )
     order by s.date, s.start_time, s.id`,
    [appointmentId, patientId, specializationId, currentSlotId, leadMinutes, timezone],
  );
}

// Số lần bệnh nhân tự đổi trong chuỗi chứa lịch này.
async function countManualByPatient(client, appointmentId) {
  const result = await client.query(
    `select count(*)::int as count
     from appointment_reschedules r
     join users u on u.id = r.actor_user_id
     where r.kind = 'manual' and u.role = 'patient'
       and r.root_appointment_id = coalesce(
         (select root_appointment_id from appointment_reschedules where to_appointment_id = $1 limit 1), $1)`,
    [appointmentId],
  );
  return result.rows[0].count;
}

async function create(client, { patientId, fromAppointmentId, toAppointmentId, fromSlotId, toSlotId, kind, actorUserId, reason = null }) {
  await client.query(
    `insert into appointment_reschedules
       (patient_id, root_appointment_id, from_appointment_id, to_appointment_id, from_slot_id, to_slot_id, kind, actor_user_id, reason)
     values ($1,
       coalesce((select root_appointment_id from appointment_reschedules where to_appointment_id = $2 limit 1), $2),
       $2, $3, $4, $5, $6, $7, $8)`,
    [patientId, fromAppointmentId, toAppointmentId, fromSlotId, toSlotId, kind, actorUserId, reason],
  );
}

async function list({ patientId = null } = {}) {
  return query(
    `select r.id, r.patient_id as "patientId", p.name as "patientName", r.kind, r.reason,
            u.name as "actorName",
            r.from_appointment_id as "fromAppointmentId", r.to_appointment_id as "toAppointmentId",
            to_char(f.date, 'YYYY-MM-DD') || ' ' || to_char(f.start_time, 'HH24:MI') as "from",
            to_char(t.date, 'YYYY-MM-DD') || ' ' || to_char(t.start_time, 'HH24:MI') as "to",
            r.created_at as "createdAt"
     from appointment_reschedules r
     join patients p on p.id = r.patient_id
     join users u on u.id = r.actor_user_id
     join slots f on f.id = r.from_slot_id
     join slots t on t.id = r.to_slot_id
     where ($1::int is null or r.patient_id = $1)
     order by r.id desc`,
    [patientId],
  );
}

module.exports = {
  lockPatient,
  findAppointment,
  describeSlot,
  checkSwapTiming,
  listOptions,
  countManualByPatient,
  create,
  list,
};
