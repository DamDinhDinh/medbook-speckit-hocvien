const { query } = require("../db/pool");

async function create(client, { slotId, waitingEntryId, patientId, ttlMinutes }) {
  const result = await client.query(
    `insert into appointment_offers (slot_id, waiting_entry_id, patient_id, status, expires_at)
     values ($1, $2, $3, 'pending', now() + $4 * interval '1 minute')
     returning
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       status,
       expires_at as "expiresAt",
       created_at as "createdAt"`,
    [slotId, waitingEntryId, patientId, ttlMinutes],
  );
  return result.rows[0];
}

async function findPendingBySlotForUpdate(client, slotId) {
  const result = await client.query(
    `select
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       status,
       expires_at as "expiresAt"
     from appointment_offers
     where slot_id = $1 and status = 'pending'
     for update`,
    [slotId],
  );
  return result.rows[0] || null;
}

async function findSlotDispatchContext(client, slotId, leadMinutes, timezone = "Asia/Ho_Chi_Minh") {
  const result = await client.query(
    `select
       s.id,
       s.status,
       d.name as "doctorName",
       sp.name as specialization,
       to_char(s.date, 'YYYY-MM-DD') as date,
       to_char(s.start_time, 'HH24:MI') as "startTime",
       to_char(s.end_time, 'HH24:MI') as "endTime",
       ((s.date + s.start_time) at time zone $3 >= now() + $2 * interval '1 minute') as "hasEnoughLeadTime"
     from slots s
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     where s.id = $1`,
    [slotId, leadMinutes, timezone],
  );
  return result.rows[0] || null;
}

async function hasTriedOffersForSlot(client, slotId) {
  const result = await client.query(
    `select exists (
       select 1 from appointment_offers
       where slot_id = $1 and status in ('declined', 'expired')
     ) as "hasTried"`,
    [slotId],
  );
  return Boolean(result.rows[0]?.hasTried);
}

async function findPendingByWaitingEntryIdForUpdate(client, waitingEntryId) {
  const result = await client.query(
    `select
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       status
     from appointment_offers
     where waiting_entry_id = $1 and status = 'pending'
     for update`,
    [waitingEntryId],
  );
  return result.rows[0] || null;
}

async function revokePendingByWaitingEntryId(client, waitingEntryId) {
  const result = await client.query(
    `update appointment_offers
     set status = 'revoked', responded_at = now()
     where waiting_entry_id = $1 and status = 'pending'
     returning
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       status,
       responded_at as "respondedAt"`,
    [waitingEntryId],
  );
  return result.rows[0] || null;
}

async function hasPendingBySlot(client, slotId) {
  const result = await client.query(
    `select exists (
       select 1 from appointment_offers
       where slot_id = $1 and status = 'pending'
     ) as "hasPending"`,
    [slotId],
  );
  return Boolean(result.rows[0]?.hasPending);
}

async function findByIdForUpdate(client, offerId) {
  const result = await client.query(
    `select
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       appointment_id as "appointmentId",
       status,
       expires_at as "expiresAt",
       (expires_at > now()) as "isNotExpired"
     from appointment_offers
     where id = $1
     for update`,
    [offerId],
  );
  return result.rows[0] || null;
}

async function hasPatientScheduleConflict(client, { patientId, slotId, excludeOfferId }) {
  const result = await client.query(
    `select (
       exists (
         select 1
         from appointments a
         join slots s1 on s1.id = $2
         join slots s2 on s2.id = a.slot_id
         where a.patient_id = $1
           and a.status in ('booked', 'confirmed')
           and s2.date = s1.date
           and s2.start_time < s1.end_time
           and s2.end_time > s1.start_time
       )
       or exists (
         select 1
         from appointment_offers o
         join slots s1 on s1.id = $2
         join slots s3 on s3.id = o.slot_id
         where o.patient_id = $1
           and o.id <> $3
           and o.status = 'pending'
           and o.expires_at > now()
           and s3.date = s1.date
           and s3.start_time < s1.end_time
           and s3.end_time > s1.start_time
       )
     ) as "hasConflict"`,
    [patientId, slotId, excludeOfferId],
  );
  return Boolean(result.rows[0]?.hasConflict);
}

async function markAccepted(client, offerId, appointmentId) {
  const result = await client.query(
    `update appointment_offers
     set status = 'accepted', appointment_id = $2, responded_at = now()
     where id = $1 and status = 'pending'
     returning id, status, appointment_id as "appointmentId"`,
    [offerId, appointmentId],
  );
  return result.rows[0] || null;
}

async function markDeclinedConditional(client, offerId) {
  const result = await client.query(
    `update appointment_offers
     set status = 'declined', responded_at = now()
     where id = $1 and status = 'pending' and expires_at > now()
     returning id, slot_id as "slotId", waiting_entry_id as "waitingEntryId", patient_id as "patientId", status`,
    [offerId],
  );
  return result.rows[0] || null;
}

async function markDeclinedById(client, offerId) {
  const result = await client.query(
    `update appointment_offers
     set status = 'declined', responded_at = now()
     where id = $1 and status = 'pending'
     returning id, slot_id as "slotId", waiting_entry_id as "waitingEntryId", status`,
    [offerId],
  );
  return result.rows[0] || null;
}

