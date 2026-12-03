const notificationRepository = require("../repositories/notificationRepository");
const userRepository = require("../repositories/userRepository");
const { toInt } = require("../utils/validate");
const { httpError } = require("../errors");

async function notifyUser(client, payload) {
  return notificationRepository.create(client || null, payload);
}

async function notifyStaff(client, payload) {
  const staffIds = await userRepository.listStaffIds(client || null);
  return notificationRepository.createManyForUsers(client || null, staffIds, payload);
}

async function listMyNotifications(userId, { unreadOnly } = {}) {
  const onlyUnread = unreadOnly === true || unreadOnly === "true";
  return notificationRepository.listByUser(userId, { unreadOnly: onlyUnread });
}

async function markAsRead({ notificationId, userId }) {
  const id = toInt(notificationId);
  if (!id || id <= 0) {
    throw httpError(400, "Mã thông báo không hợp lệ");
  }
  const notification = await notificationRepository.findById(id);
  if (!notification) {
    throw httpError(404, "Không tìm thấy thông báo");
  }
  if (notification.userId !== userId) {
    throw httpError(403, "Không đủ quyền");
  }
  return notificationRepository.markAsRead(id);
}

module.exports = {
  notifyUser,
  notifyStaff,
  listMyNotifications,
  markAsRead,
};
