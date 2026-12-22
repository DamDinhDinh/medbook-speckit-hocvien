// 003-secure-auth. Mọi thông báo lỗi cố ý chung chung (SA-BR-08).
const crypto = require("node:crypto");
const policy = require("../config/authPolicy");
const { getClient } = require("../db/pool");
const authRepository = require("../repositories/authRepository");
const secrets = require("../utils/secrets");
const { httpError } = require("../errors");

const BAD_LOGIN = "Sai email hoặc mật khẩu, hoặc tài khoản đang tạm khóa";
const BAD_CODE = "Mã xác nhận không đúng hoặc đã hết hạn";
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,100}\.[^\s@]{2,20}$/;

function text(value, label, max = 200) {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw httpError(400, `${label} không hợp lệ`);
  return value;
}

function normalizeEmail(value) {
  const email = text(value, "Email", 150).trim().toLowerCase();
  if (!EMAIL.test(email)) throw httpError(400, "Email không hợp lệ");
  return email;
}

// SA-BR-03
function assertStrongPassword(password, email) {
  text(password, "Mật khẩu", 128);
  const local = email.split("@")[0];
  const ok =
    password.length >= 10 &&
    /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password) &&
    !(local.length >= 3 && password.toLowerCase().includes(local));
  if (!ok) {
    throw httpError(400, "Mật khẩu cần 10–128 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt và không chứa tên email");
  }
}

async function inTransaction(work) {
  const client = await getClient();
  try {
    await client.query("begin");
    // work trả { fail } khi cần VẪN commit (đếm lần sai) rồi mới báo lỗi.
    const result = await work(client);
    await client.query("commit");
    if (result?.fail) throw result.fail;
    return result;
  } catch (error) {
    await client.query("rollback");
    if (error.code === "23505") throw httpError(409, "Dữ liệu vừa thay đổi, vui lòng thử lại");
    throw error;
  } finally {
    client.release();
  }
}

// SA-BR-04/05/06. `real = false`: tạo mã không ai dùng được nhưng phản hồi giống hệt (SA-BR-08).
async function issueChallenge(client, { purpose, email, userId = null, payload = null, real = true, mail }) {
  await authRepository.lockEmailPurpose(client, email, purpose);
  if (await authRepository.hasRecentOpenChallenge(client, email, purpose, policy.CODE_RESEND_SECONDS)) {
    throw httpError(429, `Vui lòng chờ ${policy.CODE_RESEND_SECONDS} giây trước khi xin mã mới`);
  }
  const id = crypto.randomUUID();
  const code = secrets.generateCode();
  const codeHash = secrets.hmacSha256(policy.AUTH_SECRET, `${purpose}|${id}|${real ? code : secrets.randomToken()}`);
  await authRepository.createChallenge(client, { id, purpose, email, userId, codeHash, payload, ttlMinutes: policy.CODE_TTL_MINUTES });
  const message = mail || {
    subject: "Mã xác nhận MedBook",
    body: `Mã của bạn: ${code}. Hiệu lực ${policy.CODE_TTL_MINUTES} phút. Không chia sẻ mã này cho ai.`,
  };
  await authRepository.addMail(client, { email, ...message });
  return { challengeId: id, expiresInSeconds: policy.CODE_TTL_MINUTES * 60 };
}

// Trả challenge nếu mã đúng, ngược lại { fail } (lần sai được ghi lại).
async function consumeCode(client, { purpose, challengeId, code, ip }) {
  const challenge = await authRepository.findChallengeForUpdate(client, String(challengeId || ""), purpose);
  if (!challenge || !challenge.isOpen || challenge.attempts >= policy.CODE_MAX_ATTEMPTS) {
    return { fail: httpError(400, BAD_CODE) };
  }
  // SA-BR-16: khóa theo email để các lần đoán trên nhiều mã cũng được đếm đủ.
  const failEvent = `code_failed_${purpose}`;
  await authRepository.lockEmailPurpose(client, challenge.email, purpose);
  if ((await authRepository.countRecentEvents(client, challenge.email, failEvent)) >= policy.CODE_MAX_FAILS_PER_HOUR) {
    return { fail: httpError(400, BAD_CODE) };
  }
  const expected = secrets.hmacSha256(policy.AUTH_SECRET, `${purpose}|${challenge.id}|${String(code || "")}`);
  if (!/^\d{6}$/.test(String(code || "")) || !secrets.sameHex(expected, challenge.codeHash)) {
    await authRepository.addChallengeAttempt(client, challenge.id);
    await authRepository.addEvent(client, { userId: challenge.userId, email: challenge.email, event: failEvent, ip });
    return { fail: httpError(400, BAD_CODE) };
  }
  await authRepository.consumeChallenge(client, challenge.id);
  return { challenge };
}

