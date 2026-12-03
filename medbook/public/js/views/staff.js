import { state, labels } from "../state.js";
import { api, el, escapeHtml, toast, updateMetric } from "../api.js";
import { appointmentChip, empty, onClick, renderRail, slotChip } from "../ui.js";

export function renderSlotDoctorOptions() {
  el("slotDoctor").innerHTML = state.doctors.length
    ? state.doctors
        .map(
          (doctor) =>
            `<option value="${escapeHtml(doctor.id)}">${escapeHtml(doctor.name)} · ${escapeHtml(doctor.specialization)}</option>`,
        )
        .join("")
    : '<option value="">Chưa có bác sĩ</option>';
}

export async function loadStaffAppointments() {
  if (state.user.role !== "staff") return;

  const date = el("staffDate").value;
  const appointments = await api(
    `/api/appointments${date ? `?date=${encodeURIComponent(date)}` : ""}`,
  );
  updateMetric("staffAppointmentMetric", appointments.length);

  const list = el("staffAppointments");
  renderRail(list, appointments, {
    emptyText: "Không có lịch hẹn nào trong ngày đã chọn.",
    row: (item) => ({
      state:
        item.status === "cancelled"
          ? "is-off"
          : item.status === "confirmed"
            ? "is-done"
            : "is-pending",
      body: `
        <span class="rail-main">
          <span class="rail-title">${escapeHtml(item.patientName)} · ${escapeHtml(item.doctorName)}</span>
          <span class="rail-meta">
            <span class="mono">${escapeHtml(item.patientPhone)}</span>
            · Phòng ${escapeHtml(item.room)} · ${escapeHtml(labels[item.type])}
          </span>
        </span>
        <span class="rail-actions">
          ${appointmentChip(item.status)}
          ${
            item.status === "booked"
              ? `<button class="btn btn--primary btn--sm" data-confirm="${escapeHtml(item.id)}">Xác nhận</button>`
              : ""
          }
          ${
            item.status === "cancelled"
              ? ""
              : `<button class="btn btn--danger btn--sm" data-cancel="${escapeHtml(item.id)}">Hủy</button>`
          }
        </span>
      `,
    }),
  });

  onClick(list, "[data-confirm]", (button) => confirmAppointment(Number(button.dataset.confirm)));
  onClick(list, "[data-cancel]", (button) => cancelAppointment(Number(button.dataset.cancel)));
}

