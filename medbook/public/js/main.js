import { state } from "./state.js";
import { el, roleLabel, today, toast } from "./api.js";
import { empty as emptyState } from "./ui.js";
import {
  fillLoginFromQuickAccount,
  loadUsers,
  login,
  restoreSession,
  showLogin,
} from "./views/login.js";
import {
  createWaitingListEntry,
  loadDoctors,
  loadMyAppointments,
  loadMyOffers,
  loadMyWaitingList,
  loadPatientNotifications,
  loadSlots,
  loadSpecializations,
  renderWaitlistOptions,
  stopOfferCountdown,
} from "./views/patient.js";
import {
  createSlot,
  createStaffWaitingListEntry,
  loadManageSlots,
  loadStaffAppointments,
  loadStaffNotifications,
  loadStaffOffers,
  loadStaffWaitingList,
  renderSlotDoctorOptions,
  renderStaffWaitlistOptions,
  syncCreatePriorityReasonUI,
} from "./views/staff.js";

/* ─────────────────────────────  Giao diện sáng / tối  ───────────────────────────── */

function syncThemeButton(theme) {
  const dark = theme === "dark";
  el("themeLabel").textContent = dark ? "Giao diện sáng" : "Giao diện tối";
  el("themeToggle").setAttribute("aria-pressed", String(dark));
}

/** Mặc định là giao diện sáng; chỉ chuyển tối khi người dùng tự chọn. */
function activeTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function toggleTheme() {
  const next = activeTheme() === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("medbookTheme", next);
  syncThemeButton(next);
}

/* ─────────────────────────────  Khung ứng dụng  ───────────────────────────── */

const POLL_INTERVAL_MS = 15000;
let pollTimer = null;

function clearPollTimer() {
  if (pollTimer) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function stopPolling() {
  clearPollTimer();
  stopOfferCountdown();
}

export function startPolling() {
  // Chỉ reset pollTimer để không xóa offerCountdownTimer vừa được loadAll() khởi tạo.
  clearPollTimer();
  if (!state.user) return;

  pollTimer = window.setInterval(async () => {
    if (!state.user) {
      stopPolling();
      return;
    }
    try {
      if (state.user.role === "patient") {
        await Promise.all([loadMyOffers(), loadPatientNotifications()]);
      } else {
        await Promise.all([loadStaffNotifications(), loadStaffOffers()]);
      }
    } catch (error) {
      console.error("Polling failed:", error);
    }
  }, POLL_INTERVAL_MS);
}

const NAV = {
  patient: [
    ["patientView", "Tổng quan"],
    ["patientOffersPanel", "Đề xuất giờ"],
    ["doctorList", "Tìm bác sĩ"],
    ["myAppointments", "Lịch của tôi"],
    ["patientWaitlistPanel", "Danh sách chờ"],
    ["patientNotificationsPanel", "Thông báo"],
  ],
  staff: [
    ["staffView", "Tổng quan"],
    ["staffAppointments", "Lịch hẹn"],
    ["manageSlots", "Lịch làm việc"],
    ["staffWaitlistPanel", "Danh sách chờ"],
    ["staffOffersPanel", "Đề xuất"],
    ["staffNotificationsPanel", "Thông báo"],
  ],
};

function renderNav() {
  const nav = el("nav");
  nav.innerHTML = NAV[state.user.role]
    .map(
      ([target, label], index) =>
        `<button type="button" class="${index === 0 ? "active" : ""}" data-scroll="${target}">${label}</button>`,
    )
    .join("");

  nav.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      el(button.dataset.scroll).scrollIntoView({ behavior: "smooth", block: "start" });
      nav.querySelectorAll("button").forEach((node) => node.classList.remove("active"));
      button.classList.add("active");
    });
  });
}

function renderUserShell() {
  const patient = state.user.role === "patient";
  el("currentName").textContent = state.user.name;
  el("currentUser").textContent = state.user.email;
  el("roleBadge").textContent = roleLabel(state.user.role);
  el("pageTitle").textContent = patient ? "Đặt lịch khám" : "Điều phối trong ngày";
  el("patientView").classList.toggle("hidden", !patient);
  el("staffView").classList.toggle("hidden", patient);
  renderNav();
}

