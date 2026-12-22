// 002-smart-reschedule. Thứ tự khóa: patient -> offer -> appointment -> slot (id tăng dần) -> waiting entry.
const config = require("../config/env");
const policy = require("../config/reschedulePolicy");
const { getClient } = require("../db/pool");
const rescheduleRepository = require("../repositories/rescheduleRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const slotRepository = require("../repositories/slotRepository");
const offerRepository = require("../repositories/offerRepository");
const waitingListRepository = require("../repositories/waitingListRepository");
const notificationRepository = require("../repositories/notificationRepository");
const userRepository = require("../repositories/userRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

const ACTIVE = new Set(["booked", "confirmed"]);
const TYPES = new Set(["in_person", "online"]);
const MAX_ID = 2147483647; // giới hạn integer của PostgreSQL
const RETRY = "Dữ liệu vừa thay đổi, vui lòng thử lại";

function parseId(value, label) {
  const id = toInt(value);
  if (!id || id <= 0 || id > MAX_ID || String(id) !== String(value).trim()) throw httpError(400, `${label} không hợp lệ`);
  return id;
}

// RS-BR-01, RS-BR-02
async function loadOwnedActiveAppointment(appointmentId, user) {
  const id = parseId(appointmentId, "Mã lịch hẹn");
  const appointment = await rescheduleRepository.findAppointment(id);
  if (!appointment) throw httpError(404, "Không tìm thấy lịch hẹn");
  if (user.role === "patient" && appointment.patientId !== user.patientId) {
    throw httpError(403, "Không đủ quyền");
  }
  if (!ACTIVE.has(appointment.status)) throw httpError(409, "Lịch hẹn đã bị hủy, không thể đổi");
  return appointment;
}

async function inTransaction(work) {
  const client = await getClient();
  let committed = false;
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    committed = true;
    return result;
  } catch (error) {
    if (!committed) await client.query("rollback");
    if (error.code === "23505" || error.code === "40P01") throw httpError(409, RETRY);
    throw error;
  } finally {
    client.release();
  }
}

// Trong transaction: đóng yêu cầu khám sớm của một lịch, thu hồi đề xuất đang chờ.
// Trả về id slot của đề xuất bị thu hồi (để điều phối lại) hoặc null.
async function closeRequestInTransaction(client, entry) {
  const revoked = await offerRepository.revokePendingByWaitingEntryId(client, entry.id);
  const closed = await waitingListRepository.updateStatusConditional(client, entry.id, ["waiting", "offered"], "cancelled");
  if (!closed) return null;
  const patientUser = await userRepository.findByPatientId(entry.patientId, client);
  if (patientUser) {
    await notificationRepository.create(client, {
      userId: patientUser.id,
      eventType: "earlier_request_closed",
      title: "Yêu cầu khám sớm đã đóng",
      message: "Lịch hẹn gốc đã thay đổi nên yêu cầu khám sớm (và đề xuất đang chờ, nếu có) không còn hiệu lực.",
      relatedEntityType: "waiting_entry",
      relatedEntityId: entry.id,
    });
  }
  return revoked ? revoked.slotId : null;
}

// RS-BR-13
async function closeEarlierRequests(appointmentId) {
  const found = await waitingListRepository.findActiveBySourceAppointment(appointmentId);
  if (!found) return null;
  return inTransaction(async (client) => {
    await offerRepository.findPendingByWaitingEntryIdForUpdate(client, found.id);
    return closeRequestInTransaction(client, found);
  });
}

async function listOptions({ appointmentId, user }) {
  const appointment = await loadOwnedActiveAppointment(appointmentId, user);
  return rescheduleRepository.listOptions({
    appointmentId: appointment.id,
    patientId: appointment.patientId,
    specializationId: appointment.specializationId,
    currentSlotId: appointment.slotId,
    leadMinutes: config.OFFER_MIN_LEAD_MINUTES,
    timezone: config.APP_TIMEZONE,
  });
}

async function reschedule({ appointmentId, user, body = {} }) {
  const snapshot = await loadOwnedActiveAppointment(appointmentId, user);
  const targetSlotId = parseId(required(body.slotId, "slotId"), "Mã khung giờ");
  if (body.type !== undefined && !TYPES.has(body.type)) throw httpError(400, "Hình thức khám không hợp lệ");
  if (body.reason !== undefined && (typeof body.reason !== "string" || body.reason.length > 500)) {
    throw httpError(400, "Lý do đổi lịch không hợp lệ");
  }
  if (targetSlotId === snapshot.slotId) throw httpError(409, "Khung giờ mới trùng với khung giờ hiện tại");

  const isPatient = user.role === "patient";
  const timing = {
    leadMinutes: config.OFFER_MIN_LEAD_MINUTES,
    noticeMinutes: policy.RESCHEDULE_MIN_NOTICE_MINUTES,
    timezone: config.APP_TIMEZONE,
  };

  const result = await inTransaction(async (client) => {
    await rescheduleRepository.lockPatient(client, snapshot.patientId);
    const earlier = await waitingListRepository.findActiveBySourceAppointment(snapshot.id, client);
    if (earlier) await offerRepository.findPendingByWaitingEntryIdForUpdate(client, earlier.id);

    const appointment = await appointmentRepository.findForUpdate(client, snapshot.id);
    if (!appointment || !ACTIVE.has(appointment.status)) throw httpError(409, "Lịch hẹn đã bị hủy, không thể đổi");

    const locked = new Map();
    for (const slotId of [appointment.slot_id, targetSlotId].sort((a, b) => a - b)) {
      locked.set(slotId, await slotRepository.findForUpdate(client, slotId));
    }
    if (!locked.get(targetSlotId)) throw httpError(404, "Không tìm thấy khung giờ");

    const current = await rescheduleRepository.describeSlot(client, appointment.slot_id, timing);
    const target = await rescheduleRepository.describeSlot(client, targetSlotId, timing);

    if (isPatient && !current.hasEnoughNotice) {
      throw httpError(409, `Chỉ được đổi lịch trước giờ khám ít nhất ${policy.RESCHEDULE_MIN_NOTICE_MINUTES} phút`);
    }
    if (isPatient && (await rescheduleRepository.countManualByPatient(client, appointment.id)) >= policy.RESCHEDULE_MAX_PER_APPOINTMENT) {
      throw httpError(409, `Lịch hẹn này đã hết số lần tự đổi (${policy.RESCHEDULE_MAX_PER_APPOINTMENT})`);
    }
    if (target.status !== "available") throw httpError(409, "Khung giờ đã được đặt");
    if (target.specializationId !== current.specializationId) throw httpError(409, "Chỉ đổi được sang khung giờ cùng chuyên khoa");
    if (!target.hasEnoughLeadTime) throw httpError(409, "Khung giờ mới quá sát giờ khám");

    // Đề xuất của chính yêu cầu khám sớm này sẽ bị thu hồi nên không chặn.
    let revokedSlotId = null;
    if (earlier) revokedSlotId = await closeRequestInTransaction(client, earlier);
    if (await offerRepository.hasPendingBySlot(client, targetSlotId)) {
      throw httpError(409, "Khung giờ đang được tạm giữ cho bệnh nhân trong danh sách chờ");
    }
    const conflict = await offerRepository.hasPatientScheduleConflict(client, {
      patientId: appointment.patient_id,
      slotId: targetSlotId,
      excludeAppointmentId: appointment.id,
    });
    if (conflict) throw httpError(409, "Bạn đã có lịch hẹn khác trùng khung giờ này");

    // RS-BR-08
    await appointmentRepository.updateStatus(client, appointment.id, "cancelled");
    await slotRepository.updateStatus(client, appointment.slot_id, "available");
    const created = await appointmentRepository.create(client, {
      patientId: appointment.patient_id,
      slotId: targetSlotId,
      type: body.type || snapshot.type,
    });
    await slotRepository.updateStatus(client, targetSlotId, "booked");
    await rescheduleRepository.create(client, {
      patientId: appointment.patient_id,
      fromAppointmentId: appointment.id,
      toAppointmentId: created.id,
      fromSlotId: appointment.slot_id,
      toSlotId: targetSlotId,
      kind: "manual",
      actorUserId: user.id,
      reason: body.reason?.trim() || null,
    });

    // RS-BR-15
    const notice = {
      eventType: "appointment_rescheduled",
      title: "Lịch hẹn đã được đổi",
      message: `Lịch khám ${target.specialization} đổi từ ${current.label} sang ${target.label} (${target.doctorName}).`,
      relatedEntityType: "appointment",
      relatedEntityId: created.id,
    };
    const patientUser = await userRepository.findByPatientId(appointment.patient_id, client);
    const recipients = await userRepository.listStaffIds(client);
    if (patientUser) recipients.push(patientUser.id);
    await notificationRepository.createManyForUsers(client, recipients, notice);

    return { appointmentId: created.id, releasedSlotId: appointment.slot_id, revokedSlotId };
  });

  const appointment = await appointmentRepository.findDetailedById(result.appointmentId);
  return {
    appointment,
    // Chỉ điều phối lại đề xuất bị thu hồi nếu slot đó không phải slot vừa nhận.
    dispatchSlotIds: [result.releasedSlotId, result.revokedSlotId].filter((id) => id && id !== targetSlotId),
  };
}

// RS-BR-10
async function requestEarlier({ appointmentId, user, body = {} }) {
  const appointment = await loadOwnedActiveAppointment(appointmentId, user);
  if (body.sameDoctor !== undefined && typeof body.sameDoctor !== "boolean") {
    throw httpError(400, "Lựa chọn bác sĩ không hợp lệ");
  }
  // AC-22.9: nhả lịch này đã quá hạn báo trước thì không nhận đăng ký.
  const current = await inTransaction((client) =>
    rescheduleRepository.describeSlot(client, appointment.slotId, {
      leadMinutes: config.OFFER_MIN_LEAD_MINUTES,
      noticeMinutes: policy.RESCHEDULE_MIN_NOTICE_MINUTES,
      timezone: config.APP_TIMEZONE,
    }),
  );
  if (!current.hasEnoughNotice) {
    throw httpError(409, `Lịch còn dưới ${policy.RESCHEDULE_MIN_NOTICE_MINUTES} phút, không thể đăng ký khám sớm`);
  }
  try {
    return await waitingListRepository.create({
      patientId: appointment.patientId,
      specializationId: appointment.specializationId,
      doctorId: body.sameDoctor ? appointment.doctorId : null,
      preferredType: appointment.type,
      createdByUserId: user.id,
      sourceAppointmentId: appointment.id,
    });
  } catch (error) {
    if (error.code === "23505") throw httpError(409, "Bạn đã có yêu cầu chờ đang hoạt động cho mục tiêu này");
    throw error;
  }
}

async function listMine(patientId) {
  return rescheduleRepository.list({ patientId });
}

async function listAll() {
  return rescheduleRepository.list();
}

module.exports = { listOptions, reschedule, requestEarlier, closeEarlierRequests, listMine, listAll };