async function openSession(client, userId, email, { ip, userAgent }) {
  const token = secrets.randomToken();
  await authRepository.createSession(client, {
    userId,
    tokenHash: secrets.sha256(token),
    ip,
    userAgent: String(userAgent || "").slice(0, 200),
    ttlMinutes: policy.SESSION_TTL_MINUTES,
  });
  await authRepository.addEvent(client, { userId, email, event: "login_success", ip });
  return token;
}

// Kiểm mật khẩu trên dòng users đã khóa, nên các lần dò song song bị xếp hàng và đếm đủ (SA-BR-07).
async function checkPassword(client, account, password, ip) {
  const valid = await secrets.verifyPassword(password, account?.passwordHash);
  if (account && !account.isLocked && valid) {
    await authRepository.clearFailedLogins(client, account.id);
    return true;
  }
  if (account && !account.isLocked) {
    const locked = await authRepository.recordFailedLogin(client, account.id, {
      maxFails: policy.LOGIN_MAX_FAILS,
      lockMinutes: policy.LOCK_MINUTES,
    });
    if (locked) {
      await authRepository.addEvent(client, { userId: account.id, email: account.email, event: "account_locked", ip });
      await authRepository.addMail(client, {
        email: account.email,
        subject: "Tài khoản MedBook bị tạm khóa",
        body: `Có nhiều lần nhập sai mật khẩu. Tài khoản khóa ${policy.LOCK_MINUTES} phút. Nếu không phải bạn, hãy đặt lại mật khẩu.`,
      });
    }
  }
  await authRepository.addEvent(client, { userId: account?.id ?? null, email: account?.email ?? null, event: "login_failed", ip });
  return false;
}

async function login({ email, password }, { ip }) {
  const address = normalizeEmail(email);
  text(password, "Mật khẩu", 128);
  return inTransaction(async (client) => {
    const account = await authRepository.findAccountByEmailForUpdate(client, address);
    if (!(await checkPassword(client, account, password, ip))) return { fail: httpError(401, BAD_LOGIN) };
    return issueChallenge(client, { purpose: "login", email: address, userId: account.id });
  });
}

async function verifyLogin({ challengeId, code }, context) {
  return inTransaction(async (client) => {
    const { challenge, fail } = await consumeCode(client, { purpose: "login", challengeId, code, ip: context.ip });
    if (fail) return { fail };
    return { token: await openSession(client, challenge.userId, challenge.email, context) };
  });
}

// SA-BR-09: chỉ đọc các trường cho phép, `role` từ client bị bỏ qua.
async function register({ name, phone, email, password }) {
  const address = normalizeEmail(email);
  const fullName = text(name, "Họ tên", 100).trim();
  const phoneNumber = text(phone, "Số điện thoại", 20).replace(/[\s.-]/g, "");
  if (fullName.length < 2) throw httpError(400, "Họ tên không hợp lệ");
  if (!/^\+?\d{9,15}$/.test(phoneNumber)) throw httpError(400, "Số điện thoại không hợp lệ");
  assertStrongPassword(password, address);
  const passwordHash = await secrets.hashPassword(password);
  return inTransaction(async (client) => {
    const existing = await authRepository.findAccountByEmailForUpdate(client, address);
    return issueChallenge(client, {
      purpose: "register",
      email: address,
      payload: existing ? null : { name: fullName, phone: phoneNumber, passwordHash },
      real: !existing,
      mail: existing && {
        subject: "Email đã có tài khoản MedBook",
        body: "Có người thử đăng ký bằng email của bạn. Nếu đó là bạn, hãy dùng chức năng Quên mật khẩu.",
      },
    });
  });
}

async function verifyRegister({ challengeId, code }, context) {
  return inTransaction(async (client) => {
    const { challenge, fail } = await consumeCode(client, { purpose: "register", challengeId, code, ip: context.ip });
    if (fail) return { fail };
    if (!challenge.payload) return { fail: httpError(400, BAD_CODE) };
    const userId = await authRepository.createPatientAccount(client, {
      ...challenge.payload,
      email: challenge.email,
      unusableDemoPassword: secrets.randomToken(),
    });
    await authRepository.addEvent(client, { userId, email: challenge.email, event: "registered", ip: context.ip });
    return { token: await openSession(client, userId, challenge.email, context) };
  });
}

