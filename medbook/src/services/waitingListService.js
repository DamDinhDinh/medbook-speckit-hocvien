const { getClient } = require("../db/pool");
const waitingListRepository = require("../repositories/waitingListRepository");
const offerRepository = require("../repositories/offerRepository");
const notificationRepository = require("../repositories/notificationRepository");
const doctorRepository = require("../repositories/doctorRepository");
const userRepository = require("../repositories/userRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

const VALID_TYPES = new Set(["in_person", "online"]);
const VALID_PRIORITIES = new Set(["urgent", "high", "normal"]);
const VALID_STATUSES = new Set(["waiting", "offered", "fulfilled", "cancelled"]);
const CLOSED_ENTRY_STATUSES = new Set(["fulfilled", "cancelled"]);
const REASON_REQUIRED_PRIORITIES = new Set(["high", "urgent"]);

function normalizePriorityReason(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw httpError(400, "Lý do ưu tiên không hợp lệ");
  }
  const trimmed = value.trim();
  return trimmed || null;
}

function assertPriorityReasonRequired(priority, priorityReason) {
  if (REASON_REQUIRED_PRIORITIES.has(priority) && !priorityReason) {
    throw httpError(400, "Vui lòng nhập lý do khi gán mức ưu tiên cao hoặc khẩn cấp");
  }
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeOptionalDate(value, fieldLabel) {
  if (value === undefined || value === null || value === "") return null;
  if (!isValidDateString(value)) {
    throw httpError(400, `${fieldLabel} không đúng định dạng YYYY-MM-DD`);
  }
  return value;
}

function normalizeOptionalId(value, fieldLabel) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = toInt(value);
  if (!parsed || parsed <= 0) {
    throw httpError(400, `${fieldLabel} không hợp lệ`);
  }
  return parsed;
}

async function createEntry({ user, body = {} }) {
  const rawSpecId = required(body.specializationId, "chuyên khoa");
  const specializationId = toInt(rawSpecId);
  if (!specializationId || specializationId <= 0) {
    throw httpError(400, "Chuyên khoa không hợp lệ");
  }

  const doctorId = normalizeOptionalId(body.doctorId, "bác sĩ");

  const preferredType =
    body.preferredType === undefined || body.preferredType === null || body.preferredType === ""
      ? "in_person"
      : body.preferredType;
  if (!VALID_TYPES.has(preferredType)) {
    throw httpError(400, "Hình thức khám không hợp lệ");
  }

  const desiredDateFrom = normalizeOptionalDate(body.desiredDateFrom, "Ngày bắt đầu");
  const desiredDateTo = normalizeOptionalDate(body.desiredDateTo, "Ngày kết thúc");
  if (desiredDateFrom && desiredDateTo && desiredDateFrom > desiredDateTo) {
    throw httpError(400, "Ngày bắt đầu không được lớn hơn ngày kết thúc");
  }

  let patientId;
  let priority = "normal";
  let priorityReason = null;
  let priorityUpdatedBy = null;

  if (user.role === "patient") {
    if (
      body.priority !== undefined &&
      body.priority !== null &&
      body.priority !== "" &&
      body.priority !== "normal"
    ) {
      throw httpError(403, "Chỉ nhân viên mới được gán mức ưu tiên y tế");
    }
    patientId = user.patientId;
  } else {
    const rawPatientId = required(body.patientId, "bệnh nhân");
    patientId = toInt(rawPatientId);
    if (!patientId || patientId <= 0) {
      throw httpError(400, "Bệnh nhân không hợp lệ");
    }
    if (body.priority !== undefined && body.priority !== null && body.priority !== "") {
      if (!VALID_PRIORITIES.has(body.priority)) {
        throw httpError(400, "Mức ưu tiên không hợp lệ");
      }
      priority = body.priority;
    }
    priorityReason = normalizePriorityReason(body.priorityReason);
    assertPriorityReasonRequired(priority, priorityReason);
    if (priority !== "normal" || priorityReason !== null) {
      priorityUpdatedBy = user.id;
    }
  }

  const specialization = await doctorRepository.findSpecializationById(specializationId);
  if (!specialization) {
    throw httpError(404, "Không tìm thấy chuyên khoa");
  }

  if (doctorId) {
    const doctor = await doctorRepository.findDoctorById(doctorId);
    if (!doctor) {
      throw httpError(404, "Không tìm thấy bác sĩ");
    }
    if (doctor.specializationId !== specializationId) {
      throw httpError(400, "Bác sĩ không thuộc chuyên khoa đã chọn");
    }
  }

  if (user.role === "staff") {
    const exists = await userRepository.patientExists(patientId);
    if (!exists) {
      throw httpError(404, "Không tìm thấy bệnh nhân");
    }
  }

  try {
    return await waitingListRepository.create({
      patientId,
      specializationId,
      doctorId,
      preferredType,
      desiredDateFrom,
      desiredDateTo,
      priority,
      priorityReason,
      priorityUpdatedBy,
      createdByUserId: user.id,
    });
  } catch (error) {
    if (error.code === "23505") {
      throw httpError(409, "Bệnh nhân đã có yêu cầu chờ đang hoạt động cho mục tiêu này");
    }
    throw error;
  }
}

