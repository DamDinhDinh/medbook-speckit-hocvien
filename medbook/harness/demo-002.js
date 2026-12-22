// Dữ liệu demo: Huy giữ lịch +3 ngày và muốn khám sớm; Nhi chờ thường; Nam hủy một giờ sớm hơn.
const base = "http://localhost:4300/api";
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
// Chế độ secure: đăng nhập 2 bước bằng mật khẩu mẫu, lấy mã từ hộp thư demo.
const EMAILS = { 2: "mai.staff@medbook.local", 4: "huy@medbook.local", 5: "nhi@medbook.local", 6: "nam@medbook.local" };
const PASSWORD = process.env.SEED_PASSWORD || "Demo#Clinic2026";
const tokens = {};
let secure = false;
async function auth(user) {
  if (!secure) return { "X-Demo-User-Id": user };
  if (!tokens[user]) {
    const send = async (path, body) => {
      const res = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(path + ": " + json.error);
      return json.data;
    };
    const { challengeId } = await send("/auth/login", { email: EMAILS[user], password: PASSWORD });
    const mail = await (await fetch(base + "/auth/dev-mailbox?email=" + EMAILS[user])).json();
    const code = /\b\d{6}\b/.exec(mail.data[0].body)[0];
    tokens[user] = (await send("/auth/login/verify", { challengeId, code })).token;
  }
  return { Authorization: "Bearer " + tokens[user] };
}
async function call(path, user, body) {
  const res = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...(await auth(user)) }, body: JSON.stringify(body || {}) });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${json.error}`);
  return json.data;
}
const slot = (d, startTime, endTime) => call("/slots", 2, { doctorId: 1, date: day(d), startTime, endTime });
(async () => {
  secure = (await (await fetch(base + "/auth/config")).json()).data.mode === "secure";
  const later = await slot(3, "09:00", "09:30");
  const early = await slot(2, "08:00", "08:30");
  await slot(4, "10:00", "10:30");
  const huy = await call("/appointments", 4, { slotId: later.id });
  await call(`/appointments/${huy.id}/earlier-request`, 4);
  await call("/waiting-list", 5, { specializationId: 1 });
  const nam = await call("/appointments", 6, { slotId: early.id });
  await call(`/appointments/${nam.id}/cancel`, 6);
  console.log("ok");
})();
