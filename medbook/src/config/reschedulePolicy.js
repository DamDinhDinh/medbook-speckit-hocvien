// Tham số nghiệp vụ của 002-smart-reschedule. Đổi luật = đổi biến môi trường + spec, không sửa service.
const DEFAULTS = { RESCHEDULE_MIN_NOTICE_MINUTES: 120, RESCHEDULE_MAX_PER_APPOINTMENT: 2 };

function loadPolicy(env = process.env) {
  return Object.fromEntries(
    Object.entries(DEFAULTS).map(([name, fallback]) => {
      const raw = env[name];
      if (raw === undefined) return [name, fallback];
      if (!/^\s*\d+\s*$/.test(raw)) throw new Error(`Biến môi trường ${name} phải là số nguyên >= 0, nhận: "${raw}"`);
      return [name, Number(raw)];
    }),
  );
}

module.exports = { ...loadPolicy(), DEFAULTS, loadPolicy };