export async function loadAll() {
  el("apiStatus").textContent = "Đang đồng bộ";
  if (state.user.role === "patient") {
    await Promise.all([
      loadDoctors(),
      loadMyAppointments(),
      loadMyWaitingList(),
      loadMyOffers(),
      loadPatientNotifications(),
    ]);
  } else {
    await Promise.all([
      loadStaffAppointments(),
      loadManageSlots(),
      loadStaffWaitingList(),
      loadStaffOffers(),
      loadStaffNotifications(),
    ]);
  }
  el("apiStatus").textContent = "Đã kết nối";
}

export async function loadAfterLogin() {
  renderUserShell();
  if (state.user.role === "patient") {
    el("slotList").innerHTML = emptyState("Chọn một bác sĩ để xem khung giờ còn trống.");
  }
  if (el("specializationFilter")) el("specializationFilter").value = "";
  if (el("doctorSearch")) el("doctorSearch").value = "";
  await loadSpecializations();
  await loadDoctors();
  renderSlotDoctorOptions();
  renderWaitlistOptions();
  renderStaffWaitlistOptions();
  await loadAll();
  startPolling();
}

/* Mọi handler đều đi qua đây để lỗi API hiện thành toast thay vì im lặng. */
function guard(handler) {
  return async (event) => {
    try {
      await handler(event);
    } catch (error) {
      toast(error.message);
    }
  };
}

function bindEvents() {
  el("quickAccount").addEventListener("change", fillLoginFromQuickAccount);
  el("loginForm").addEventListener("submit", guard((event) => login(event, loadAfterLogin)));
  el("logoutBtn").addEventListener("click", () => {
    stopPolling();
    showLogin();
  });
  el("themeToggle").addEventListener("click", toggleTheme);

  el("searchDoctorsBtn").addEventListener("click", guard(loadDoctors));
  el("specializationFilter").addEventListener("change", guard(loadDoctors));
  el("doctorSearch").addEventListener("keydown", (event) => {
    if (event.key === "Enter") guard(loadDoctors)(event);
  });
  el("slotDate").addEventListener("change", guard(() => loadSlots()));
  el("refreshMyAppointments").addEventListener("click", guard(loadMyAppointments));
  el("waitlistForm").addEventListener("submit", guard(createWaitingListEntry));
  el("refreshMyWaitlist").addEventListener("click", guard(loadMyWaitingList));
  el("refreshMyOffers").addEventListener("click", guard(loadMyOffers));
  el("refreshPatientNotifications").addEventListener("click", guard(loadPatientNotifications));

  el("staffDate").addEventListener("change", guard(loadAll));
  el("loadStaffAppointments").addEventListener("click", guard(loadStaffAppointments));
  el("refreshManageSlots").addEventListener("click", guard(loadManageSlots));
  el("slotForm").addEventListener("submit", guard(createSlot));
  el("filterStaffWaitlist").addEventListener("click", guard(loadStaffWaitingList));
  el("staffWaitlistForm").addEventListener("submit", guard(createStaffWaitingListEntry));
  el("staffWlCreateReasonSelect").addEventListener("change", syncCreatePriorityReasonUI);
  el("staffOfferStatus").addEventListener("change", guard(loadStaffOffers));
  el("refreshStaffOffers").addEventListener("click", guard(loadStaffOffers));
  el("refreshStaffNotifications").addEventListener("click", guard(loadStaffNotifications));

  window.addEventListener("medbook:reload", guard(loadAll));
}

async function boot() {
  try {
    el("slotDate").value = today();
    el("staffDate").value = today();
    el("newSlotDate").value = today();
    syncThemeButton(activeTheme());

    await loadUsers();
    bindEvents();

    if (await restoreSession()) {
      await loadAfterLogin();
    } else {
      showLogin();
    }
  } catch (error) {
    toast(error.message);
  }
}

if (!globalThis.__MEDBOOK_SKIP_BOOT__) {
  boot();
}
