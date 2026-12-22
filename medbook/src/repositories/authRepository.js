const { query } = require("../db/pool");

const run = async (client, sql, params) => (client ? (await client.query(sql, params)).rows : query(sql, params));

async function findAccountByEmailForUpdate(client, email) {
  const rows = await run(
    client,
    `select id, name, email, role, patient_id as "patientId", password_hash as "passwordHash",
            (locked_until is not null and locked_until > now()) as "isLocked"
     from users where lower(email) = $1 for update`,
    [email],
  );
  return rows[0] || null;
}

async function findAccountByIdForUpdate(client, id) {
  const rows = await run(
    client,
    `select id, email, password_hash as "passwordHash",
            (locked_until is not null and locked_until > now()) as "isLocked"
     from users where id = $1 for update`,
    [id],
  );
  return rows[0] || null;
}

async function recordFailedLogin(client, userId, { maxFails, lockMinutes }) {
  const rows = await run(
    client,
    `update users set
       failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end,
       locked_until = case when failed_logins + 1 >= $2 then now() + $3 * interval '1 minute' else locked_until end
     where id = $1
     returning (locked_until is not null and locked_until > now()) as "isLocked"`,
    [userId, maxFails, lockMinutes],
  );
  return rows[0].isLocked;
}

async function clearFailedLogins(client, userId) {
  await run(client, "update users set failed_logins = 0, locked_until = null where id = $1", [userId]);
}

async function setPassword(client, userId, passwordHash) {
  await run(client, "update users set password_hash = $2, failed_logins = 0, locked_until = null where id = $1", [userId, passwordHash]);
}

async function listSeedAccountsWithoutPassword() {
  return query("select id from users where password_hash is null and email like '%@medbook.local'");
}

async function createPatientAccount(client, { name, phone, email, passwordHash, unusableDemoPassword }) {
  const patient = await run(client, "insert into patients (name, phone) values ($1, $2) returning id", [name, phone]);
  const rows = await run(
    client,
    `insert into users (name, email, demo_password, password_hash, role, patient_id)
     values ($1, $2, $3, $4, 'patient', $5) returning id`,
    [name, email, unusableDemoPassword, passwordHash, patient[0].id],
  );
  return rows[0].id;
}

// Khóa theo (email, mục đích) để hai request song song không cùng lọt qua giãn cách gửi mã.
async function lockEmailPurpose(client, email, purpose) {
  await run(client, "select pg_advisory_xact_lock(hashtext($1))", [purpose + ":" + email]);
}

async function hasRecentOpenChallenge(client, email, purpose, seconds) {
  const rows = await run(
    client,
    `select 1 from auth_challenges
     where email = $1 and purpose = $2 and consumed_at is null
       and created_at > now() - $3 * interval '1 second'`,
    [email, purpose, seconds],
  );
  return rows.length > 0;
}

async function createChallenge(client, { id, purpose, email, userId, codeHash, payload, ttlMinutes }) {
  await run(client, "update auth_challenges set consumed_at = now() where email = $1 and purpose = $2 and consumed_at is null", [email, purpose]);
  await run(
    client,
    `insert into auth_challenges (id, purpose, email, user_id, code_hash, payload, expires_at)
     values ($1, $2, $3, $4, $5, $6, now() + $7 * interval '1 minute')`,
    [id, purpose, email, userId, codeHash, payload, ttlMinutes],
  );
}

async function findChallengeForUpdate(client, id, purpose) {
  const rows = await run(
    client,
    `select id, email, user_id as "userId", code_hash as "codeHash", payload, attempts,
            (consumed_at is null and expires_at > now()) as "isOpen"
     from auth_challenges where id = $1 and purpose = $2 for update`,
    [id, purpose],
  );
  return rows[0] || null;
}

async function addChallengeAttempt(client, id) {
  await run(client, "update auth_challenges set attempts = attempts + 1 where id = $1", [id]);
}

async function consumeChallenge(client, id) {
  await run(client, "update auth_challenges set consumed_at = now() where id = $1", [id]);
}

async function countRecentEvents(client, email, event) {
  const rows = await run(
    client,
    "select count(*)::int as count from auth_events where email = $1 and event = $2 and created_at > now() - interval '1 hour'",
    [email, event],
  );
  return rows[0].count;
}

async function createSession(client, { userId, tokenHash, ip, userAgent, ttlMinutes }) {
  await run(
    client,
    `insert into auth_sessions (user_id, token_hash, ip, user_agent, expires_at)
     values ($1, $2, $3, $4, now() + $5 * interval '1 minute')`,
    [userId, tokenHash, ip, userAgent, ttlMinutes],
  );
}

async function findSessionUser(tokenHash) {
  const rows = await query(
    `select u.id, u.name, u.email, u.role, u.patient_id as "patientId", s.id as "sessionId"
     from auth_sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now()`,
    [tokenHash],
  );
  return rows[0] || null;
}

async function listSessions(userId) {
  return query(
    `select id, ip, user_agent as "userAgent", created_at as "createdAt", expires_at as "expiresAt"
     from auth_sessions where user_id = $1 and revoked_at is null and expires_at > now()
     order by id desc`,
    [userId],
  );
}

async function revokeSession(userId, sessionId) {
  const rows = await query(
    "update auth_sessions set revoked_at = now() where id = $1 and user_id = $2 and revoked_at is null returning id",
    [sessionId, userId],
  );
  return rows.length > 0;
}

async function revokeAllSessions(client, userId, exceptSessionId = null) {
  await run(
    client,
    "update auth_sessions set revoked_at = now() where user_id = $1 and revoked_at is null and ($2::int is null or id <> $2)",
    [userId, exceptSessionId],
  );
}

async function addEvent(client, { userId = null, email = null, event, ip = null }) {
  await run(client, "insert into auth_events (user_id, email, event, ip) values ($1, $2, $3, $4)", [userId, email, event, ip]);
}

async function listEvents({ userId = null, limit = 100 } = {}) {
  return query(
    `select id, email, event, ip, created_at as "createdAt" from auth_events
     where ($1::int is null or user_id = $1) order by id desc limit $2`,
    [userId, limit],
  );
}

async function addMail(client, { email, subject, body }) {
  await run(client, "insert into mail_outbox (email, subject, body) values ($1, $2, $3)", [email, subject, body]);
}

async function listMail(email) {
  return query(
    `select subject, body, created_at as "createdAt" from mail_outbox where email = $1 order by id desc limit 5`,
    [email],
  );
}

module.exports = {
  findAccountByEmailForUpdate, findAccountByIdForUpdate, recordFailedLogin, clearFailedLogins, setPassword,
  listSeedAccountsWithoutPassword, createPatientAccount, lockEmailPurpose, hasRecentOpenChallenge,
  createChallenge, findChallengeForUpdate, addChallengeAttempt, consumeChallenge, countRecentEvents, createSession,
  findSessionUser, listSessions, revokeSession, revokeAllSessions, addEvent, listEvents, addMail, listMail,
};
