// 002-smart-reschedule: hộp thoại đổi giờ, đăng ký khám sớm, lịch sử đổi lịch.
import { state } from "../state.js";
import { api, el, escapeHtml, toast } from "../api.js";
import { empty } from "../ui.js";

const post = (path, body) => api(path, { method: "POST", body: JSON.stringify(body) });
const reload = () => window.dispatchEvent(new CustomEvent("medbook:reload"));

async function openMoveDialog(appointmentId) {
  const options = await api(`/api/appointments/${appointmentId}/reschedule-options`);
  const dialog = el("moveDialog");
  el("moveOptions").innerHTML = options.length
    ? options
        .map(
          (slot) => `
          <article class="waitlist-item">
            <div class="waitlist-main">
              <p class="rail-title">${escapeHtml(slot.doctorName)} · Phòng ${escapeHtml(slot.room)}</p>
              <p class="rail-meta mono">${escapeHtml(slot.date)} ${escapeHtml(slot.startTime)}–${escapeHtml(slot.endTime)}</p>
            </div>
            <button type="button" class="btn btn--primary btn--sm" data-move-to="${escapeHtml(slot.id)}">Đổi sang giờ này</button>
          </article>`,
        )
        .join("")
    : empty("Không có khung giờ nào đổi được. Bạn có thể đăng ký 'Khám sớm hơn'.");
  dialog.dataset.appointment = String(appointmentId);
  dialog.showModal();
}

async function loadHistory() {
  if (!state.user) return;
  const patient = state.user.role === "patient";
  const list = el(patient ? "myReschedules" : "staffReschedules");
  const rows = await api(patient ? "/api/my-reschedules" : "/api/reschedules");
  list.innerHTML = rows.length
    ? rows
        .map(
          (row) => `
          <article class="waitlist-item">
            <div class="waitlist-main">
              <p class="rail-title">${escapeHtml(row.patientName)} · <span class="mono">${escapeHtml(row.from)} → ${escapeHtml(row.to)}</span></p>
              <p class="rail-meta">${row.kind === "manual" ? "Đổi tay" : "Tự động từ danh sách chờ"} · bởi ${escapeHtml(row.actorName)}${row.reason ? ` · ${escapeHtml(row.reason)}` : ""}</p>
            </div>
          </article>`,
        )
        .join("")
    : empty("Chưa có lần đổi lịch nào.");
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-move], [data-earlier], [data-move-to], [data-move-close]");
  if (!button) return;
  try {
    if (button.dataset.move) await openMoveDialog(button.dataset.move);
    if (button.dataset.moveClose !== undefined) el("moveDialog").close();
    if (button.dataset.moveTo) {
      const dialog = el("moveDialog");
      dialog.close(); // đóng trước để toast lỗi không bị che
      await post(`/api/appointments/${dialog.dataset.appointment}/reschedule`, { slotId: Number(button.dataset.moveTo) });
      toast("Đã đổi lịch, chờ nhân viên xác nhận lại");
      reload();
    }
    if (button.dataset.earlier) {
      await post(`/api/appointments/${button.dataset.earlier}/earlier-request`, {});
      toast("Đã đăng ký. Có giờ sớm hơn, hệ thống sẽ mời bạn trước khi mở công khai.");
      reload();
    }
  } catch (error) {
    toast(error.message);
  }
});

// Danh sách lịch vẽ lại thì lịch sử cũng tải lại.
for (const id of ["myAppointments", "staffAppointments"]) {
  new MutationObserver(() => loadHistory().catch((error) => console.error(error))).observe(el(id), { childList: true });
}
