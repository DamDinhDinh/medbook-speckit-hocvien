const { query } = require("../db/pool");

const NOTIFICATION_COLUMNS = `
  id,
  event_type as "eventType",
  title,
  message,
  related_entity_type as "relatedEntityType",
  related_entity_id as "relatedEntityId",
  is_read as "isRead",
  read_at as "readAt",
  created_at as "createdAt"
`;

async function runQuery(client, sql, params = []) {
  return client ? (await client.query(sql, params)).rows : query(sql, params);
}

async function create(client, { userId, eventType, title, message, relatedEntityType = null, relatedEntityId = null }) {
  const rows = await runQuery(
    client,
    `insert into notifications (user_id, event_type, title, message, related_entity_type, related_entity_id)
     values ($1, $2, $3, $4, $5, $6)
     returning ${NOTIFICATION_COLUMNS}`,
    [userId, eventType, title, message, relatedEntityType, relatedEntityId],
  );
  return rows[0];
}

async function createManyForUsers(
  client,
  userIds,
  { eventType, title, message, relatedEntityType = null, relatedEntityId = null },
) {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  return runQuery(
    client,
    `insert into notifications (user_id, event_type, title, message, related_entity_type, related_entity_id)
     select u.id, $2, $3, $4, $5, $6
     from unnest($1::int[]) as u(id)
     returning ${NOTIFICATION_COLUMNS}`,
    [userIds, eventType, title, message, relatedEntityType, relatedEntityId],
  );
}

async function listByUser(userId, { unreadOnly = false } = {}) {
  const params = [userId];
  let where = "where user_id = $1";
  if (unreadOnly) {
    where += " and is_read = false";
  }
  return query(
    `select ${NOTIFICATION_COLUMNS}
     from notifications
     ${where}
     order by created_at desc, id desc`,
    params,
  );
}

async function findById(id) {
  const rows = await query(
    `select user_id as "userId", ${NOTIFICATION_COLUMNS}
     from notifications
     where id = $1`,
    [id],
  );
  return rows[0] || null;
}

async function markAsRead(id) {
  const rows = await query(
    `update notifications
     set is_read = true, read_at = coalesce(read_at, now())
     where id = $1
     returning id, is_read as "isRead", read_at as "readAt"`,
    [id],
  );
  return rows[0] || null;
}

module.exports = {
  create,
  createManyForUsers,
  listByUser,
  findById,
  markAsRead,
};
