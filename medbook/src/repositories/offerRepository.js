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

module.exports = {
  create,
  findPendingBySlotForUpdate,
  findPendingByWaitingEntryIdForUpdate,
  findSlotDispatchContext,
  hasTriedOffersForSlot,
  revokePendingByWaitingEntryId,
};
