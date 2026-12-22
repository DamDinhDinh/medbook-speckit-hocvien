// 003-secure-auth: đăng nhập 2 bước, đăng ký, quên mật khẩu. Chỉ hoạt động khi AUTH_MODE=secure.
import { api, el, escapeHtml, toast } from "./api.js";

const post = (path, body) => api(`/api/auth/${path}`, { method: "POST", body: JSON.stringify(body || {}) });
let devMailbox = false;
let pending = null; // { flow, challengeId, email }
let timer = null;

const field = (name, label, type, extra = "") => `
  <label class="field"><span class="field-label">${label}</span>
    <input name="${name}" type="${type}" ${extra} required /></label>`;

const newPasswordFields = (label) => `
  ${field("password", label, "password", 'autocomplete="new-password" data-strength maxlength="128"')}
  <div class="strength" aria-live="polite"><span></span><span></span><span></span><span></span><span></span></div>
  <p class="field-note">Ít nhất 10 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt và không chứa tên email.</p>`;

const screens = {
  login: {
    title: "Đăng nhập",
    note: "Bước 1/2: mật khẩu. Sau đó nhập mã 6 số.",
    fields: () => field("email", "Email", "email", 'autocomplete="username"') + field("password", "Mật khẩu", "password", 'autocomplete="current-password"'),
    button: "Tiếp tục",
    links: [["forgot", "Quên mật khẩu?"]],
  },
  register: {
    title: "Tạo tài khoản bệnh nhân",
    note: "Email được xác nhận bằng mã 6 số.",
    fields: () =>
      field("name", "Họ và tên", "text", 'autocomplete="name"') +
      field("phone", "Số điện thoại", "tel", 'autocomplete="tel"') +
      field("email", "Email", "email", 'autocomplete="username"') +
      newPasswordFields("Mật khẩu"),
    button: "Gửi mã xác nhận",
    links: [],
  },
  forgot: {
    title: "Quên mật khẩu",
    note: "Nhập email, chúng tôi gửi mã đặt lại.",
    fields: () => field("email", "Email", "email", 'autocomplete="username"'),
    button: "Gửi mã",
    links: [["login", "Quay lại đăng nhập"]],
  },
  code: {
    title: "Nhập mã xác nhận",
    note: "",
    fields: () =>
      field("code", "Mã 6 số", "text", 'class="code-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"') +
      (pending.flow === "reset" ? newPasswordFields("Mật khẩu mới") : ""),
    button: "Xác nhận",
    links: [["login", "Làm lại từ đầu"]],
  },
};

function show(name) {
  const screen = screens[name];
  const note = name === "code" ? `Mã đã gửi tới ${escapeHtml(pending.email)} nếu yêu cầu hợp lệ.` : screen.note;
  el("authCard").innerHTML = `
    <div class="auth-tabs">
      <button type="button" data-screen="login" class="${name === "login" ? "active" : ""}">Đăng nhập</button>
      <button type="button" data-screen="register" class="${name === "register" ? "active" : ""}">Đăng ký</button>
    </div>
    <form id="authForm" class="auth-form" data-name="${name}" novalidate>
      <header class="auth-form-head"><h2>${screen.title}</h2><p>${note}</p></header>
      ${screen.fields()}
      <p id="authError" class="auth-error hidden" role="alert"></p>
      <button type="submit" class="btn btn--primary btn--block">${screen.button}</button>
      ${name === "code" ? '<p class="field-note">Mã còn hiệu lực <b id="codeTimer"></b></p>' : ""}
      <p class="auth-links">${screen.links.map(([to, text]) => `<button type="button" class="link" data-screen="${to}">${text}</button>`).join("")}</p>
      ${name === "code" && devMailbox ? '<button type="button" class="btn btn--quiet btn--block" data-mailbox>Mở hộp thư demo</button><div id="mailbox"></div>' : ""}
    </form>`;
  el("authForm").querySelector("input")?.focus();
  if (name !== "code") window.clearInterval(timer);
}

function startCountdown(seconds) {
  window.clearInterval(timer);
  const end = Date.now() + seconds * 1000;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    const node = el("codeTimer");
    if (node) node.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  };
  tick();
  timer = window.setInterval(tick, 1000);
}

function awaitCode(flow, data, email) {
  pending = { flow, challengeId: data.challengeId, email };
  show("code");
  startCountdown(data.expiresInSeconds);
}

async function finish(token) {
  sessionStorage.setItem("medbookToken", token);
  const user = await api("/api/me");
  localStorage.setItem("medbookUserId", String(user.id));
  window.location.reload();
}

async function submit(name, values) {
  if (name === "login") return awaitCode("login", await post("login", values), values.email);
  if (name === "register") return awaitCode("register", await post("register", values), values.email);
  if (name === "forgot") return awaitCode("reset", await post("forgot", values), values.email);
  const body = { challengeId: pending.challengeId, ...values };
  if (pending.flow === "login") return finish((await post("login/verify", body)).token);
  if (pending.flow === "register") return finish((await post("register/verify", body)).token);
  await post("reset", body);
  show("login");
  toast("Đã đặt lại mật khẩu, mời đăng nhập");
}

function bindCard(card) {
  card.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector("[type=submit]");
    const error = el("authError");
    error.classList.add("hidden");
    button.disabled = true;
    try {
      await submit(form.dataset.name, Object.fromEntries(new FormData(form)));
    } catch (failure) {
      error.textContent = failure.message;
      error.classList.remove("hidden");
    } finally {
      button.disabled = false;
    }
  });
  card.addEventListener("click", async (event) => {
    const target = event.target.closest("[data-screen], [data-mailbox]");
    if (!target) return;
    if (target.dataset.screen) return show(target.dataset.screen);
    const mails = await api(`/api/auth/dev-mailbox?email=${encodeURIComponent(pending.email)}`);
    el("mailbox").innerHTML = mails.length
      ? mails.slice(0, 2).map((mail) => `<article class="mail"><b>${escapeHtml(mail.subject)}</b><p>${escapeHtml(mail.body)}</p></article>`).join("")
      : '<p class="field-note">Hộp thư trống.</p>';
  });
  card.addEventListener("input", (event) => {
    if (!event.target.matches("[data-strength]")) return;
    const value = event.target.value;
    const score = [value.length >= 10, /[a-z]/.test(value), /[A-Z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length;
    card.querySelectorAll(".strength span").forEach((bar, i) => bar.classList.toggle("on", i < score));
  });
}

async function boot() {
  const config = await api("/api/auth/config");
  if (config.mode !== "secure") return;
  devMailbox = config.devMailbox;
  document.body.classList.add("secure-mode");
  const side = document.querySelector(".auth-formside");
  el("loginForm").classList.add("hidden");
  side.insertAdjacentHTML("beforeend", '<div id="authCard" class="auth-card"></div>');
  bindCard(el("authCard"));
  show("login");

  el("logoutBtn").addEventListener("click", async () => {
    try {
      await post("logout");
    } finally {
      sessionStorage.removeItem("medbookToken");
      window.location.reload();
    }
  });
}

boot().catch((error) => toast(error.message));
