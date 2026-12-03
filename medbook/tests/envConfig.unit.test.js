// Unit test T02 `src/config/env.js` — kiểm tra đọc và validate cấu hình môi trường + múi giờ.
const test = require("node:test");
const assert = require("node:assert/strict");

const { DEFAULTS, loadConfig } = require("../src/config/env");

test("UT-E1 T02: dùng giá trị mặc định khi không truyền biến môi trường", () => {
  const cfg = loadConfig({});
  assert.deepEqual(cfg, {
    OFFER_TTL_MINUTES: 15,
    OFFER_MIN_LEAD_MINUTES: 30,
    OFFER_SWEEP_INTERVAL_MS: 15000,
    APP_TIMEZONE: "Asia/Ho_Chi_Minh",
  });
  assert.deepEqual(DEFAULTS, cfg);
});

test("UT-E2 T02: nhận giá trị hợp lệ có khoảng trắng và OFFER_MIN_LEAD_MINUTES = 0", () => {
  const cfg = loadConfig({
    OFFER_TTL_MINUTES: " 20 ",
    OFFER_MIN_LEAD_MINUTES: " 0 ",
    OFFER_SWEEP_INTERVAL_MS: " 5000 ",
    APP_TIMEZONE: " UTC ",
  });
  assert.deepEqual(cfg, {
    OFFER_TTL_MINUTES: 20,
    OFFER_MIN_LEAD_MINUTES: 0,
    OFFER_SWEEP_INTERVAL_MS: 5000,
    APP_TIMEZONE: "UTC",
  });
});

test("UT-E3 T02: từ chối giá trị không phải số nguyên cho các biến OFFER_*", () => {
  for (const [key, val] of [
    ["OFFER_TTL_MINUTES", "15.5"],
    ["OFFER_MIN_LEAD_MINUTES", "abc"],
    ["OFFER_SWEEP_INTERVAL_MS", ""],
  ]) {
    assert.throws(
      () => loadConfig({ [key]: val }),
      (err) => err instanceof Error && err.message.includes(key),
    );
  }
});

test("UT-E4 T02: từ chối giá trị dưới ngưỡng min (TTL >= 1, LEAD >= 0, SWEEP >= 1)", () => {
  assert.throws(() => loadConfig({ OFFER_TTL_MINUTES: "0" }), /OFFER_TTL_MINUTES/);
  assert.throws(() => loadConfig({ OFFER_SWEEP_INTERVAL_MS: "0" }), /OFFER_SWEEP_INTERVAL_MS/);
  assert.throws(() => loadConfig({ OFFER_MIN_LEAD_MINUTES: "-1" }), /OFFER_MIN_LEAD_MINUTES/);
});

test("UT-E5 T02: từ chối APP_TIMEZONE rỗng hoặc không thuộc IANA timezone", () => {
  assert.throws(() => loadConfig({ APP_TIMEZONE: "" }), /APP_TIMEZONE/);
  assert.throws(() => loadConfig({ APP_TIMEZONE: "   " }), /APP_TIMEZONE/);
  assert.throws(() => loadConfig({ APP_TIMEZONE: "Mars/Olympus" }), /APP_TIMEZONE/);
});
