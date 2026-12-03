// Unit test T03 `src/services/notificationService.js` — mock repository tầng DB, không cần PostgreSQL.
const test = require("node:test");
const assert = require("node:assert/strict");

const notifRepoPath = require.resolve("../src/repositories/notificationRepository");
const userRepoPath = require.resolve("../src/repositories/userRepository");
const servicePath = require.resolve("../src/services/notificationService");

const state = {
  createCalls: [],
  createManyCalls: [],
  listByUserCalls: [],
  findByIdCalls: [],
  markAsReadCalls: [],
  listStaffIdsCalls: [],
  staffIds: [10, 11],
  foundNotification: null,
  markedNotification: { id: 1, isRead: true },
};

function stubModule(resolvedPath, exportsObj) {
  require.cache[resolvedPath] = {
    id: resolvedPath,
    filename: resolvedPath,
    loaded: true,
    exports: exportsObj,
  };
}

stubModule(notifRepoPath, {
  create: async (client, payload) => {
    state.createCalls.push({ client, payload });
    return { id: 99, ...payload };
  },
  createManyForUsers: async (client, userIds, payload) => {
    state.createManyCalls.push({ client, userIds, payload });
    return userIds.map((userId, idx) => ({ id: 100 + idx, userId, ...payload }));
  },
  listByUser: async (userId, opts) => {
    state.listByUserCalls.push({ userId, opts });
    return [];
  },
  findById: async (id) => {
    state.findByIdCalls.push(id);
    return state.foundNotification;
  },
  markAsRead: async (id) => {
    state.markAsReadCalls.push(id);
    return state.markedNotification;
  },
});

stubModule(userRepoPath, {
  listStaffIds: async (client) => {
    state.listStaffIdsCalls.push(client);
    return state.staffIds;
  },
});

delete require.cache[servicePath];
const notificationService = require(servicePath);

test.beforeEach(() => {
  state.createCalls.length = 0;
  state.createManyCalls.length = 0;
  state.listByUserCalls.length = 0;
  state.findByIdCalls.length = 0;
  state.markAsReadCalls.length = 0;
  state.listStaffIdsCalls.length = 0;
  state.staffIds = [10, 11];
  state.foundNotification = null;
  state.markedNotification = { id: 1, isRead: true };
});

test("UT-N1 T03/WL-BR-13: notifyUser truyền client (hoặc null) xuống notificationRepository.create", async () => {
  const fakeClient = { query: async () => ({}) };
  await notificationService.notifyUser(fakeClient, { userId: 5, eventType: "offer_created" });
  await notificationService.notifyUser(undefined, { userId: 6, eventType: "offer_revoked" });

  assert.equal(state.createCalls.length, 2);
  assert.equal(state.createCalls[0].client, fakeClient);
  assert.equal(state.createCalls[1].client, null);
});

test("UT-N2 T03/WL-BR-09: notifyStaff lấy danh sách staffIds và tạo thông báo hàng loạt trong cùng client", async () => {
  const fakeClient = { query: async () => ({}) };
  const payload = { eventType: "waitlist_empty", title: "Trống" };
  const res = await notificationService.notifyStaff(fakeClient, payload);

  assert.equal(state.listStaffIdsCalls[0], fakeClient);
  assert.equal(state.createManyCalls.length, 1);
  assert.deepEqual(state.createManyCalls[0], {
    client: fakeClient,
    userIds: [10, 11],
    payload,
  });
  assert.equal(res.length, 2);
});

test("UT-N3 T03/WL-BR-13: listMyNotifications chuẩn hóa cờ unreadOnly từ boolean và chuỗi 'true'", async () => {
  await notificationService.listMyNotifications(7, { unreadOnly: "true" });
  await notificationService.listMyNotifications(7, { unreadOnly: true });
  await notificationService.listMyNotifications(7, { unreadOnly: "false" });
  await notificationService.listMyNotifications(7);

  assert.deepEqual(
    state.listByUserCalls.map((c) => c.opts.unreadOnly),
    [true, true, false, false],
  );
});

test("UT-N4 T03: markAsRead trả lỗi 400 khi notificationId không hợp lệ", async () => {
  await assert.rejects(
    () => notificationService.markAsRead({ notificationId: "abc", userId: 1 }),
    (err) => err.statusCode === 400,
  );
  await assert.rejects(
    () => notificationService.markAsRead({ notificationId: 0, userId: 1 }),
    (err) => err.statusCode === 400,
  );
});

test("UT-N5 T03: markAsRead trả lỗi 404 khi không tìm thấy thông báo", async () => {
  state.foundNotification = null;
  await assert.rejects(
    () => notificationService.markAsRead({ notificationId: 999, userId: 1 }),
    (err) => err.statusCode === 404,
  );
});

test("UT-N6 T03/WL-BR-12: markAsRead trả lỗi 403 khi đánh dấu thông báo của user khác", async () => {
  state.foundNotification = { id: 5, userId: 20 };
  await assert.rejects(
    () => notificationService.markAsRead({ notificationId: 5, userId: 10 }),
    (err) => err.statusCode === 403,
  );
  assert.equal(state.markAsReadCalls.length, 0);
});

test("UT-N7 T03/WL-BR-13: markAsRead thành công khi đúng chủ sở hữu", async () => {
  state.foundNotification = { id: 5, userId: 10 };
  state.markedNotification = { id: 5, userId: 10, isRead: true };

  const res = await notificationService.markAsRead({ notificationId: "5", userId: 10 });
  assert.deepEqual(state.markAsReadCalls, [5]);
  assert.equal(res.isRead, true);
});