export async function confirmAppointment(id) {
  await api(`/api/appointments/${id}/confirm`, { method: "POST", body: "{}" });
  toast("Đã xác nhận lịch hẹn");
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

export async function cancelAppointment(id) {
  await api(`/api/appointments/${id}/cancel`, { method: "POST", body: "{}" });
  toast("Đã hủy lịch hẹn");
  window.dispatchEvent(new CustomEvent("medbook:reload"));
}

export async function loadManageSlots() {
  if (state.user.role !== "staff") return;

  const date = el("staffDate").value;
  const slots = await api(`/api/slots${date ? `?date=${encodeURIComponent(date)}` : ""}`);
  updateMetric(
    "availableSlotMetric",
    slots.filter((slot) => slot.status === "available").length,
  );

  const list = el("manageSlots");
  renderRail(list, slots, {
    emptyText: "Chưa có khung giờ nào cho ngày này. Thêm một khung giờ ở trên.",
    row: (slot) => ({
      state: slot.status === "available" ? "is-open" : "is-taken",
      body: `
        <span class="rail-main">
          <span class="rail-title">${escapeHtml(slot.doctorName)}</span>
          <span class="rail-meta">Phòng ${escapeHtml(slot.room)} · ${escapeHtml(slot.specialization)}</span>
        </span>
        <span class="rail-actions">
          ${slotChip(slot.status)}
          <button
            class="btn btn--quiet btn--sm"
            data-toggle-slot="${escapeHtml(slot.id)}"
            data-status="${slot.status === "available" ? "booked" : "available"}"
          >
            ${slot.status === "available" ? "Chặn giờ" : "Mở lại"}
          </button>
        </span>
      `,
    }),
  });

  onClick(list, "[data-toggle-slot]", (button) =>
    updateSlot(Number(button.dataset.toggleSlot), { status: button.dataset.status }),
  );
}

export async function createSlot(event) {
  event.preventDefault();
  await api("/api/slots", {
    method: "POST",
    body: JSON.stringify({
      doctorId: Number(el("slotDoctor").value),
      date: el("newSlotDate").value,
      startTime: el("newSlotStart").value,
      endTime: el("newSlotEnd").value,
    }),
  });
  toast("Đã thêm khung giờ");
  await loadManageSlots();
}

export async function updateSlot(id, changes) {
  await api(`/api/slots/${id}`, { method: "PUT", body: JSON.stringify(changes) });
  toast(changes.status === "available" ? "Đã mở lại khung giờ" : "Đã chặn khung giờ");
  await Promise.all([loadManageSlots(), loadStaffOffers()]);
}

/* ─────────────────────────────  Quản lý danh sách chờ & Đề xuất  ───────────────────────────── */

const PRIORITY_REASONS = [
  "Bệnh nhân có triệu chứng cấp tính / cần khám gấp",
  "Lịch tái khám quan trọng theo chỉ định bác sĩ",
  "Người cao tuổi / trẻ nhỏ / phụ nữ mang thai",
  "Bệnh nhân ở xa / đi lại khó khăn",
];

function priorityChip(priority) {
  const cls =
    priority === "urgent"
      ? "chip--urgent"
      : priority === "high"
        ? "chip--high"
        : "chip--normal";
  return `<span class="chip ${cls}">${escapeHtml(labels[priority] || priority)}</span>`;
}

function waitlistStatusChip(status) {
  if (status === "fulfilled") return '<span class="chip chip--done">Đã nhận lịch</span>';
  if (status === "cancelled") return '<span class="chip chip--off">Đã hủy</span>';
  if (status === "offered") return '<span class="chip chip--pending">Đang có đề xuất</span>';
  return '<span class="chip chip--open">Đang chờ</span>';
}

function offerStatusChip(status) {
  if (status === "accepted") return '<span class="chip chip--done">Đã chấp nhận</span>';
  if (status === "declined" || status === "expired" || status === "revoked") {
    return `<span class="chip chip--off">${escapeHtml(labels[status] || status)}</span>`;
  }
  return '<span class="chip chip--pending">Chờ phản hồi</span>';
}

function formatDateRange(from, to) {
  if (from && to) return `${from} → ${to}`;
  if (from) return `Từ ${from}`;
  if (to) return `Đến ${to}`;
  return "Mọi ngày";
}

function reasonOptionsHtml(selected = "") {
  const isPreset = PRIORITY_REASONS.includes(selected);
  return [
    '<option value="">-- Chọn lý do ưu tiên --</option>',
    ...PRIORITY_REASONS.map(
      (reason) =>
        `<option value="${escapeHtml(reason)}" ${reason === selected ? "selected" : ""}>${escapeHtml(reason)}</option>`,
    ),
    `<option value="__other__" ${selected && !isPreset ? "selected" : ""}>Khác</option>`,
  ].join("");
}

function resolvePriorityReason(priority, selectValue, customValue) {
  const reason = selectValue === "__other__" ? customValue.trim() : selectValue.trim();
  if ((priority === "high" || priority === "urgent") && !reason) {
    throw new Error("Vui lòng chọn hoặc nhập lý do ưu tiên cho mức Cao / Khẩn cấp");
  }
  return reason || null;
}

export function syncCreatePriorityReasonUI() {
  const reasonSelect = el("staffWlCreateReasonSelect");
  const customWrap = el("staffWlCreateReasonCustomWrap");
  if (!reasonSelect || !customWrap) return;
  customWrap.classList.toggle("hidden", reasonSelect.value !== "__other__");
}

export function renderStaffWaitlistOptions() {
  const patients = state.users.filter((u) => u.role === "patient" && u.patientId);
  if (el("staffWlCreatePatient")) {
    el("staffWlCreatePatient").innerHTML = patients.length
      ? patients
          .map(
            (u) =>
              `<option value="${escapeHtml(u.patientId)}">${escapeHtml(u.name)} (${escapeHtml(u.email)})</option>`,
          )
          .join("")
      : '<option value="">Chưa có bệnh nhân</option>';
  }

  const specOptions = state.specializations.map(
    (item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`,
  );
  if (el("staffWlSpecialization")) {
    el("staffWlSpecialization").innerHTML = [
      '<option value="">Tất cả chuyên khoa</option>',
      ...specOptions,
    ].join("");
  }
  if (el("staffWlCreateSpecialization")) {
    el("staffWlCreateSpecialization").innerHTML = specOptions.length
      ? specOptions.join("")
      : '<option value="">Chưa có chuyên khoa</option>';
  }

  const docOptions = state.doctors.map(
    (doc) =>
      `<option value="${escapeHtml(doc.id)}">${escapeHtml(doc.name)} · ${escapeHtml(doc.specialization)}</option>`,
  );
  if (el("staffWlDoctor")) {
    el("staffWlDoctor").innerHTML = ['<option value="">Tất cả bác sĩ</option>', ...docOptions].join("");
  }
  if (el("staffWlCreateDoctor")) {
    el("staffWlCreateDoctor").innerHTML = ['<option value="">Bất kỳ bác sĩ</option>', ...docOptions].join("");
  }

  if (el("staffWlCreateReasonSelect")) {
    el("staffWlCreateReasonSelect").innerHTML = reasonOptionsHtml();
    syncCreatePriorityReasonUI();
  }
}

export async function createStaffWaitingListEntry(event) {
  event.preventDefault();
  if (state.user.role !== "staff") return;

  const priority = el("staffWlCreatePriority").value;
  const priorityReason = resolvePriorityReason(
    priority,
    el("staffWlCreateReasonSelect").value,
    el("staffWlCreateReasonCustom").value,
  );
  const doctorVal = el("staffWlCreateDoctor").value;

  await api("/api/waiting-list", {
    method: "POST",
    body: JSON.stringify({
      patientId: Number(el("staffWlCreatePatient").value),
      specializationId: Number(el("staffWlCreateSpecialization").value),
      doctorId: doctorVal ? Number(doctorVal) : null,
      preferredType: el("staffWlCreateType").value,
      desiredDateFrom: el("staffWlCreateDateFrom").value || null,
      desiredDateTo: el("staffWlCreateDateTo").value || null,
      priority,
      priorityReason,
    }),
  });

  toast("Đã tạo yêu cầu chờ cho bệnh nhân");
  el("staffWlCreateDateFrom").value = "";
  el("staffWlCreateDateTo").value = "";
  el("staffWlCreateReasonCustom").value = "";
  el("staffWlCreateReasonSelect").value = "";
  syncCreatePriorityReasonUI();
  await loadStaffWaitingList();
}

export async function loadStaffWaitingList() {
  if (state.user.role !== "staff") return;

  const params = new URLSearchParams();
  if (el("staffWlSpecialization")?.value) {
    params.set("specializationId", el("staffWlSpecialization").value);
  }
  if (el("staffWlDoctor")?.value) params.set("doctorId", el("staffWlDoctor").value);
  if (el("staffWlPriority")?.value) params.set("priority", el("staffWlPriority").value);
  if (el("staffWlStatus")?.value) params.set("status", el("staffWlStatus").value);

  const query = params.toString();
  const entries = await api(`/api/waiting-list${query ? `?${query}` : ""}`);
  const list = el("staffWaitlist");

  list.innerHTML = entries.length
    ? entries
        .map((entry) => {
          const canManage = entry.status === "waiting" || entry.status === "offered";
          const isCustomReason =
            entry.priorityReason && !PRIORITY_REASONS.includes(entry.priorityReason);
          return `
            <article class="waitlist-item" data-wl-row="${escapeHtml(entry.id)}">
              <div class="waitlist-main">
                <p class="rail-title">
                  ${escapeHtml(entry.patientName)} · ${escapeHtml(entry.specialization)}
                </p>
                <p class="rail-meta">
                  ${escapeHtml(entry.doctorName || "Bất kỳ bác sĩ")} ·
                  ${escapeHtml(labels[entry.preferredType] || entry.preferredType)} ·
                  <span class="mono">${escapeHtml(formatDateRange(entry.desiredDateFrom, entry.desiredDateTo))}</span>
                </p>
                ${
                  entry.priorityReason
                    ? `<p class="rail-meta">Lý do ưu tiên: ${escapeHtml(entry.priorityReason)}</p>`
                    : ""
                }
              </div>
              <div class="waitlist-actions-inline">
                <div class="rail-actions">
                  ${priorityChip(entry.priority)}
                  ${waitlistStatusChip(entry.status)}
                  ${
                    canManage
                      ? `<button class="btn btn--danger btn--sm" data-staff-cancel-wl="${escapeHtml(entry.id)}">Hủy</button>`
                      : ""
                  }
                </div>
                ${
                  canManage
                    ? `
                      <div class="controls controls--tight">
                        <select data-wl-priority="${escapeHtml(entry.id)}" aria-label="Mức ưu tiên">
                          <option value="normal" ${entry.priority === "normal" ? "selected" : ""}>Bình thường</option>
                          <option value="high" ${entry.priority === "high" ? "selected" : ""}>Ưu tiên cao</option>
                          <option value="urgent" ${entry.priority === "urgent" ? "selected" : ""}>Khẩn cấp</option>
                        </select>
                        <select data-wl-reason-select="${escapeHtml(entry.id)}" aria-label="Lý do ưu tiên">
                          ${reasonOptionsHtml(entry.priorityReason || "")}
                        </select>
                        <input
                          type="text"
                          data-wl-reason-custom="${escapeHtml(entry.id)}"
                          class="${isCustomReason ? "" : "hidden"}"
                          value="${isCustomReason ? escapeHtml(entry.priorityReason) : ""}"
                          placeholder="Nhập lý do khác"
                        />
                        <button class="btn btn--quiet btn--sm" type="button" data-update-priority="${escapeHtml(entry.id)}">
                          Lưu ưu tiên
                        </button>
                      </div>
                    `
                    : ""
                }
              </div>
            </article>
          `;
        })
        .join("")
    : empty("Không có yêu cầu chờ nào khớp bộ lọc.");

  list.querySelectorAll("[data-wl-reason-select]").forEach((select) => {
    select.addEventListener("change", () => {
      const id = select.dataset.wlReasonSelect;
      const customInput = list.querySelector(`[data-wl-reason-custom="${id}"]`);
      if (customInput) customInput.classList.toggle("hidden", select.value !== "__other__");
    });
  });

  onClick(list, "[data-update-priority]", (button) =>
    updateWaitingListPriority(Number(button.dataset.updatePriority), list),
  );
  onClick(list, "[data-staff-cancel-wl]", (button) =>
    cancelStaffWaitingListEntry(Number(button.dataset.staffCancelWl)),
  );
}

export async function updateWaitingListPriority(id, container) {
  const priority = container.querySelector(`[data-wl-priority="${id}"]`).value;
  const reasonSelect = container.querySelector(`[data-wl-reason-select="${id}"]`).value;
  const reasonCustom = container.querySelector(`[data-wl-reason-custom="${id}"]`).value;
  const priorityReason = resolvePriorityReason(priority, reasonSelect, reasonCustom);

  await api(`/api/waiting-list/${id}/priority`, {
    method: "PATCH",
    body: JSON.stringify({ priority, priorityReason }),
  });

  toast("Đã cập nhật mức ưu tiên");
  await loadStaffWaitingList();
}

export async function cancelStaffWaitingListEntry(id) {
  await api(`/api/waiting-list/${id}/cancel`, { method: "POST", body: "{}" });
  toast("Đã hủy yêu cầu chờ");
  await Promise.all([loadStaffWaitingList(), loadStaffOffers()]);
}

export async function loadStaffOffers() {
  if (state.user.role !== "staff") return;

  const status = el("staffOfferStatus")?.value || "";
  const offers = await api(`/api/offers${status ? `?status=${encodeURIComponent(status)}` : ""}`);
  const list = el("staffOffers");

  list.innerHTML = offers.length
    ? offers
        .map(
          (offer) => `
          <article class="waitlist-item">
            <div class="waitlist-main">
              <p class="rail-title">
                ${escapeHtml(offer.patientName)} · ${escapeHtml(offer.doctorName)}
              </p>
              <p class="rail-meta">
                ${escapeHtml(offer.specialization)} ·
                <span class="mono">${escapeHtml(offer.date)} ${escapeHtml(offer.startTime)}–${escapeHtml(offer.endTime)}</span>
                · Hạn: <span class="mono">${escapeHtml(new Date(offer.expiresAt).toLocaleTimeString("vi-VN"))}</span>
              </p>
            </div>
            <div class="rail-actions">
              ${priorityChip(offer.priority)}
              ${offerStatusChip(offer.status)}
            </div>
          </article>
        `,
        )
        .join("")
    : empty("Chưa có đề xuất điều phối nào.");
}

export async function loadStaffNotifications() {
  if (state.user.role !== "staff") return;

  const notifications = await api("/api/notifications");
  const unread = notifications.filter((item) => !item.isRead).length;
  const badge = el("staffUnreadBadge");
  if (badge) {
    badge.textContent = String(unread);
    badge.classList.toggle("hidden", unread === 0);
  }

  const list = el("staffNotifications");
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
                : `<button class="btn btn--quiet btn--sm" data-staff-read-notif="${escapeHtml(item.id)}">Đánh dấu đã đọc</button>`
            }
          </article>
        `,
        )
        .join("")
    : empty("Chưa có thông báo nào.");

  onClick(list, "[data-staff-read-notif]", (button) =>
    markStaffNotificationRead(Number(button.dataset.staffReadNotif)),
  );
}

export async function markStaffNotificationRead(id) {
  await api(`/api/notifications/${id}/read`, { method: "POST", body: "{}" });
  await loadStaffNotifications();
}
