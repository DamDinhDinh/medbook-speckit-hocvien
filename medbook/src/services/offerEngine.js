const config = require("../config/env");
const { getClient } = require("../db/pool");
const slotRepository = require("../repositories/slotRepository");
const waitingListRepository = require("../repositories/waitingListRepository");
const offerRepository = require("../repositories/offerRepository");
const notificationRepository = require("../repositories/notificationRepository");
const userRepository = require("../repositories/userRepository");
const { toInt } = require("../utils/validate");

function formatDeadlineTime(dateInput, timezone) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function buildOfferCreatedNotification(slotContext, offer, timezone) {
  const deadline = formatDeadlineTime(offer.expiresAt, timezone);
  const deadlineNote = deadline ? ` Vui lòng phản hồi trước ${deadline}.` : "";
  return {
    eventType: "offer_created",
    title: "Có khung giờ khám trống phù hợp",
    message: `${slotContext.doctorName} (${slotContext.specialization}) trống khung giờ ${slotContext.startTime}–${slotContext.endTime} ngày ${slotContext.date}.${deadlineNote}`,
    relatedEntityType: "offer",
    relatedEntityId: offer.id,
  };
}

function buildStaffNoCandidateNotification(slotContext, hasTried) {
  const eventType = hasTried ? "waitlist_no_candidate" : "waitlist_empty";
  const title = hasTried
    ? "Không còn ứng viên phù hợp trong danh sách chờ"
    : "Danh sách chờ chưa có ứng viên phù hợp";
  const reason = hasTried
    ? "Các ứng viên trước đó đã từ chối hoặc hết hạn phản hồi."
    : "Hiện chưa có bệnh nhân phù hợp trong danh sách chờ.";
  return {
    eventType,
    title,
    message: `Khung giờ ${slotContext.startTime}–${slotContext.endTime} ngày ${slotContext.date} của ${slotContext.doctorName} (${slotContext.specialization}) đã mở công khai. ${reason}`,
    relatedEntityType: "slot",
    relatedEntityId: slotContext.id,
  };
}

const MAX_CANDIDATE_ATTEMPTS = 5;

async function onSlotBecameAvailable(slotId) {
  const normalizedSlotId = toInt(slotId);
  if (!normalizedSlotId || normalizedSlotId <= 0) {
    return { status: "skipped", reason: "invalid_slot_id" };
  }

  const client = await getClient();
  let committed = false;

  try {
    await client.query("begin");

    const lockedSlot = await slotRepository.findForUpdate(client, normalizedSlotId);
    if (!lockedSlot) {
      await client.query("rollback");
      return { status: "skipped", reason: "slot_not_found" };
    }
    if (lockedSlot.status !== "available") {
      await client.query("rollback");
      return { status: "skipped", reason: "slot_not_available" };
    }

    const pendingOffer = await offerRepository.findPendingBySlotForUpdate(client, normalizedSlotId);
    if (pendingOffer) {
      await client.query("rollback");
      return { status: "skipped", reason: "pending_offer_exists" };
    }

    const slotContext = await offerRepository.findSlotDispatchContext(
      client,
      normalizedSlotId,
      config.OFFER_MIN_LEAD_MINUTES,
      config.APP_TIMEZONE,
    );
    if (!slotContext || !slotContext.hasEnoughLeadTime) {
      await client.query("rollback");
      return { status: "skipped", reason: "insufficient_lead_time" };
    }

    let candidate = null;
    let updatedEntry = null;
    for (let attempt = 0; attempt < MAX_CANDIDATE_ATTEMPTS; attempt += 1) {
      candidate = await waitingListRepository.findBestCandidateForSlot(
        normalizedSlotId,
        config.OFFER_MIN_LEAD_MINUTES,
        { client, timezone: config.APP_TIMEZONE },
      );

      if (!candidate) {
        break;
      }

      updatedEntry = await waitingListRepository.updateStatusConditional(
        client,
        candidate.id,
        "waiting",
        "offered",
      );
      if (updatedEntry) {
        break;
      }
    }

    if (!candidate) {
      const hasTried = await offerRepository.hasTriedOffersForSlot(client, normalizedSlotId);
      const staffIds = await userRepository.listStaffIds(client);
      const staffNotif = buildStaffNoCandidateNotification(slotContext, hasTried);
      if (staffIds.length > 0) {
        await notificationRepository.createManyForUsers(client, staffIds, staffNotif);
      }
      await client.query("commit");
      committed = true;
      return { status: "no_candidate", eventType: staffNotif.eventType };
    }

    if (!updatedEntry) {
      await client.query("rollback");
      return { status: "skipped", reason: "candidate_unavailable" };
    }

    const offer = await offerRepository.create(client, {
      slotId: normalizedSlotId,
      waitingEntryId: candidate.id,
      patientId: candidate.patientId,
      ttlMinutes: config.OFFER_TTL_MINUTES,
    });

    const patientUser = await userRepository.findByPatientId(candidate.patientId, client);
    if (patientUser) {
      const offerNotif = buildOfferCreatedNotification(slotContext, offer, config.APP_TIMEZONE);
      await notificationRepository.create(client, {
        userId: patientUser.id,
        ...offerNotif,
      });
    }

    await client.query("commit");
    committed = true;
    return { status: "offered", offer };
  } catch (error) {
    if (!committed) {
      await client.query("rollback");
    }
    if (
      error.code === "23505" &&
      (!error.constraint || error.constraint === "one_pending_offer_per_slot")
    ) {
      return { status: "skipped", reason: "concurrent_pending_offer" };
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  onSlotBecameAvailable,
};