async function forgotPassword({ email }) {
  const address = normalizeEmail(email);
  return inTransaction(async (client) => {
    const account = await authRepository.findAccountByEmailForUpdate(client, address);
    return issueChallenge(client, {
      purpose: "reset",
      email: address,
      userId: account?.id ?? null,
      real: Boolean(account),
      mail: !account && { subject: "Yêu cầu đặt lại mật khẩu", body: "Email này chưa có tài khoản MedBook." },
    });
  });
}

// SA-BR-11
async function resetPassword({ challengeId, code, password }, { ip }) {
  text(password, "Mật khẩu", 128);
  return inTransaction(async (client) => {
    // Kiểm độ mạnh trước khi đốt mã, để người dùng được nhập lại.
    const peek = await authRepository.findChallengeForUpdate(client, String(challengeId || ""), "reset");
    if (peek) assertStrongPassword(password, peek.email);
    const { challenge, fail } = await consumeCode(client, { purpose: "reset", challengeId, code, ip });
    if (fail) return { fail };
    if (!challenge.userId) return { fail: httpError(400, BAD_CODE) };
    await authRepository.setPassword(client, challenge.userId, await secrets.hashPassword(password));
    await authRepository.revokeAllSessions(client, challenge.userId);
    await authRepository.addEvent(client, { userId: challenge.userId, email: challenge.email, event: "password_reset", ip });
    return { done: true };
  });
}

async function changePassword({ currentPassword, newPassword }, user, { ip }) {
  text(currentPassword, "Mật khẩu hiện tại", 128);
  assertStrongPassword(newPassword, user.email.toLowerCase());
  return inTransaction(async (client) => {
    const account = await authRepository.findAccountByIdForUpdate(client, user.id);
    if (!(await checkPassword(client, account, currentPassword, ip))) {
      return { fail: httpError(400, "Mật khẩu hiện tại không đúng hoặc tài khoản đang tạm khóa") };
    }
    await authRepository.setPassword(client, user.id, await secrets.hashPassword(newPassword));
    await authRepository.revokeAllSessions(client, user.id, user.sessionId);
    await authRepository.addEvent(client, { userId: user.id, email: user.email, event: "password_changed", ip });
    return { done: true };
  });
}

async function authenticate(header) {
  const match = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(header || "");
  const user = match && (await authRepository.findSessionUser(secrets.sha256(match[1])));
  if (!user) throw httpError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn");
  return user;
}

async function logout(user, { ip }) {
  await authRepository.revokeSession(user.id, user.sessionId);
  await authRepository.addEvent(null, { userId: user.id, email: user.email, event: "logout", ip });
  return { done: true };
}

async function logoutAll(user, { ip }) {
  await authRepository.revokeAllSessions(null, user.id);
  await authRepository.addEvent(null, { userId: user.id, email: user.email, event: "logout_all", ip });
  return { done: true };
}

async function listSessions(user) {
  const sessions = await authRepository.listSessions(user.id);
  return sessions.map((s) => ({ ...s, current: s.id === user.sessionId }));
}

async function revokeSession(sessionId, user, { ip }) {
  if (!/^\d{1,9}$/.test(String(sessionId))) throw httpError(400, "Mã phiên không hợp lệ");
  if (!(await authRepository.revokeSession(user.id, Number(sessionId)))) throw httpError(404, "Không tìm thấy phiên");
  await authRepository.addEvent(null, { userId: user.id, email: user.email, event: "session_revoked", ip });
  return { done: true };
}

const myActivity = (user) => authRepository.listEvents({ userId: user.id, limit: 50 });
const allEvents = () => authRepository.listEvents({ limit: 200 });

async function devMailbox(email) {
  if (!policy.DEV_MAILBOX) throw httpError(404, "Không tìm thấy API");
  return authRepository.listMail(normalizeEmail(email));
}

async function seedPasswords() {
  if (!policy.SEED_PASSWORD) return;
  for (const { id } of await authRepository.listSeedAccountsWithoutPassword()) {
    await authRepository.setPassword(null, id, await secrets.hashPassword(policy.SEED_PASSWORD));
  }
}

module.exports = {
  login, verifyLogin, register, verifyRegister, forgotPassword, resetPassword, changePassword, authenticate,
  logout, logoutAll, listSessions, revokeSession, myActivity, allEvents, devMailbox, seedPasswords,
};