async function markRevoked(client, offerId) {
  const result = await client.query(
    `update appointment_offers
     set status = 'revoked', responded_at = now()
     where id = $1 and status = 'pending'
     returning id, slot_id as "slotId", waiting_entry_id as "waitingEntryId", patient_id as "patientId", status`,
    [offerId],
  );
  return result.rows[0] || null;
}

async function markExpired(client, offerId) {
  const result = await client.query(
    `update appointment_offers
     set status = 'expired', responded_at = now()
     where id = $1 and status = 'pending'
     returning id, slot_id as "slotId", waiting_entry_id as "waitingEntryId", patient_id as "patientId", status`,
    [offerId],
  );
  return result.rows[0] || null;
}

async function listExpiredPendingIds(limit = 50) {
  const rows = await query(
    `select id
     from appointment_offers
     where status = 'pending' and expires_at <= now()
     order by expires_at asc, id asc
     limit $1`,
    [limit],
  );
  return rows.map((row) => row.id);
}

async function findExpiredPendingByIdForUpdateSkipLocked(client, offerId) {
  const result = await client.query(
    `select
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       status,
       expires_at as "expiresAt"
     from appointment_offers
     where id = $1 and status = 'pending' and expires_at <= now()
     for update skip locked`,
    [offerId],
  );
  return result.rows[0] || null;
}

async function findExpiredPendingForUpdateSkipLocked(client, limit = 50) {
  const result = await client.query(
    `select
       id,
       slot_id as "slotId",
       waiting_entry_id as "waitingEntryId",
       patient_id as "patientId",
       status,
       expires_at as "expiresAt"
     from appointment_offers
     where status = 'pending' and expires_at <= now()
     order by expires_at asc, id asc
     limit $1
     for update skip locked`,
    [limit],
  );
  return result.rows;
}

async function listByPatient({ patientId, status }) {
  const params = [patientId];
  const filters = ["o.patient_id = $1"];
  if (status) {
    params.push(status);
    filters.push(`o.status = $${params.length}`);
  }
  return query(
    `select
       o.id,
       o.slot_id as "slotId",
       o.waiting_entry_id as "waitingEntryId",
       o.patient_id as "patientId",
       o.status,
       o.expires_at as "expiresAt",
       o.responded_at as "respondedAt",
       o.created_at as "createdAt",
       s.doctor_id as "doctorId",
       d.name as "doctorName",
       sp.name as specialization,
       d.room,
       to_char(s.date, 'YYYY-MM-DD') as date,
       to_char(s.start_time, 'HH24:MI') as "startTime",
       to_char(s.end_time, 'HH24:MI') as "endTime",
       w.preferred_type as "preferredType"
     from appointment_offers o
     join slots s on s.id = o.slot_id
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     join waiting_list_entries w on w.id = o.waiting_entry_id
     where ${filters.join(" and ")}
     order by o.created_at desc, o.id desc`,
    params,
  );
}

async function listForStaff({ status, slotId }) {
  const params = [];
  const filters = [];
  if (status) {
    params.push(status);
    filters.push(`o.status = $${params.length}`);
  }
  if (slotId) {
    params.push(slotId);
    filters.push(`o.slot_id = $${params.length}`);
  }
  const where = filters.length ? `where ${filters.join(" and ")}` : "";
  return query(
    `select
       o.id,
       o.slot_id as "slotId",
       o.waiting_entry_id as "waitingEntryId",
       o.patient_id as "patientId",
       p.name as "patientName",
       o.appointment_id as "appointmentId",
       o.status,
       o.expires_at as "expiresAt",
       o.responded_at as "respondedAt",
       o.created_at as "createdAt",
       s.doctor_id as "doctorId",
       d.name as "doctorName",
       sp.name as specialization,
       d.room,
       to_char(s.date, 'YYYY-MM-DD') as date,
       to_char(s.start_time, 'HH24:MI') as "startTime",
       to_char(s.end_time, 'HH24:MI') as "endTime",
       w.preferred_type as "preferredType",
       w.priority
     from appointment_offers o
     join patients p on p.id = o.patient_id
     join slots s on s.id = o.slot_id
     join doctors d on d.id = s.doctor_id
     join specializations sp on sp.id = d.specialization_id
     join waiting_list_entries w on w.id = o.waiting_entry_id
     ${where}
     order by o.created_at desc, o.id desc`,
    params,
  );
}

module.exports = {
  create,
  findPendingBySlotForUpdate,
  findPendingByWaitingEntryIdForUpdate,
  findSlotDispatchContext,
  hasTriedOffersForSlot,
  revokePendingByWaitingEntryId,
  hasPendingBySlot,
  findByIdForUpdate,
  hasPatientScheduleConflict,
  markAccepted,
  markDeclinedConditional,
  markDeclinedById,
  markRevoked,
  markExpired,
  listExpiredPendingIds,
  findExpiredPendingByIdForUpdateSkipLocked,
  findExpiredPendingForUpdateSkipLocked,
  listByPatient,
  listForStaff,
};
