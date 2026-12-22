// Giai đoạn 1: theo Acceptance Criteria của specs/003-secure-auth.
const h = require("./helpers/auth");
const test = require("node:test");
const assert = require("node:assert/strict");

h.setup(test);

const newUser = { name: "Vũ Thị Mới", phone: "0912345678", email: "moi@example.test", password: h.NEW_PASSWORD };

test("AC-31.1 SA-BR-04 SA-BR-15: đúng mật khẩu chỉ nhận challenge, mã 6 số gửi qua hộp thư, DB chỉ lưu băm", async () => {
  const res = await h.post("login", { email: h.AN, password: h.PASSWORD });
  assert.equal(res.status, 200, res.error);
  assert.ok(res.data.challengeId);
  assert.equal(res.data.token, undefined);
  const code = await h.lastCode(h.AN);
  assert.match(code, /^\d{6}$/);
  const { rows } = await h.pool.query("select code_hash from auth_challenges");
  assert.match(rows[0].code_hash, /^[0-9a-f]{64}$/);
  assert.ok(!rows[0].code_hash.includes(code));
});

test("AC-31.2 SA-BR-10: đúng mã nhận token, DB không lưu token thô", async () => {
  const token = await h.signIn();
  assert.equal((await h.me(token)).data.email, h.AN);
  const { rows } = await h.pool.query("select token_hash from auth_sessions");
  assert.notEqual(rows[0].token_hash, token);
});

test("AC-31.3 SA-BR-08: sai mật khẩu và email lạ trả lời giống nhau", async () => {
  const wrong = await h.post("login", { email: h.AN, password: "sai-mat-khau" });
  const unknown = await h.post("login", { email: "la@example.test", password: "sai-mat-khau" });
  assert.equal(wrong.status, 401);
  assert.deepEqual([unknown.status, unknown.error], [wrong.status, wrong.error]);
});

test("AC-31.4 SA-BR-07: sai 5 lần thì khóa dù sau đó nhập đúng, chủ tài khoản được báo", async () => {
  for (let i = 0; i < 5; i += 1) await h.post("login", { email: h.AN, password: "sai" });
  assert.equal((await h.post("login", { email: h.AN, password: h.PASSWORD })).status, 401);
  assert.match(await h.lastMail(h.AN), /khóa 15 phút/);
  await h.pool.query("update users set locked_until = now() - interval '1 second' where email = $1", [h.AN]);
  assert.equal((await h.post("login", { email: h.AN, password: h.PASSWORD })).status, 200);
});

test("AC-31.5 SA-BR-05: mã sai, hết hạn hoặc đã dùng đều 400", async () => {
  const first = await h.startLogin();
  assert.equal((await h.post("login/verify", { ...first, code: h.wrongCode(first.code) })).status, 400);
  assert.equal((await h.post("login/verify", first)).status, 200);
  assert.equal((await h.post("login/verify", first)).status, 400);
  const second = await h.startLogin();
  await h.pool.query("update auth_challenges set expires_at = now() where id = $1", [second.challengeId]);
  assert.equal((await h.post("login/verify", second)).status, 400);
});

test("AC-31.6 SA-BR-05: sai mã 5 lần thì mã đúng cũng bị từ chối", async () => {
  const challenge = await h.startLogin();
  for (let i = 0; i < 5; i += 1) await h.post("login/verify", { ...challenge, code: h.wrongCode(challenge.code) });
  assert.equal((await h.post("login/verify", challenge)).status, 400);
});

test("AC-31.7 SA-BR-01: header demo, đăng nhập demo và danh sách tài khoản bị vô hiệu", async () => {
  assert.equal((await h.call("GET", "/api/me", { headers: { "X-Demo-User-Id": "2" } })).status, 401);
  assert.equal((await h.call("GET", "/api/appointments", { headers: { "X-Demo-User-Id": "2" } })).status, 401);
  assert.equal((await h.call("POST", "/api/demo-login", { body: { email: h.AN, password: "demo123" } })).status, 403);
  assert.deepEqual((await h.call("GET", "/api/demo-users")).data, []);
});

test("AC-32.1 SA-BR-02: đăng ký, nhập mã, thành bệnh nhân và đặt lịch được", async () => {
  const started = await h.post("register", newUser);
  assert.equal(started.status, 200, started.error);
  const done = await h.post("register/verify", { challengeId: started.data.challengeId, code: await h.lastCode(newUser.email) });
  assert.equal(done.status, 200, done.error);
  const user = (await h.me(done.data.token)).data;
  assert.equal(user.role, "patient");
  assert.ok(user.patientId > 5);
  const booked = await h.call("POST", "/api/appointments", { token: done.data.token, body: { slotId: 5 } });
  assert.equal(booked.status, 201, booked.error);
  const { rows } = await h.pool.query("select password_hash, demo_password from users where email = $1", [newUser.email]);
  assert.match(rows[0].password_hash, /^scrypt\$/);
  assert.ok(!rows[0].password_hash.includes(newUser.password));
  assert.notEqual(rows[0].demo_password, "demo123");
});

