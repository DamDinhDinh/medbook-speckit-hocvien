// Tham số của 003-secure-auth. Đổi ngưỡng = đổi biến môi trường + spec.
const crypto = require("node:crypto");

const NUMBERS = {
  CODE_TTL_MINUTES: 5,
  CODE_MAX_ATTEMPTS: 5,
  CODE_MAX_FAILS_PER_HOUR: 10,
  CODE_RESEND_SECONDS: 60,
  LOGIN_MAX_FAILS: 5,
  LOCK_MINUTES: 15,
  SESSION_TTL_MINUTES: 480,
  AUTH_IP_LIMIT_PER_MINUTE: 60,
};

function loadAuthPolicy(env = process.env) {
  const mode = env.AUTH_MODE || "demo";
  if (!["demo", "secure"].includes(mode)) throw new Error(`AUTH_MODE phải là demo hoặc secure, nhận: "${mode}"`);
  const numbers = Object.fromEntries(
    Object.entries(NUMBERS).map(([name, fallback]) => {
      const raw = env[name];
      if (raw === undefined) return [name, fallback];
      if (!/^\d+$/.test(raw) || Number(raw) < 1) throw new Error(`Biến môi trường ${name} phải là số nguyên >= 1`);
      return [name, Number(raw)];
    }),
  );
  if (env.AUTH_SECRET !== undefined && env.AUTH_SECRET.length < 16) {
    throw new Error("AUTH_SECRET phải dài ít nhất 16 ký tự");
  }
  return {
    ...numbers,
    AUTH_MODE: mode,
    DEV_MAILBOX: env.DEV_MAILBOX === "true",
    SEED_PASSWORD: env.SEED_PASSWORD || null,
    // Không đặt thì sinh ngẫu nhiên: mã đang chờ sẽ hỏng khi khởi động lại.
    AUTH_SECRET: env.AUTH_SECRET || crypto.randomBytes(32).toString("hex"),
  };
}

module.exports = { ...loadAuthPolicy(), loadAuthPolicy };
