const config = require("../config/env");
const policy = require("../config/reschedulePolicy");
const { getClient } = require("../db/pool");
const offerRepository = require("../repositories/offerRepository");
const slotRepository = require("../repositories/slotRepository");
const waitingListRepository = require("../repositories/waitingListRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const notificationRepository = require("../repositories/notificationRepository");
const userRepository = require("../repositories/userRepository");
const rescheduleRepository = require("../repositories/rescheduleRepository");
const { toInt } = require("../utils/validate");
const { httpError } = require("../errors");

const VALID_OFFER_STATUSES = new Set([
  "pending",
  "accepted",
  "declined",
  "expired",
  "revoked",
]);

function normalizeOfferStatus(status) {
  if (!status) return undefined;
  if (!VALID_OFFER_STATUSES.has(status)) {
    throw httpError(400, "Trạng thái đề xuất không hợp lệ");
  }
  return status;
}

async function listMyOffers({ patientId, status }) {
  const normalizedStatus = normalizeOfferStatus(status);
  return offerRepository.listByPatient({
    patientId,
    status: normalizedStatus,
  });
}

async function listOffersForStaff({ status, slotId }) {
  const normalizedStatus = normalizeOfferStatus(status);
  let normalizedSlotId;
  if (slotId !== undefined && slotId !== "") {
    normalizedSlotId = toInt(slotId);
    if (!normalizedSlotId || normalizedSlotId <= 0) {
      throw httpError(400, "Mã khung giờ không hợp lệ");
    }
  }
  return offerRepository.listForStaff({
    status: normalizedStatus,
    slotId: normalizedSlotId,
  });
}

function buildOfferAcceptedPatientNotification(slotContext, appointmentId) {
  const slotInfo = slotContext
    ? `khung giờ ${slotContext.startTime}–${slotContext.endTime} ngày ${slotContext.date} của ${slotContext.doctorName} (${slotContext.specialization})`
    : "khung giờ khám";
  return {
    eventType: "offer_accepted",
    title: "Xác nhận đặt lịch từ đề xuất",
    message: `Bạn đã chấp nhận đề xuất ${slotInfo}. Lịch hẹn đã được tạo.`,
    relatedEntityType: "appointment",
    relatedEntityId: appointmentId,
  };
}

function buildStaffSlotFilledNotification(slotContext, patientName, appointmentId) {
  const slotInfo = slotContext
    ? `khung giờ ${slotContext.startTime}–${slotContext.endTime} ngày ${slotContext.date} của ${slotContext.doctorName} (${slotContext.specialization})`
    : "khung giờ khám";
  const who = patientName || "Bệnh nhân";
  return {
    eventType: "waitlist_slot_filled",
    title: "Khung giờ trống đã được lấp đầy từ danh sách chờ",
    message: `${who} đã chấp nhận đề xuất ${slotInfo}.`,
    relatedEntityType: "appointment",
    relatedEntityId: appointmentId,
  };
}

async function acceptOffer({ offerId, user }) {
  const id = toInt(offerId);
  if (!id || id <= 0) {
    throw httpError(400, "Mã đề xuất không hợp lệ");
  }

  const client = await getClient();
  let committed = false;
  try {
    await client.query("begin");

    const offer = await offerRepository.findByIdForUpdate(client, id);
    if (!offer) {
      throw httpError(404, "Không tìm thấy đề xuất");
    }
    if (offer.patientId !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }
    if (offer.status !== "pending" || !offer.isNotExpired) {
      throw httpError(409, "Đề xuất đã hết hạn hoặc không còn hiệu lực");
    }

    // Khóa lịch gốc trước khi khóa slot (thứ tự: offer -> appointment -> slot -> entry).
    let source = null;
    if (offer.sourceAppointmentId) {
      source = await appointmentRepository.findForUpdate(client, offer.sourceAppointmentId);
      const timing = source
        ? await rescheduleRepository.checkSwapTiming(client, {
            fromSlotId: source.slot_id,
            toSlotId: offer.slotId,
            noticeMinutes: policy.RESCHEDULE_MIN_NOTICE_MINUTES,
            timezone: config.APP_TIMEZONE,
          })
        : null;
      if (!source || source.status === "cancelled" || !timing?.isEarlier || !timing?.hasEnoughNotice) {
        throw httpError(409, "Lịch hẹn gốc không còn đổi được, đề xuất này không còn hiệu lực");
      }
    }

    const slot = await slotRepository.findForUpdate(client, offer.slotId);
    if (!slot || slot.status !== "available") {
      throw httpError(409, "Khung giờ không còn khả dụng");
    }

    const hasConflict = await offerRepository.hasPatientScheduleConflict(client, {
      patientId: offer.patientId,
      slotId: offer.slotId,
      excludeOfferId: offer.id,
      excludeAppointmentId: source ? source.id : null,
    });

    if (hasConflict) {
      await offerRepository.markDeclinedById(client, offer.id);
      await waitingListRepository.updateStatusConditional(
        client,
        offer.waitingEntryId,
        "offered",
        "waiting",
      );
      await client.query("commit");
      committed = true;
      const conflictError = httpError(409, "Bạn đã có lịch hẹn khác trùng khung giờ này");
      conflictError.dispatchSlotId = offer.slotId;
      throw conflictError;
    }

    const entry = await waitingListRepository.findByIdForUpdate(client, offer.waitingEntryId);
    if (!entry || entry.status !== "offered") {
      throw httpError(409, "Yêu cầu danh sách chờ không còn ở trạng thái chờ phản hồi");
    }
    const preferredType = entry.preferredType === "online" ? "online" : "in_person";

    const appointment = await appointmentRepository.create(client, {
      patientId: offer.patientId,
      slotId: offer.slotId,
      type: preferredType,
    });

    await slotRepository.updateStatus(client, offer.slotId, "booked");
    const accepted = await offerRepository.markAccepted(client, offer.id, appointment.id);
    if (!accepted) {
      throw httpError(409, "Đề xuất không còn ở trạng thái chờ phản hồi");
    }
    const fulfilled = await waitingListRepository.updateStatusConditional(
      client,
      offer.waitingEntryId,
      "offered",
      "fulfilled",
    );
    if (!fulfilled) {
      throw httpError(409, "Yêu cầu danh sách chờ không còn ở trạng thái chờ phản hồi");
    }

    if (source) {
      await appointmentRepository.updateStatus(client, source.id, "cancelled");
      await slotRepository.updateStatus(client, source.slot_id, "available");
      await rescheduleRepository.create(client, {
        patientId: offer.patientId,
        fromAppointmentId: source.id,
        toAppointmentId: appointment.id,
        fromSlotId: source.slot_id,
        toSlotId: offer.slotId,
        kind: "waitlist",
        actorUserId: user.id,
      });
    }

    const slotContext = await offerRepository.findSlotDispatchContext(
      client,
      offer.slotId,
      0,
      config.APP_TIMEZONE,
    );
    const patientUser = await userRepository.findByPatientId(offer.patientId, client);
    if (patientUser) {
      await notificationRepository.create(client, {
        userId: patientUser.id,
        ...buildOfferAcceptedPatientNotification(slotContext, appointment.id),
      });
    }

    const staffIds = await userRepository.listStaffIds(client);
    if (staffIds.length > 0) {
      await notificationRepository.createManyForUsers(
        client,
        staffIds,
        buildStaffSlotFilledNotification(slotContext, patientUser?.name, appointment.id),
      );
    }

    await client.query("commit");
    committed = true;

    return {
      ...(source && { releasedSlotId: source.slot_id }),
      offer: {
        id: offer.id,
        status: "accepted",
        appointmentId: appointment.id,
      },
      appointment: {
        id: appointment.id,
        slotId: offer.slotId,
        status: "booked",
        type: preferredType,
      },
    };
  } catch (error) {
    if (!committed) {
      await client.query("rollback");
    }
    if (error.code === "23505" || error.code === "40P01") {
      throw httpError(409, "Dữ liệu vừa thay đổi, vui lòng thử lại");
    }
    throw error;
  } finally {
    client.release();
  }
}

async function declineOffer({ offerId, user }) {
  const id = toInt(offerId);
  if (!id || id <= 0) {
    throw httpError(400, "Mã đề xuất không hợp lệ");
  }

  const client = await getClient();
  let committed = false;
  try {
    await client.query("begin");

    const offer = await offerRepository.findByIdForUpdate(client, id);
    if (!offer) {
      throw httpError(404, "Không tìm thấy đề xuất");
    }
    if (offer.patientId !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }
    if (offer.status !== "pending" || !offer.isNotExpired) {
      throw httpError(409, "Đề xuất không còn ở trạng thái chờ phản hồi");
    }

    const declined = await offerRepository.markDeclinedConditional(client, id);
    if (!declined) {
      throw httpError(409, "Đề xuất không còn ở trạng thái chờ phản hồi");
    }

    const reverted = await waitingListRepository.updateStatusConditional(
      client,
      offer.waitingEntryId,
      "offered",
      "waiting",
    );
    if (!reverted) {
      throw httpError(409, "Yêu cầu danh sách chờ không còn ở trạng thái chờ phản hồi");
    }

    await client.query("commit");
    committed = true;

    return {
      offer: {
        id: declined.id,
        status: "declined",
      },
      slotId: offer.slotId,
    };
  } catch (error) {
    if (!committed) {
      await client.query("rollback");
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  listMyOffers,
  listOffersForStaff,
  acceptOffer,
  declineOffer,
};