test("AC-32.2 SA-BR-03: mật khẩu yếu hoặc dữ liệu sai bị 400", async () => {
  const bad = [
    { password: "Ngan#1a" }, { password: "khongcochuhoa#123" }, { password: "KhongCoKyTu123" },
    { password: "Moi#Matkhau123" }, { email: "khong-phai-email" }, { phone: "abc" }, { name: " " },
  ];
  for (const patch of bad) {
    assert.equal((await h.post("register", { ...newUser, ...patch })).status, 400, JSON.stringify(patch));
  }
});

test("AC-32.3 SA-BR-08: đăng ký email đã có trả lời giống hệt, không tạo tài khoản", async () => {
  const res = await h.post("register", { ...newUser, email: h.AN });
  assert.equal(res.status, 200);
  assert.ok(res.data.challengeId);
  assert.equal(await h.lastCode(h.AN), undefined);
  const { rows } = await h.pool.query("select count(*)::int as c from users");
  assert.equal(rows[0].c, 8);
});

test("AC-32.4 SA-BR-09: client gửi role=staff vẫn chỉ là patient", async () => {
  const started = await h.post("register", { ...newUser, role: "staff", patientId: 1 });
  const done = await h.post("register/verify", { challengeId: started.data.challengeId, code: await h.lastCode(newUser.email) });
  const user = (await h.me(done.data.token)).data;
  assert.equal(user.role, "patient");
  assert.notEqual(user.patientId, 1);
});

test("AC-33.1 SA-BR-11: đặt lại mật khẩu, mật khẩu cũ hỏng, phiên cũ bị thu hồi", async () => {
  const oldToken = await h.signIn();
  const started = await h.post("forgot", { email: h.AN });
  const res = await h.post("reset", { challengeId: started.data.challengeId, code: await h.lastCode(h.AN), password: h.NEW_PASSWORD });
  assert.equal(res.status, 200, res.error);
  assert.equal((await h.me(oldToken)).status, 401);
  assert.equal((await h.post("login", { email: h.AN, password: h.PASSWORD })).status, 401);
  assert.equal((await h.post("login", { email: h.AN, password: h.NEW_PASSWORD })).status, 200);
});

test("AC-33.2 SA-BR-08: quên mật khẩu với email lạ cũng trả 200", async () => {
  const res = await h.post("forgot", { email: "la@example.test" });
  assert.equal(res.status, 200);
  assert.ok(res.data.challengeId);
  assert.equal(await h.lastCode("la@example.test"), undefined);
});

test("AC-33.3 SA-BR-06: xin mã lại ngay bị 429", async () => {
  await h.post("forgot", { email: h.AN });
  assert.equal((await h.post("forgot", { email: h.AN })).status, 429);
});

test("AC-34.1: đăng xuất thì token hết dùng được", async () => {
  const token = await h.signIn();
  assert.equal((await h.post("logout", {}, token)).status, 200);
  assert.equal((await h.me(token)).status, 401);
});

test("AC-34.2 SA-BR-10: thu hồi phiên; không thu hồi được phiên người khác", async () => {
  const [a, b, other] = [await h.signIn(), await h.signIn(), await h.signIn(h.MAI)];
  const sessions = (await h.call("GET", "/api/auth/sessions", { token: a })).data;
  assert.equal(sessions.length, 2);
  const second = sessions.find((s) => !s.current).id;
  assert.equal((await h.post(`sessions/${second}/revoke`, {}, other)).status, 404);
  assert.equal((await h.post(`sessions/${second}/revoke`, {}, a)).status, 200);
  assert.equal((await h.me(b)).status, 401);
  await h.post("logout-all", {}, a);
  assert.equal((await h.me(a)).status, 401);
  assert.equal((await h.me(other)).status, 200);
});

test("AC-34.3 SA-BR-11: đổi mật khẩu cần mật khẩu cũ và thu hồi phiên khác", async () => {
  const [a, b] = [await h.signIn(), await h.signIn()];
  assert.equal((await h.post("change-password", { currentPassword: "sai", newPassword: h.NEW_PASSWORD }, a)).status, 400);
  assert.equal((await h.post("change-password", { currentPassword: h.PASSWORD, newPassword: h.NEW_PASSWORD }, a)).status, 200);
  assert.equal((await h.me(a)).status, 200);
  assert.equal((await h.me(b)).status, 401);
});

test("AC-35.1 SA-BR-13: nhật ký của mình, nhân viên xem tất cả, không chứa bí mật", async () => {
  await h.post("login", { email: h.AN, password: "bi-mat-go-nham" });
  const patient = await h.signIn();
  const staff = await h.signIn(h.MAI);
  const mine = await h.call("GET", "/api/auth/activity", { token: patient });
  assert.ok(mine.data.every((e) => e.email === h.AN) && mine.data.length >= 2);
  assert.equal((await h.call("GET", "/api/auth/security-events", { token: patient })).status, 403);
  const all = await h.call("GET", "/api/auth/security-events", { token: staff });
  assert.ok(all.data.some((e) => e.email === h.MAI));
  assert.ok(!JSON.stringify(all.data).includes("bi-mat-go-nham"));
});
