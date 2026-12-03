const { getClient } = require("../db/pool");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

function normalizeStatus(status) {
  if (!status) return undefined;
  if (!["available", "booked"].includes(status)) {
    throw httpError(400, "Trạng thái slot không hợp lệ");
  }
  return status;
}

async function listManageableSlots({ date }) {
  return slotRepository.listAllUpcoming({ date });
}

async function createSlot({ doctorId, date, startTime, endTime }) {
  return slotRepository.createSlot({
    doctorId: toInt(required(doctorId, "doctorId")),
    date: required(date, "date"),
    startTime: required(startTime, "startTime"),
    endTime: required(endTime, "endTime"),
    status: "available",
  });
}

async function updateSlotWithTransition({ id, startTime, endTime, status }) {
  const slotId = toInt(id);
  const normalizedStatus = normalizeStatus(status);

  const client = await getClient();
  let committed = false;
  let previousStatus;
  try {
    await client.query("begin");
    const existing = await slotRepository.findForUpdate(client, slotId);
    if (!existing) throw httpError(404, "Không tìm thấy khung giờ");
    previousStatus = existing.status;

    // Mở lại slot đang có lịch hẹn sẽ khiến slots.status lệch với appointments,
    // và người đặt tiếp theo va vào unique index rồi nhận lỗi 500 khó hiểu.
    if (normalizedStatus === "available") {
      const active = await appointmentRepository.countActiveBySlot(slotId, client);
      if (active > 0) {
        throw httpError(409, "Không thể mở lại khung giờ đang có lịch hẹn");
      }
    }

    await slotRepository.updateSlotWithClient(client, {
      id: slotId,
      startTime,
      endTime,
      status: normalizedStatus,
    });
    await client.query("commit");
    committed = true;
  } catch (error) {
    if (!committed) {
      await client.query("rollback");
    }
    throw error;
  } finally {
    client.release();
  }

  const slot = await slotRepository.findDetailedById(slotId);
  if (!slot) throw httpError(404, "Không tìm thấy khung giờ");
  return { slot, previousStatus };
}

async function updateSlot({ id, startTime, endTime, status }) {
  const { slot } = await updateSlotWithTransition({ id, startTime, endTime, status });
  return slot;
}

module.exports = { listManageableSlots, createSlot, updateSlot, updateSlotWithTransition };
