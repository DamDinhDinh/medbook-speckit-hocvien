// Menu dạng tab và trang Bảo mật. Không đổi logic của các view cũ.
import { state } from "./state.js";
import { api, el, escapeHtml, toast } from "./api.js";

const TABS = {
  patient: {
    patientView: ["statbar", "patientOffersPanel", "myAppointments"],
    patientOffersPanel: ["patientOffersPanel"],
    doctorList: ["doctorList", "slotList"],
    myAppointments: ["myAppointments", "myReschedules"],
    patientWaitlistPanel: ["patientWaitlistPanel"],
    patientNotificationsPanel: ["patientNotificationsPanel"],
  },
  staff: {
    staffView: ["statbar", "staffAppointments", "manageSlots"],
    staffAppointments: ["staffAppointments", "staffReschedules"],
    manageSlots: ["manageSlots"],
    staffWaitlistPanel: ["staffWaitlistPanel"],
    staffOffersPanel: ["staffOffersPanel"],
    staffNotificationsPanel: ["staffNotificationsPanel"],
  },
};
const EVENTS = {
  login_success: "Đăng nhập thành công", login_failed: "Đăng nhập thất bại", account_locked: "Tài khoản bị tạm khóa",
  code_failed_login: "Nhập sai mã đăng nhập", code_failed_register: "Nhập sai mã đăng ký", code_failed_reset: "Nhập sai mã đặt lại",
  registered: "Đăng ký tài khoản", password_reset: "Đặt lại mật khẩu", password_changed: "Đổi mật khẩu",
  logout: "Đăng xuất", logout_all: "Đăng xuất mọi thiết bị", session_revoked: "Thu hồi một phiên",
};
const BAD = new Set(["login_failed", "account_locked", "code_failed_login", "code_failed_register", "code_failed_reset"]);
let current = null;

const when = (value) => new Date(value).toLocaleString("vi-VN");
const list = (rows, render, empty) => (rows.length ? rows.map(render).join("") : `<div class="empty">${empty}</div>`);
const row = (title, meta, side = "") => `
  <article class="waitlist-item"><div class="waitlist-main"><p class="rail-title">${title}</p><p class="rail-meta">${meta}</p></div>${side}</article>`;

async function loadSecurity() {
  const staff = state.user.role === "staff";
  const [sessions, events] = await Promise.all([
    api("/api/auth/sessions"),
    api(staff ? "/api/auth/security-events" : "/api/auth/activity"),
  ]);
  el("sessionList").innerHTML = list(
    sessions,
    (s) => row(
      s.current ? "Phiên hiện tại" : "Phiên khác",
      `${escapeHtml(s.ip)} · ${escapeHtml((s.userAgent || "").slice(0, 60))}<br>Bắt đầu ${escapeHtml(when(s.createdAt))}`,
      s.current ? '<span class="chip chip--open">Đang dùng</span>' : `<button class="btn btn--danger btn--sm" data-revoke="${escapeHtml(s.id)}">Thu hồi</button>`,
    ),
    "Không có phiên nào.",
  );
  el("eventTitle").textContent = staff ? "Nhật ký bảo mật toàn hệ thống" : "Hoạt động gần đây của tôi";
  el("eventList").innerHTML = list(
    events,
    (e) => row(
      escapeHtml(EVENTS[e.event] || e.event),
      `${staff ? `${escapeHtml(e.email || "email không tồn tại")} · ` : ""}${escapeHtml(e.ip)} · ${escapeHtml(when(e.createdAt))}`,
      BAD.has(e.event) ? '<span class="chip chip--busy">Cảnh báo</span>' : "",
    ),
    "Chưa có sự kiện.",
  );
}

function apply(key) {
  if (!state.user) return;
  const security = key === "securityPanel";
  const roleView = el(state.user.role === "patient" ? "patientView" : "staffView");
  el("securityView").classList.toggle("hidden", !security);
  roleView.classList.toggle("hidden", security);
  if (security) {
    loadSecurity().catch((error) => toast(error.message));
  } else {
    const wanted = TABS[state.user.role][key];
    const panels = [...roleView.querySelectorAll(".panel, .statbar")];
    for (const panel of panels) {
      const match = wanted.some((id) => (id === "statbar" ? panel.classList.contains("statbar") : panel.id === id || panel.querySelector(`#${id}`)));
      panel.classList.toggle("tab-off", !match);
    }
    for (const cols of roleView.querySelectorAll(".cols")) {
      const visible = cols.querySelectorAll(":scope > .panel:not(.tab-off)").length;
      cols.classList.toggle("tab-off", visible === 0);
      cols.classList.toggle("cols--single", visible === 1);
    }
  }
  el("nav").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.scroll === key));
  current = key;
}

// main.js vẽ lại menu sau mỗi lần đăng nhập.
new MutationObserver(() => {
  if (!state.user || el("nav").querySelector('[data-scroll="securityPanel"]')) return;
  if (document.body.classList.contains("secure-mode")) {
    el("nav").insertAdjacentHTML("beforeend", '<button type="button" data-scroll="securityPanel">Bảo mật</button>');
  }
  current = state.user.role === "patient" ? "patientView" : "staffView";
  apply(current);
}).observe(el("nav"), { childList: true });

el("nav").addEventListener("click", (event) => {
  const button = event.target.closest("[data-scroll]");
  if (!button) return;
  apply(button.dataset.scroll);
  window.scrollTo({ top: 0 });
});

el("securityView").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-revoke], [data-logout-all]");
  if (!button) return;
  try {
    if (button.dataset.revoke) {
      await api(`/api/auth/sessions/${button.dataset.revoke}/revoke`, { method: "POST", body: "{}" });
      await loadSecurity();
      toast("Đã thu hồi phiên");
    } else {
      await api("/api/auth/logout-all", { method: "POST", body: "{}" });
      sessionStorage.removeItem("medbookToken");
      window.location.reload();
    }
  } catch (error) {
    toast(error.message);
  }
});

el("passwordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await api("/api/auth/change-password", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    form.reset();
    toast("Đã đổi mật khẩu, các phiên khác đã bị đăng xuất");
    await loadSecurity();
  } catch (error) {
    toast(error.message);
  }
});