async function listMyEntries(patientId) {
  return waitingListRepository.listByPatient(patientId);
}

async function listEntriesForStaff(query = {}) {
  const specializationId = normalizeOptionalId(query.specializationId, "chuyên khoa");
  const doctorId = normalizeOptionalId(query.doctorId, "bác sĩ");

  const priority = query.priority || undefined;
  if (priority && !VALID_PRIORITIES.has(priority)) {
    throw httpError(400, "Mức ưu tiên không hợp lệ");
  }

  const status = query.status || undefined;
  if (status && !VALID_STATUSES.has(status)) {
    throw httpError(400, "Trạng thái không hợp lệ");
  }

  return waitingListRepository.listForStaff({
    specializationId,
    doctorId,
    priority,
    status,
  });
}

async function updatePriority({ entryId, user, body = {} }) {
  const id = toInt(entryId);
  if (!id || id <= 0) {
    throw httpError(400, "Mã yêu cầu chờ không hợp lệ");
  }

  const priority = required(body.priority, "mức ưu tiên");
  if (!VALID_PRIORITIES.has(priority)) {
    throw httpError(400, "Mức ưu tiên không hợp lệ");
  }

  const priorityReason = normalizePriorityReason(body.priorityReason);

  const existing = await waitingListRepository.findById(id);
  if (!existing) {
    throw httpError(404, "Không tìm thấy yêu cầu chờ");
  }
  if (CLOSED_ENTRY_STATUSES.has(existing.status)) {
    throw httpError(409, "Yêu cầu chờ đã kết thúc, không thể thay đổi mức ưu tiên");
  }
  assertPriorityReasonRequired(priority, priorityReason);

  const updated = await waitingListRepository.updatePriority(id, {
    priority,
    priorityReason,
    updatedBy: user.id,
  });
  if (!updated) {
    throw httpError(409, "Yêu cầu chờ đã kết thúc, không thể thay đổi mức ưu tiên");
  }
  return updated;
}

async function cancelEntryWithResult({ entryId, user }) {
  const id = toInt(entryId);
  if (!id || id <= 0) {
    throw httpError(400, "Mã yêu cầu chờ không hợp lệ");
  }

  const client = await getClient();
  let committed = false;
  let revokedSlotId = null;
  try {
    await client.query("begin");
    // Khóa offer pending trước waiting_list_entries để đồng bộ thứ tự khóa với acceptOffer/declineOffer, tránh deadlock.
    await offerRepository.findPendingByWaitingEntryIdForUpdate(client, id);
    const entry = await waitingListRepository.findByIdForUpdate(client, id);
    if (!entry) {
      throw httpError(404, "Không tìm thấy yêu cầu chờ");
    }
    if (user.role === "patient" && entry.patientId !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }
    if (CLOSED_ENTRY_STATUSES.has(entry.status)) {
      throw httpError(409, "Yêu cầu chờ đã hoàn tất hoặc đã bị hủy");
    }

    const updated = await waitingListRepository.updateStatusConditional(
      client,
      id,
      ["waiting", "offered"],
      "cancelled",
    );
    if (!updated) {
      throw httpError(409, "Yêu cầu chờ đã hoàn tất hoặc đã bị hủy");
    }

    if (entry.status === "offered") {
      const revokedOffer = await offerRepository.revokePendingByWaitingEntryId(client, id);
      if (revokedOffer) {
        revokedSlotId = revokedOffer.slotId;
        const patientUser = await userRepository.findByPatientId(entry.patientId, client);
        if (patientUser) {
          await notificationRepository.create(client, {
            userId: patientUser.id,
            eventType: "offer_revoked",
            title: "Đề xuất khung giờ đã được thu hồi",
            message: "Đề xuất khung giờ khám đã được thu hồi do yêu cầu danh sách chờ đã bị hủy.",
            relatedEntityType: "offer",
            relatedEntityId: revokedOffer.id,
          });
        }
      }
    }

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

  const entry = await waitingListRepository.findById(id);
  return { entry, revokedSlotId };
}

async function cancelEntry({ entryId, user }) {
  const { entry } = await cancelEntryWithResult({ entryId, user });
  return entry;
}

module.exports = {
  createEntry,
  listMyEntries,
  listEntriesForStaff,
  updatePriority,
  cancelEntry,
  cancelEntryWithResult,
};
