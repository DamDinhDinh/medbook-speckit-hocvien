// Giai đoạn 2: đóng vai người tấn công.
const h = require("./helpers/auth");
const test = require("node:test");
const assert = require("node:assert/strict");
const { rateLimit } = require("../src/middleware/security");
const { loadAuthPolicy } = require("../src/config/authPolicy");

h.setup(test);

const many = (n, work) => Promise.all(Array.from({ length: n }, (_, i) => work(i)));
const statuses = (results) => results.map((r) => r.status);
const count = async (sql, params) => (await h.pool.query(sql, params)).rows[0].c;
const user = { name: "Người Mới", phone: "0987654321", email: "moi@example.test", password: h.NEW_PASSWORD };

test("HARD-A01 SA-BR-07: 20 lần dò mật khẩu song song vẫn bị khóa đúng ngưỡng", async () => {
  const results = await many(20, () => h.post("login", { email: h.AN, password: "sai" }));
  assert.ok(statuses(results).every((s) => s === 401));
  assert.equal((await h.post("login", { email: h.AN, password: h.PASSWORD })).status, 401);
  assert.equal(await count("select count(*)::int as c from auth_events where event = 'account_locked'"), 1);
});

test("HARD-A02 SA-BR-05: 30 lần đoán mã song song chỉ được tính 5 lần", async () => {
  const challenge = await h.startLogin();
  await many(30, () => h.post("login/verify", { ...challenge, code: h.wrongCode(challenge.code) }));
  assert.equal(await count("select attempts::int as c from auth_challenges where id = $1", [challenge.challengeId]), 5);
  assert.equal((await h.post("login/verify", challenge)).status, 400);
});

test("HARD-A03 SA-BR-05: gửi mã đúng 10 lần song song chỉ tạo một phiên", async () => {
  const challenge = await h.startLogin();
  const results = await many(10, () => h.post("login/verify", challenge));
  assert.equal(statuses(results).filter((s) => s === 200).length, 1);
  assert.equal(await count("select count(*)::int as c from auth_sessions"), 1);
});

test("HARD-A04 SA-BR-06: 10 yêu cầu mã song song chỉ một lần được gửi", async () => {
  const results = await many(10, () => h.post("forgot", { email: h.AN }));
  assert.equal(statuses(results).filter((s) => s === 200).length, 1);
  assert.equal(await count("select count(*)::int as c from mail_outbox where email = $1", [h.AN]), 1);
});

test("HARD-A05 SA-BR-05 SA-BR-16: xin mã mới liên tục không được cấp thêm lượt đoán vô hạn", async () => {
  const skipCooldown = () => h.pool.query("update auth_challenges set created_at = created_at - interval '2 minutes'");
  let last;
  for (let round = 0; round < 3; round += 1) {
    await skipCooldown();
    const started = await h.post("forgot", { email: h.AN });
    last = { challengeId: started.data.challengeId, code: await h.lastCode(h.AN), password: h.NEW_PASSWORD };
    if (round < 2) {
      for (let i = 0; i < 5; i += 1) await h.post("reset", { ...last, code: h.wrongCode(last.code) });
    }
  }
  // Đã sai 10 lần trong một giờ: kể cả mã đúng của vòng thứ 3 cũng bị từ chối.
  assert.equal((await h.post("reset", last)).status, 400);
});

test("HARD-A06: mã của luồng này không dùng được cho luồng khác; mã cũ chết khi có mã mới", async () => {
  const login = await h.startLogin();
  assert.equal((await h.post("reset", { ...login, password: h.NEW_PASSWORD })).status, 400);
  assert.equal((await h.post("register/verify", login)).status, 400);
  await h.pool.query("update auth_challenges set created_at = created_at - interval '2 minutes'");
  const newer = await h.startLogin();
  assert.equal((await h.post("login/verify", login)).status, 400);
  assert.equal((await h.post("login/verify", newer)).status, 200);
});

test("HARD-A07 SA-BR-03: mật khẩu mới yếu không đốt mất mã đặt lại", async () => {
  const started = await h.post("forgot", { email: h.AN });
  const body = { challengeId: started.data.challengeId, code: await h.lastCode(h.AN) };
  assert.equal((await h.post("reset", { ...body, password: "yeu" })).status, 400);
  assert.equal((await h.post("reset", { ...body, password: h.NEW_PASSWORD })).status, 200);
});

