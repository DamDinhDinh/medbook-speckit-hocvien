import { state, labels } from "../state.js";
import { api, el, escapeHtml, toast, updateMetric } from "../api.js";
import {
  appointmentChip,
  empty,
  formatDateRange,
  monogram,
  onClick,
  priorityChip,
  renderRail,
  waitlistStatusChip,
} from "../ui.js";

export async function loadSpecializations() {
  state.specializations = await api("/api/specializations");
  el("specializationFilter").innerHTML = [
    '<option value="">Tất cả chuyên khoa</option>',
    ...state.specializations.map(
      (item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`,
    ),
  ].join("");
}

export async function loadDoctors() {
  const params = new URLSearchParams();
  if (el("specializationFilter").value) {
    params.set("specializationId", el("specializationFilter").value);
  }
  if (el("doctorSearch").value.trim()) params.set("q", el("doctorSearch").value.trim());

  state.doctors = await api(`/api/doctors?${params.toString()}`);
  updateMetric("doctorMetric", state.doctors.length);
  updateMetric("staffDoctorMetric", state.doctors.length);
  updateMetric(
    "patientSlotMetric",
    state.doctors.reduce((sum, doctor) => sum + Number(doctor.availableSlots || 0), 0),
  );

  const list = el("doctorList");
  list.innerHTML = state.doctors.length
    ? state.doctors
        .map((doctor) => {
          const free = Number(doctor.availableSlots || 0);
          return `
            <article class="doctor">
              <span class="doctor-mono" aria-hidden="true">${escapeHtml(monogram(doctor.name))}</span>
              <div class="doctor-main">
                <span class="doctor-name">${escapeHtml(doctor.name)}</span>
                <p class="doctor-meta">${escapeHtml(doctor.specialization)} · Phòng ${escapeHtml(doctor.room)}</p>
              </div>
              <p class="doctor-slots num ${free ? "" : "is-empty"}">
                <b>${escapeHtml(free)}</b>giờ trống
              </p>
              <button class="btn btn--quiet btn--sm" data-doctor="${escapeHtml(doctor.id)}">
                Xem giờ
              </button>
            </article>
          `;
        })
        .join("")
    : empty("Không có bác sĩ nào khớp bộ lọc hiện tại.");

  onClick(list, "[data-doctor]", (button) => loadSlots(Number(button.dataset.doctor)));
}

export async function loadSlots(doctorId = state.selectedDoctorId) {
  if (!doctorId) return;
  state.selectedDoctorId = doctorId;

  const date = el("slotDate").value;
  const slots = await api(
    `/api/doctors/${doctorId}/slots${date ? `?date=${encodeURIComponent(date)}` : ""}`,
  );

  const doctor = state.doctors.find((item) => item.id === doctorId);
  el("slotHint").textContent = doctor
    ? `${doctor.name} · ${doctor.specialization} · Phòng ${doctor.room}`
    : "Khung giờ còn trống";

  const list = el("slotList");
  renderRail(list, slots, {
    emptyText: "Bác sĩ này không còn giờ trống cho lựa chọn hiện tại.",
    row: (slot) => ({
      state: "is-open",
      body: `
        <span class="rail-main">
          <span class="rail-title">${escapeHtml(slot.doctorName)}</span>
          <span class="rail-meta">Phòng ${escapeHtml(slot.room)} · ${escapeHtml(slot.specialization)}</span>
        </span>
        <span class="rail-actions">
          <button class="btn btn--primary btn--sm" data-book="${escapeHtml(slot.id)}">Giữ chỗ</button>
        </span>
      `,
    }),
  });

  onClick(list, "[data-book]", (button) => bookAppointment(Number(button.dataset.book)));
}

export async function bookAppointment(slotId) {
  await api("/api/appointments", {
    method: "POST",
    body: JSON.stringify({ slotId, type: el("appointmentType").value }),
  });
  toast("Đã giữ chỗ, chờ nhân viên xác nhận");
  await Promise.all([loadSlots(), loadMyAppointments(), loadDoctors()]);
}

export async function loadMyAppointments() {
  if (state.user.role !== "patient") return;

  const appointments = await api("/api/my-appointments");
  updateMetric(
    "myAppointmentMetric",
    appointments.filter((item) => item.status !== "cancelled").length,
  );

  const list = el("myAppointments");
  renderRail(list, appointments, {
    emptyText: "Bạn chưa có lịch hẹn nào. Chọn một bác sĩ để bắt đầu.",
    row: (item) => ({
      state:
        item.status === "cancelled"
          ? "is-off"
          : item.status === "confirmed"
            ? "is-done"
            : "is-pending",
      body: `
        <span class="rail-main">
          <span class="rail-title">${escapeHtml(item.doctorName)}</span>
          <span class="rail-meta">
            ${escapeHtml(item.specialization)} · Phòng ${escapeHtml(item.room)} · ${escapeHtml(labels[item.type])}
          </span>
        </span>
        <span class="rail-actions">
          ${appointmentChip(item.status)}
          ${
            item.status === "cancelled"
              ? ""
              : `<button class="btn btn--quiet btn--sm" data-move="${escapeHtml(item.id)}">Đổi giờ</button>
                 <button class="btn btn--quiet btn--sm" data-earlier="${escapeHtml(item.id)}">Khám sớm hơn</button>
                 <button class="btn btn--danger btn--sm" data-cancel="${escapeHtml(item.id)}">Hủy</button>`
          }
        </span>
      `,
    }),
  });

  onClick(list, "[data-cancel]", (button) => cancelAppointment(Number(button.dataset.cancel)));
}

export async function cancelAppointment(id) {
  await api(`/api/appointments/${id}/cancel`, { method: "POST", body: "{}" });
  toast("Đã hủy lịch hẹn");
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

/* ─────────────────────────────  Danh sách chờ & Đề xuất  ───────────────────────────── */

let offerCountdownTimer = null;

export function stopOfferCountdown() {
  if (offerCountdownTimer) {
    window.clearInterval(offerCountdownTimer);
    offerCountdownTimer = null;
  }
}

function formatRemaining(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function renderWaitlistOptions() {
  const specSelect = el("wlSpecialization");
  if (specSelect) {
    specSelect.innerHTML = state.specializations.length
      ? state.specializations
          .map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`)
          .join("")
      : '<option value="">Chưa có chuyên khoa</option>';
  }

  const docSelect = el("wlDoctor");
  if (docSelect) {
    docSelect.innerHTML = [
      '<option value="">Bất kỳ bác sĩ</option>',
      ...state.doctors.map(
        (doc) =>
          `<option value="${escapeHtml(doc.id)}">${escapeHtml(doc.name)} · ${escapeHtml(doc.specialization)}</option>`,
      ),
    ].join("");
  }
}

export async function createWaitingListEntry(event) {
  event.preventDefault();
  if (state.user?.role !== "patient") return;

  const specializationId = Number(el("wlSpecialization").value);
  const doctorVal = el("wlDoctor").value;
  const desiredDateFrom = el("wlDateFrom").value || null;
  const desiredDateTo = el("wlDateTo").value || null;

  await api("/api/waiting-list", {
    method: "POST",
    body: JSON.stringify({
      specializationId,
      doctorId: doctorVal ? Number(doctorVal) : null,
      preferredType: el("wlPreferredType").value,
      desiredDateFrom,
      desiredDateTo,
    }),
  });

  toast("Đã đăng ký vào danh sách chờ");
  el("wlDateFrom").value = "";
  el("wlDateTo").value = "";
  await loadMyWaitingList();
}

export async function loadMyWaitingList() {
  if (state.user?.role !== "patient") return;
  const userId = state.user.id;

  const entries = await api("/api/my-waiting-list");
  if (state.user?.id !== userId || state.user?.role !== "patient") return;
  const list = el("myWaitlist");

  list.innerHTML = entries.length
    ? entries
        .map((entry) => {
          const canCancel = entry.status === "waiting" || entry.status === "offered";
          return `
            <article class="waitlist-item">
              <div class="waitlist-main">
                <p class="rail-title">
                  ${escapeHtml(entry.specialization)} · ${escapeHtml(entry.doctorName || "Bất kỳ bác sĩ")}
                </p>
                <p class="rail-meta">
                  ${escapeHtml(labels[entry.preferredType] || entry.preferredType)} ·
                  <span class="mono">${escapeHtml(formatDateRange(entry.desiredDateFrom, entry.desiredDateTo))}</span>${entry.sourceAppointmentId ? " · <b>Khám sớm hơn lịch đang giữ</b>" : ""}
                </p>
              </div>
              <div class="rail-actions">
                ${priorityChip(entry.priority)}
                ${waitlistStatusChip(entry.status)}
                ${
                  canCancel
                    ? `<button class="btn btn--danger btn--sm" data-cancel-wl="${escapeHtml(entry.id)}">Hủy</button>`
                    : ""
                }
              </div>
            </article>
          `;
        })
        .join("")
    : empty("Bạn chưa có yêu cầu chờ nào.");

  onClick(list, "[data-cancel-wl]", (button) =>
    cancelWaitingListEntry(Number(button.dataset.cancelWl)),
  );
}

export async function cancelWaitingListEntry(id) {
  if (state.user?.role !== "patient") return;
  await api(`/api/waiting-list/${id}/cancel`, { method: "POST", body: "{}" });
  toast("Đã hủy yêu cầu chờ");
  await Promise.all([loadMyWaitingList(), loadMyOffers()]);
}

function updateOfferCountdowns(container) {
  const nodes = container.querySelectorAll("[data-expires-at]");
  if (!nodes.length) {
    stopOfferCountdown();
    return;
  }

  let activeCount = 0;
  nodes.forEach((card) => {
    const expiresAtMs = new Date(card.dataset.expiresAt).getTime();
    const remaining = expiresAtMs - Date.now();
    const timerEl = card.querySelector(".offer-countdown");
    if (Number.isNaN(expiresAtMs) || remaining <= 0) {
      if (timerEl) timerEl.textContent = "Đã hết hạn";
      card.classList.add("is-expired");
      card.querySelectorAll("button[data-accept-offer], button[data-decline-offer]").forEach((btn) => {
        btn.disabled = true;
      });
    } else {
      activeCount += 1;
      if (timerEl) timerEl.textContent = `Còn ${formatRemaining(remaining)}`;
    }
  });

  if (activeCount === 0) {
    stopOfferCountdown();
  }
  return activeCount > 0;
}

export async function loadMyOffers() {
  if (state.user?.role !== "patient") return;
  const userId = state.user.id;

  stopOfferCountdown();
  const offers = await api("/api/my-offers?status=pending");
  if (state.user?.id !== userId || state.user?.role !== "patient") return;
  const pendingOffers = offers.filter((offer) => offer.status === "pending");
  const list = el("patientOffers");

  list.innerHTML = pendingOffers.length
    ? pendingOffers
        .map(
          (offer) => `
          <article class="offer-card offer-card--pending" data-expires-at="${escapeHtml(offer.expiresAt)}">
            <div class="offer-main">
              <p class="rail-title">${escapeHtml(offer.doctorName)} · ${escapeHtml(offer.specialization)}</p>
              <p class="rail-meta">
                <span class="mono">${escapeHtml(offer.date)} ${escapeHtml(offer.startTime)}–${escapeHtml(offer.endTime)}</span>
                · Phòng ${escapeHtml(offer.room)} · ${escapeHtml(labels[offer.preferredType] || offer.preferredType)}
              </p>${offer.replacesLabel ? `
              <p class="rail-meta"><b>Thay cho lịch ${escapeHtml(offer.replacesLabel)}</b> (lịch cũ chỉ hủy khi bạn chấp nhận)</p>` : ""}
            </div>
            <div class="rail-actions">
              <span class="chip chip--pending offer-countdown num">Còn --:--</span>
              <button class="btn btn--primary btn--sm" data-accept-offer="${escapeHtml(offer.id)}">Chấp nhận</button>
              <button class="btn btn--danger btn--sm" data-decline-offer="${escapeHtml(offer.id)}">Từ chối</button>
            </div>
          </article>
        `,
        )
        .join("")
    : empty("Hiện chưa có đề xuất khung giờ nào đang chờ phản hồi.");

  const hasActiveOffer = updateOfferCountdowns(list);
  if (hasActiveOffer) {
    offerCountdownTimer = window.setInterval(() => updateOfferCountdowns(list), 1000);
  }

  onClick(list, "[data-accept-offer]", (button) =>
    acceptOffer(Number(button.dataset.acceptOffer)),
  );
  onClick(list, "[data-decline-offer]", (button) =>
    declineOffer(Number(button.dataset.declineOffer)),
  );
}

export async function acceptOffer(id) {
  if (state.user?.role !== "patient") return;
  await api(`/api/offers/${id}/accept`, { method: "POST", body: "{}" });
  toast("Đã chấp nhận đề xuất và đặt lịch thành công");
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

export async function declineOffer(id) {
  if (state.user?.role !== "patient") return;
  await api(`/api/offers/${id}/decline`, { method: "POST", body: "{}" });
  toast("Đã từ chối đề xuất");
  await Promise.all([loadMyOffers(), loadMyWaitingList(), loadPatientNotifications()]);
}

export async function loadPatientNotifications() {
  if (state.user?.role !== "patient") return;
  const userId = state.user.id;

  const notifications = await api("/api/notifications");
  if (state.user?.id !== userId || state.user?.role !== "patient") return;
  const unread = notifications.filter((item) => !item.isRead).length;
  const badge = el("patientUnreadBadge");
  if (badge) {
    badge.textContent = String(unread);
    badge.classList.toggle("hidden", unread === 0);
  }

  const list = el("patientNotifications");
  list.innerHTML = notifications.length
    ? notifications
        .map(
          (item) => `
          <article class="notif-item ${item.isRead ? "is-read" : "is-unread"}">
            <div class="notif-main">
              <p class="rail-title">${escapeHtml(item.title)}</p>
              <p class="rail-meta">${escapeHtml(item.message)}</p>
              <p class="notif-time mono">${escapeHtml(new Date(item.createdAt).toLocaleString("vi-VN"))}</p>
            </div>
            ${
              item.isRead
                ? '<span class="chip chip--off">Đã đọc</span>'
                : `<button class="btn btn--quiet btn--sm" data-read-notif="${escapeHtml(item.id)}">Đánh dấu đã đọc</button>`
            }
          </article>
        `,
        )
        .join("")
    : empty("Chưa có thông báo nào.");

  onClick(list, "[data-read-notif]", (button) =>
    markPatientNotificationRead(Number(button.dataset.readNotif)),
  );
}

export async function markPatientNotificationRead(id) {
  if (state.user?.role !== "patient") return;
  await api(`/api/notifications/${id}/read`, { method: "POST", body: "{}" });
  await loadPatientNotifications();
}
