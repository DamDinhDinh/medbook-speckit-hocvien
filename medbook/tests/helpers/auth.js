// Phải require trước server để AUTH_MODE có hiệu lực.
process.env.AUTH_MODE = "secure";
process.env.DEV_MAILBOX = "true";
process.env.SEED_PASSWORD = "Test#Clinic2026";
process.env.AUTH_IP_LIMIT_PER_MINUTE = "100000";

const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../../server");

const PASSWORD = process.env.SEED_PASSWORD;
const NEW_PASSWORD = "Another#Pass99";
const AN = "an@medbook.local";
const MAI = "mai.staff@medbook.local";
let base;
let server;

function setup(test) {
  test.before(async () => {
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  test.beforeEach(async () => {
    await migrateAndSeed({ reset: true });
  });
  test.after(async () => {
    server.close();
    await pool.end();
  });
}

async function call(method, path, { body, token, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  return { status: response.status, data: json.data, error: json.error, headers: response.headers };
}
const post = (path, body, token) => call("POST", `/api/auth/${path}`, { body, token });

const lastMail = async (email) =>
  (await pool.query("select body from mail_outbox where email = $1 order by id desc limit 1", [email])).rows[0]?.body || "";
const lastCode = async (email) => /\b(\d{6})\b/.exec(await lastMail(email))?.[1];
const wrongCode = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

async function startLogin(email = AN, password = PASSWORD) {
  const res = await post("login", { email, password });
  assert.equal(res.status, 200, res.error);
  return { challengeId: res.data.challengeId, code: await lastCode(email) };
}

async function signIn(email = AN, password = PASSWORD) {
  const res = await post("login/verify", await startLogin(email, password));
  assert.equal(res.status, 200, res.error);
  return res.data.token;
}

const me = (token) => call("GET", "/api/me", { token });

module.exports = {
  setup, call, post, pool, lastMail, lastCode, wrongCode, startLogin, signIn, me,
  PASSWORD, NEW_PASSWORD, AN, MAI,
};