test("HARD-A08: kiểu dữ liệu độc, SQL injection, JSON hỏng, body quá lớn không gây 500", async () => {
  const payloads = [{}, { email: ["a@b.co"] }, { email: { $ne: null }, password: 1 }, { email: "' or 1=1 --", password: "x" },
    { email: h.AN, password: ["x"] }, { challengeId: {}, code: [] }, { challengeId: "x'; drop table users; --", code: "123456" }];
  for (const path of ["login", "login/verify", "register", "register/verify", "forgot", "reset"]) {
    for (const body of payloads) {
      const res = await h.post(path, body);
      assert.ok(res.status < 500, `${path} ${JSON.stringify(body)} -> ${res.status}`);
    }
  }
  assert.equal((await h.post("login", { email: h.AN, password: "x".repeat(40_000) })).status, 413);
});

test("HARD-A09 SA-BR-17: JSON sai cú pháp trả 400, không lộ chi tiết", async () => {
  const { app } = require("../server");
  const server = app.listen(0);
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/login`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{hỏng",
  });
  const json = await res.json();
  server.close();
  assert.equal(res.status, 400);
  assert.doesNotMatch(json.error, /JSON|position|token/i);
});

test("HARD-A10 SA-BR-10: token sửa một ký tự, hết hạn hoặc sai định dạng đều 401", async () => {
  const token = await h.signIn();
  const tampered = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
  assert.equal((await h.me(tampered)).status, 401);
  assert.equal((await h.call("GET", "/api/me", { headers: { Authorization: token } })).status, 401);
  await h.pool.query("update auth_sessions set expires_at = now()");
  assert.equal((await h.me(token)).status, 401);
});

test("HARD-A11: hai người cùng đăng ký một email, chỉ một tài khoản được tạo", async () => {
  const started = await h.post("register", user);
  const code = await h.lastCode(user.email);
  const results = await many(5, () => h.post("register/verify", { challengeId: started.data.challengeId, code }));
  assert.equal(statuses(results).filter((s) => s === 200).length, 1);
  assert.ok(statuses(results).every((s) => s < 500));
  assert.equal(await count("select count(*)::int as c from users where email = $1", [user.email]), 1);
  assert.equal(await count("select count(*)::int as c from patients"), 6);
});

test("HARD-A12: email không phân biệt hoa thường và khoảng trắng", async () => {
  assert.equal((await h.post("login", { email: `  ${h.AN.toUpperCase()} `, password: h.PASSWORD })).status, 200);
});

test("HARD-A13 RS-BR-01: tài khoản mới không đụng được dữ liệu người khác", async () => {
  const started = await h.post("register", user);
  const done = await h.post("register/verify", { challengeId: started.data.challengeId, code: await h.lastCode(user.email) });
  const token = done.data.token;
  assert.equal((await h.call("POST", "/api/appointments/1/cancel", { token, body: {} })).status, 403);
  assert.equal((await h.call("POST", "/api/appointments/1/reschedule", { token, body: { slotId: 5 } })).status, 403);
  assert.equal((await h.call("GET", "/api/appointments", { token })).status, 403);
});

test("HARD-A14 SA-BR-12 SA-BR-14: giới hạn theo IP và header bảo mật", async () => {
  const limiter = rateLimit(3);
  const seen = [];
  for (let i = 0; i < 5; i += 1) limiter({ ip: "1.2.3.4" }, {}, (error) => seen.push(error?.statusCode || 200));
  assert.deepEqual(seen, [200, 200, 200, 429, 429]);
  const res = await h.call("GET", "/api/auth/config");
  assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-powered-by"), null);
});

test("HARD-A15: cấu hình sai bị từ chối ngay khi khởi động", () => {
  assert.equal(loadAuthPolicy({}).AUTH_MODE, "demo");
  assert.equal(loadAuthPolicy({}).DEV_MAILBOX, false);
  for (const env of [{ AUTH_MODE: "Secure" }, { CODE_TTL_MINUTES: "0" }, { AUTH_SECRET: "ngan" }]) {
    assert.throws(() => loadAuthPolicy(env), JSON.stringify(env));
  }
});
