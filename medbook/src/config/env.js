const DEFAULTS = {
  OFFER_TTL_MINUTES: 15,
  OFFER_MIN_LEAD_MINUTES: 30,
  OFFER_SWEEP_INTERVAL_MS: 15000,
  APP_TIMEZONE: "Asia/Ho_Chi_Minh",
};

function parseIntEnv(raw, name, { min, defaultValue }) {
  if (raw === undefined) return defaultValue;
  const trimmed = String(raw).trim();
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Biến môi trường ${name} phải là số nguyên, nhận: "${raw}"`);
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value) || value < min) {
    throw new Error(`Biến môi trường ${name} phải >= ${min}, nhận: ${raw}`);
  }
  return value;
}

function parseTimezoneEnv(raw, defaultValue) {
  if (raw === undefined) return defaultValue;
  const tz = String(raw).trim();
  if (!tz) {
    throw new Error("Biến môi trường APP_TIMEZONE không được để trống");
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
  } catch {
    throw new Error(`Biến môi trường APP_TIMEZONE không hợp lệ: "${raw}"`);
  }
  return tz;
}

function loadConfig(env = process.env) {
  return {
    OFFER_TTL_MINUTES: parseIntEnv(env.OFFER_TTL_MINUTES, "OFFER_TTL_MINUTES", {
      min: 1,
      defaultValue: DEFAULTS.OFFER_TTL_MINUTES,
    }),
    OFFER_MIN_LEAD_MINUTES: parseIntEnv(env.OFFER_MIN_LEAD_MINUTES, "OFFER_MIN_LEAD_MINUTES", {
      min: 0,
      defaultValue: DEFAULTS.OFFER_MIN_LEAD_MINUTES,
    }),
    OFFER_SWEEP_INTERVAL_MS: parseIntEnv(env.OFFER_SWEEP_INTERVAL_MS, "OFFER_SWEEP_INTERVAL_MS", {
      min: 1,
      defaultValue: DEFAULTS.OFFER_SWEEP_INTERVAL_MS,
    }),
    APP_TIMEZONE: parseTimezoneEnv(env.APP_TIMEZONE, DEFAULTS.APP_TIMEZONE),
  };
}

const config = loadConfig();

module.exports = {
  ...config,
  DEFAULTS,
  loadConfig,
};
