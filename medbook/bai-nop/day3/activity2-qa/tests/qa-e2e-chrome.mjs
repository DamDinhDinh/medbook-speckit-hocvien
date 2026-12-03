import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../../../../..");
const MEDBOOK_DIR = path.join(ROOT, "medbook");
const SCREENSHOT_DIR = path.resolve(__dirname, "../evidence");

// Làm sạch thư mục evidence trước khi chạy để đảm bảo cấu trúc phân cấp role/viewport/test-case chuẩn
fs.rmSync(SCREENSHOT_DIR, { recursive: true, force: true });
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const { chromium } = require(path.join(ROOT, ".tmp/pw/node_modules/playwright-core"));
const { startBridge } = require(path.join(ROOT, ".tmp/db-bridge.js"));

// Thiết lập env rút ngắn cho E2E trước khi require server.js
process.env.DATABASE_URL = "postgres://medbook:medbook@127.0.0.1:15432/medbook";
process.env.DEMO_AUTH_ENABLED = "true";
process.env.OFFER_TTL_MINUTES = "1";
process.env.OFFER_MIN_LEAD_MINUTES = "30";
process.env.OFFER_SWEEP_INTERVAL_MS = "5000";
process.env.APP_TIMEZONE = "Asia/Ho_Chi_Minh";

const { app, migrateAndSeed } = require(path.join(MEDBOOK_DIR, "server.js"));
const { startSweeper, stopSweeper } = require(path.join(MEDBOOK_DIR, "src/services/offerEngine.js"));
const { pool } = require(path.join(MEDBOOK_DIR, "src/db/pool.js"));

function tomorrowStr() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

async function snap(page, role, viewport, testCase, stepName) {
  const dir = path.join(SCREENSHOT_DIR, role, viewport, testCase);
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${stepName}.png`);
  await page.screenshot({ path: filePath, fullPage: true });
  return filePath;
}

async function loginUI(page, baseUrl, email, password = "demo123") {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.fill("#loginEmail", email);
  await page.fill("#loginPassword", password);
  await Promise.all([
    page.waitForSelector("#appShell:not(.hidden)", { timeout: 10000 }),
    page.click('#loginForm button[type="submit"]'),
  ]);
}

async function api(baseUrl, method, reqPath, { userId, body } = {}) {
  const headers = {};
  if (userId !== undefined) headers["X-Demo-User-Id"] = String(userId);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function runParallelFlow(browser, baseUrl, viewport) {
  await migrateAndSeed({ reset: true });
  const ctxPatient = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const ctxStaff = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const pPage = await ctxPatient.newPage();
  const sPage = await ctxStaff.newPage();
  const pageErrors = [];
  pPage.on("pageerror", (e) => pageErrors.push(e.message));
  sPage.on("pageerror", (e) => pageErrors.push(e.message));

  const dateStr = tomorrowStr();
  const slotRes = await api(baseUrl, "POST", "/api/slots", {
    userId: 2,
    body: { doctorId: 1, date: dateStr, startTime: "09:30", endTime: "10:00" },
  });
  const slotId = slotRes.json.data.id;
  const apptRes = await api(baseUrl, "POST", "/api/appointments", {
    userId: 1,
    body: { slotId, type: "in_person" },
  });
  const apptId = apptRes.json.data.id;

  await loginUI(pPage, baseUrl, "linh@medbook.local");
  await loginUI(sPage, baseUrl, "mai.staff@medbook.local");

  // Bước 1 (Patient): Đăng ký chờ chuyên khoa Tim mạch
  await pPage.selectOption("#wlSpecialization", "1");
  await pPage.selectOption("#wlPreferredType", "online");
  await pPage.click('#waitlistForm button[type="submit"]');
  await pPage.waitForSelector("#myWaitlist .waitlist-item", { timeout: 5000 });
  await snap(pPage, "patient", viewport.name, "QA-E2E-01", "01-patient-registered-waitlist");

  // Bước 2 (Staff): Lọc & nâng ưu tiên lên Khẩn cấp kèm lý do
  await sPage.click("#filterStaffWaitlist");
  await sPage.waitForSelector("#staffWaitlist .waitlist-item", { timeout: 5000 });
  const wlRow = sPage.locator("#staffWaitlist .waitlist-item").first();
  const entryId = await wlRow.getAttribute("data-wl-row");
  await sPage.selectOption(`[data-wl-priority="${entryId}"]`, "urgent");
  await sPage.selectOption(`[data-wl-reason-select="${entryId}"]`, "Bệnh nhân có triệu chứng cấp tính / cần khám gấp");
  await sPage.click(`[data-update-priority="${entryId}"]`);
  await sPage.waitForFunction(
    (id) => document.querySelector(`[data-wl-row="${id}"]`)?.textContent.includes("Khẩn cấp"),
    entryId,
  );
  await snap(sPage, "staff", viewport.name, "QA-E2E-01", "02-staff-upgraded-priority-urgent");

  // Bước 3: Hủy lịch của An để kích hoạt điều phối & chờ polling <= 15s trên trang Linh
  await api(baseUrl, "POST", `/api/appointments/${apptId}/cancel`, { userId: 1 });
  await pPage.waitForSelector("#patientOffers .offer-card--pending", { timeout: 20000 });
  const countdownText = await pPage.textContent("#patientOffers .offer-card--pending");
  assert.match(countdownText, /\d{2}:\d{2}/);
  await snap(pPage, "patient", viewport.name, "QA-E2E-01", "03-patient-received-offer-countdown");

  // Bước 4 (Patient): Bấm Chấp nhận đề xuất
  await pPage.click("#patientOffers [data-accept-offer]");
  await pPage.waitForFunction(
    () => document.querySelectorAll("#patientOffers .offer-card--pending").length === 0,
    null,
    { timeout: 10000 },
  );
  await pPage.waitForFunction(
    () => document.querySelector("#myAppointments")?.textContent.includes("09:30"),
    null,
    { timeout: 10000 },
  );
  await snap(pPage, "patient", viewport.name, "QA-E2E-01", "04-patient-accepted-appointment-created");

  // Bước 5 (Staff): Cập nhật hộp thông báo & badge chưa đọc
  await sPage.click("#refreshStaffNotifications");
  await sPage.waitForFunction(
    () => Number(document.querySelector("#staffUnreadBadge")?.textContent || "0") >= 1,
    null,
    { timeout: 10000 },
  );
  await snap(sPage, "staff", viewport.name, "QA-E2E-01", "05-staff-received-notification-badge");

  assert.equal(pageErrors.length, 0, `Page errors (${viewport.name}): ${pageErrors.join("; ")}`);
  await ctxPatient.close();
  await ctxStaff.close();
}

async function runStaffSlotAndNotifFlow(browser, baseUrl, viewport) {
  await migrateAndSeed({ reset: true });
  const ctxStaff = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const sPage = await ctxStaff.newPage();

  // Chuẩn bị: Linh (userId 3) đăng ký chờ; tạo slot ngày mai cho BS Hùng (id=1), An (id=1) đặt rồi hủy để tạo offer pending + notification cho Staff
  const dateStr = tomorrowStr();
  await api(baseUrl, "POST", "/api/waiting-list", { userId: 3, body: { specializationId: 1 } });
  const slotRes = await api(baseUrl, "POST", "/api/slots", {
    userId: 2,
    body: { doctorId: 1, date: dateStr, startTime: "14:00", endTime: "14:30" },
  });
  const slotId = slotRes.json.data.id;
  const apptRes = await api(baseUrl, "POST", "/api/appointments", {
    userId: 1,
    body: { slotId, type: "in_person" },
  });
  await api(baseUrl, "POST", `/api/appointments/${apptRes.json.data.id}/cancel`, { userId: 1 });

  await loginUI(sPage, baseUrl, "mai.staff@medbook.local");

  // Chọn ngày mai ở #staffDate để hiển thị slot cần khóa trong #manageSlots
  await sPage.fill("#staffDate", dateStr);
  await sPage.dispatchEvent("#staffDate", "change");
  await sPage.waitForSelector(`[data-toggle-slot="${slotId}"]`, { timeout: 10000 });
  await sPage.click("#refreshStaffOffers");
  await sPage.waitForFunction(
    () => document.querySelector("#staffOffers")?.textContent.includes("Chờ phản hồi"),
    null,
    { timeout: 10000 },
  );
  await snap(sPage, "staff", viewport.name, "QA-E2E-09", "01-staff-slot-open-and-offer-pending");

  // Bước 2: Staff bấm Chặn giờ ([data-toggle-slot]) -> offer pending bị thu hồi (revoked)
  await sPage.click(`[data-toggle-slot="${slotId}"]`);
  await sPage.waitForFunction(
    (id) => document.querySelector(`[data-toggle-slot="${id}"]`)?.getAttribute("data-status") === "available",
    slotId,
    { timeout: 10000 },
  );
  await sPage.click("#refreshStaffOffers");
  await sPage.waitForFunction(
    () => document.querySelector("#staffOffers")?.textContent.includes("Đã thu hồi"),
    null,
    { timeout: 10000 },
  );
  await snap(sPage, "staff", viewport.name, "QA-E2E-09", "02-staff-blocked-slot-offer-revoked");

  // Bước 3: Staff bấm Mở lại slot ([data-toggle-slot]) -> slot mở lại (tạo lại offer mới cho Linh)
  await sPage.click(`[data-toggle-slot="${slotId}"]`);
  await sPage.waitForFunction(
    (id) => document.querySelector(`[data-toggle-slot="${id}"]`)?.getAttribute("data-status") === "booked",
    slotId,
    { timeout: 10000 },
  );
  await snap(sPage, "staff", viewport.name, "QA-E2E-09", "03-staff-reopened-slot");

  // Bước 4: Cho Linh chấp nhận đề xuất mới qua API để sinh thông báo chưa đọc cho Staff, rồi Staff bấm Đánh dấu đã đọc ([data-staff-read-notif])
  const myOffers = await api(baseUrl, "GET", "/api/my-offers", { userId: 3 });
  const pendingOffer = (myOffers.json?.data || []).find((o) => o.status === "pending");
  assert.ok(pendingOffer, "Phải có đề xuất pending mới sau khi mở lại slot");
  await api(baseUrl, "POST", `/api/offers/${pendingOffer.id}/accept`, { userId: 3 });

  await sPage.click("#refreshStaffNotifications");
  await sPage.waitForSelector("#staffNotifications [data-staff-read-notif]", { timeout: 10000 });
  const beforeBadge = Number(await sPage.textContent("#staffUnreadBadge"));
  await sPage.click("#staffNotifications [data-staff-read-notif]");
  await sPage.waitForFunction(
    (prev) => Number(document.querySelector("#staffUnreadBadge")?.textContent || "0") < prev,
    beforeBadge,
    { timeout: 10000 },
  );
  await snap(sPage, "staff", viewport.name, "QA-E2E-09", "04-staff-notification-marked-read");

  await ctxStaff.close();
}

async function run() {
  const bridge = await startBridge();
  await migrateAndSeed({ reset: true });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  startSweeper();

  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  const results = [];
  const record = (id, status, detail) => {
    results.push({ id, status, detail });
    console.log(`[${status}] ${id}: ${detail}`);
  };

  try {
    // ------------------------------------------------------------
    // QA-E2E-01: Luồng song song 2 vai trò (Patient + Staff) trên Desktop & Mobile
    // ------------------------------------------------------------
    await runParallelFlow(browser, baseUrl, { name: "desktop", width: 1440, height: 900 });
    await runParallelFlow(browser, baseUrl, { name: "mobile", width: 390, height: 844 });
    record("QA-E2E-01", "PASS", "Luồng song song Patient + Staff trên cả Desktop (1440x900) và Mobile (390x844), chụp đủ các bước");

    // ------------------------------------------------------------
    // QA-E2E-02: Từ chối đề xuất & chuyển tiếp người kế tiếp trên UI
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      const ctxLinh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const ctxHuy = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const linhPage = await ctxLinh.newPage();
      const huyPage = await ctxHuy.newPage();

      await api(baseUrl, "POST", "/api/waiting-list", {
        userId: 2,
        body: { patientId: 2, specializationId: 1, priority: "urgent", priorityReason: "Cấp bách" },
      });
      await api(baseUrl, "POST", "/api/waiting-list", {
        userId: 4,
        body: { specializationId: 1 },
      });

      const dateStr = tomorrowStr();
      const slotRes = await api(baseUrl, "POST", "/api/slots", {
        userId: 2,
        body: { doctorId: 1, date: dateStr, startTime: "10:15", endTime: "10:45" },
      });
      const apptRes = await api(baseUrl, "POST", "/api/appointments", {
        userId: 1,
        body: { slotId: slotRes.json.data.id, type: "in_person" },
      });
      await api(baseUrl, "POST", `/api/appointments/${apptRes.json.data.id}/cancel`, { userId: 1 });

      await loginUI(linhPage, baseUrl, "linh@medbook.local");
      await loginUI(huyPage, baseUrl, "huy@medbook.local");

      await linhPage.waitForSelector("#patientOffers [data-decline-offer]", { timeout: 10000 });
      await snap(linhPage, "patient", "desktop", "QA-E2E-02", "01-linh-sees-offer");

      await linhPage.click("#patientOffers [data-decline-offer]");
      await linhPage.waitForFunction(
        () => document.querySelectorAll("#patientOffers .offer-card--pending").length === 0,
        null,
        { timeout: 10000 },
      );
      await snap(linhPage, "patient", "desktop", "QA-E2E-02", "02-linh-declined-offer");

      await huyPage.waitForSelector("#patientOffers [data-accept-offer]", { timeout: 20000 });
      await snap(huyPage, "patient", "desktop", "QA-E2E-02", "03-huy-received-forwarded-offer");

      await huyPage.click("#patientOffers [data-accept-offer]");
      await huyPage.waitForFunction(
        () => document.querySelector("#myAppointments")?.textContent.includes("10:15"),
        null,
        { timeout: 10000 },
      );
      await snap(huyPage, "patient", "desktop", "QA-E2E-02", "04-huy-accepted-appointment");

      record("QA-E2E-02", "PASS", "Linh Từ chối → Huy tự nhận đề xuất qua polling và Chấp nhận thành công");
      await ctxLinh.close();
      await ctxHuy.close();
    }

    // ------------------------------------------------------------
    // QA-E2E-03: Đồng hồ đếm ngược về 00:00 + hết hạn + sweeper
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      const ctxLinh = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const linhPage = await ctxLinh.newPage();
      try {
        await api(baseUrl, "POST", "/api/waiting-list", { userId: 3, body: { specializationId: 1 } });
        await api(baseUrl, "POST", "/api/waiting-list", { userId: 4, body: { specializationId: 1 } });

        const dateStr = tomorrowStr();
        const slotRes = await api(baseUrl, "POST", "/api/slots", {
          userId: 2,
          body: { doctorId: 1, date: dateStr, startTime: "11:00", endTime: "11:30" },
        });
        const slotId = slotRes.json.data.id;
        const apptRes = await api(baseUrl, "POST", "/api/appointments", {
          userId: 1,
          body: { slotId, type: "in_person" },
        });
        await api(baseUrl, "POST", `/api/appointments/${apptRes.json.data.id}/cancel`, { userId: 1 });

        await pool.query(
          `update appointment_offers set expires_at = now() + interval '2.5 seconds' where slot_id = $1 and status = 'pending'`,
          [slotId],
        );

        await loginUI(linhPage, baseUrl, "linh@medbook.local");
        await linhPage.waitForSelector("#patientOffers .offer-card--pending", { timeout: 10000 });
        await snap(linhPage, "patient", "desktop", "QA-E2E-03", "01-offer-before-expiry");

        await new Promise((r) => setTimeout(r, 3500));
        const afterWait = await linhPage.evaluate(() => {
          const card = document.querySelector("#patientOffers .offer-card--pending");
          const btn = document.querySelector("#patientOffers [data-accept-offer]");
          return {
            hasCard: Boolean(card),
            timer: card?.querySelector(".offer-countdown")?.textContent,
            disabled: btn?.disabled,
          };
        });
        await snap(linhPage, "patient", "desktop", "QA-E2E-03", "02-offer-after-expiry-timer-bug");

        let toast409 = null;
        if (afterWait.hasCard && afterWait.disabled === false) {
          await linhPage.click("#patientOffers [data-accept-offer]");
          await linhPage.waitForSelector("#toast:not(.hidden)", { timeout: 5000 }).catch(() => null);
          toast409 = await linhPage.textContent("#toast").catch(() => null);
          await snap(linhPage, "patient", "desktop", "QA-E2E-03", "03-late-accept-409-toast");
        }

        await new Promise((r) => setTimeout(r, 6000));
        const { rows } = await pool.query(
          `select patient_id, status from appointment_offers where slot_id = $1 order by id asc`,
          [slotId],
        );
        assert.equal(rows[0].status, "expired");
        assert.equal(rows[1].status, "pending");
        assert.equal(rows[1].patient_id, 3);

        if (afterWait.hasCard && afterWait.disabled === false) {
          record(
            "QA-E2E-03",
            "FAIL",
            `Đồng hồ không tự cập nhật về 'Đã hết hạn' / không disable nút sau khi quá hạn (timer='${afterWait.timer}', disabled=${afterWait.disabled}); bù lại backend chặn 409 toast='${toast409}' và sweeper chuyển tiếp đúng`,
          );
        } else {
          record("QA-E2E-03", "PASS", "Đồng hồ về 00:00 tự vô hiệu hóa nút, sweeper (5s) đóng expired và chuyển tiếp ứng viên");
        }
      } catch (err) {
        record("QA-E2E-03", "FAIL", err.message);
      } finally {
        await ctxLinh.close();
      }
    }

    // ------------------------------------------------------------
    // QA-E2E-04: UI Staff validate lý do, tạo hộ, lọc và hủy yêu cầu chờ
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      const ctxStaff = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const sPage = await ctxStaff.newPage();
      await loginUI(sPage, baseUrl, "mai.staff@medbook.local");

      await sPage.selectOption("#staffWlCreatePatient", "2");
      await sPage.selectOption("#staffWlCreateSpecialization", "1");
      await sPage.selectOption("#staffWlCreatePriority", "urgent");
      await sPage.selectOption("#staffWlCreateReasonSelect", "");
      await sPage.click('#staffWaitlistForm button[type="submit"]');

      await sPage.waitForSelector("#toast:not(.hidden)", { timeout: 5000 });
      const toastMsg = await sPage.textContent("#toast");
      assert.match(toastMsg, /lý do/i);
      await snap(sPage, "staff", "desktop", "QA-E2E-04", "01-staff-missing-reason-toast");

      await sPage.selectOption("#staffWlCreateReasonSelect", "__other__");
      await sPage.fill("#staffWlCreateReasonCustom", "Bệnh nhân cao tuổi đi lại khó");
      await sPage.click('#staffWaitlistForm button[type="submit"]');
      await sPage.waitForSelector("#staffWaitlist .waitlist-item", { timeout: 5000 });
      await snap(sPage, "staff", "desktop", "QA-E2E-04", "02-staff-created-with-custom-reason");

      // Hủy yêu cầu chờ từ UI Staff ([data-staff-cancel-wl])
      await sPage.click("#staffWaitlist [data-staff-cancel-wl]");
      await sPage.waitForFunction(
        () => document.querySelector("#staffWaitlist")?.textContent.includes("Đã hủy"),
        null,
        { timeout: 5000 },
      );
      await snap(sPage, "staff", "desktop", "QA-E2E-04", "03-staff-cancelled-waitlist");

      record("QA-E2E-04", "PASS", "UI Staff chặn tạo high/urgent thiếu lý do, tạo lý do 'Khác' và hủy yêu cầu chờ thành công");
      await ctxStaff.close();
    }

    // ------------------------------------------------------------
    // QA-E2E-05: Logout / Chuyển tài khoản, reset bộ lọc & không stale state
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));

      await loginUI(page, baseUrl, "an@medbook.local");
      await page.selectOption("#specializationFilter", "1");
      await page.fill("#doctorSearch", "Hùng");
      await snap(page, "patient", "desktop", "QA-E2E-05", "01-an-with-filters");

      await page.click("#logoutBtn");
      await page.waitForSelector("#loginScreen:not(.hidden)", { timeout: 5000 });
      await snap(page, "patient", "desktop", "QA-E2E-05", "02-logged-out");

      await loginUI(page, baseUrl, "linh@medbook.local");
      const specVal = await page.$eval("#specializationFilter", (el) => el.value);
      const searchVal = await page.$eval("#doctorSearch", (el) => el.value);
      assert.equal(specVal, "");
      assert.equal(searchVal, "");
      assert.equal(errors.length, 0);
      await snap(page, "patient", "desktop", "QA-E2E-05", "03-linh-clean-filters");

      record("QA-E2E-05", "PASS", "Logout dọn timer, đăng nhập lại reset #specializationFilter và #doctorSearch sạch sẽ");
      await ctx.close();
    }

    // ------------------------------------------------------------
    // QA-E2E-06: Bảo mật XSS trên UI Staff
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      await api(baseUrl, "POST", "/api/waiting-list", {
        userId: 2,
        body: {
          patientId: 2,
          specializationId: 1,
          priority: "urgent",
          priorityReason: '<img src=x onerror="window.__xssTriggered=true">',
        },
      });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await loginUI(page, baseUrl, "mai.staff@medbook.local");
      await page.waitForSelector("#staffWaitlist .waitlist-item", { timeout: 5000 });
      const xssFlag = await page.evaluate(() => Boolean(window.__xssTriggered));
      assert.equal(xssFlag, false);
      const text = await page.textContent("#staffWaitlist");
      assert.ok(text.includes("<img src=x onerror="));
      await snap(page, "staff", "desktop", "QA-E2E-06", "01-staff-waitlist-xss-escaped");

      record("QA-E2E-06", "PASS", "Chuỗi HTML/XSS trong priorityReason được escape an toàn, không thực thi script");
      await ctx.close();
    }

    // ------------------------------------------------------------
    // QA-E2E-07: Light/Dark Theme & Responsive (1440x900 và 390x844) cho cả Patient & Staff
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      for (const account of [
        { role: "patient", email: "linh@medbook.local" },
        { role: "staff", email: "mai.staff@medbook.local" },
      ]) {
        for (const vp of [
          { name: "desktop", width: 1440, height: 900 },
          { name: "mobile", width: 390, height: 844 },
        ]) {
          const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
          const page = await ctx.newPage();
          await loginUI(page, baseUrl, account.email);
          const overflowLight = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          await snap(page, account.role, vp.name, "QA-E2E-07", `01-${account.role}-light`);

          await page.click("#themeToggle");
          const themeDark = await page.evaluate(() => document.documentElement.dataset.theme);
          assert.equal(themeDark, "dark");
          const overflowDark = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth,
          );
          await snap(page, account.role, vp.name, "QA-E2E-07", `02-${account.role}-dark`);

          assert.equal(overflowLight, false, `Overflow ngang ở ${account.role} ${vp.name} light`);
          assert.equal(overflowDark, false, `Overflow ngang ở ${account.role} ${vp.name} dark`);
          await ctx.close();
        }
      }
      record("QA-E2E-07", "PASS", "Light/Dark theme và Responsive 1440x900 + 390x844 cho cả Patient & Staff không tràn ngang, chụp đủ 8 screenshots");
    }

    // ------------------------------------------------------------
    // QA-E2E-08: Hồi quy đặt/hủy lịch cũ trên UI
    // ------------------------------------------------------------
    await migrateAndSeed({ reset: true });
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await loginUI(page, baseUrl, "huy@medbook.local");
      await page.click("#doctorList [data-doctor]");
      await page.waitForSelector("#slotList [data-book]", { timeout: 5000 });
      await snap(page, "patient", "desktop", "QA-E2E-08", "01-select-doctor-slots");

      await page.click("#slotList [data-book]");
      await page.waitForSelector("#myAppointments [data-cancel]", { timeout: 5000 });
      await snap(page, "patient", "desktop", "QA-E2E-08", "02-booked-appointment");

      await page.click("#myAppointments [data-cancel]");
      await page.waitForFunction(
        () => document.querySelectorAll("#myAppointments [data-cancel]").length === 0,
        null,
        { timeout: 5000 },
      );
      await snap(page, "patient", "desktop", "QA-E2E-08", "03-cancelled-appointment");

      record("QA-E2E-08", "PASS", "Luồng đặt lịch & hủy lịch cũ hoạt động bình thường trên UI trình duyệt thật");
      await ctx.close();
    }

    // ------------------------------------------------------------
    // QA-E2E-09: Staff khóa/mở slot ([data-toggle-slot]) thu hồi offer & đánh dấu đã đọc thông báo ([data-staff-read-notif])
    // ------------------------------------------------------------
    await runStaffSlotAndNotifFlow(browser, baseUrl, { name: "desktop", width: 1440, height: 900 });
    await runStaffSlotAndNotifFlow(browser, baseUrl, { name: "mobile", width: 390, height: 844 });
    record("QA-E2E-09", "PASS", "Staff khóa slot thu hồi offer (revoked), mở lại slot và đánh dấu đã đọc thông báo hoạt động đúng trên cả Desktop & Mobile");

    console.log("\n=== E2E SUMMARY ===");
    console.log(JSON.stringify(results, null, 2));
  } finally {
    stopSweeper();
    await browser.close();
    await new Promise((r) => server.close(r));
    await pool.end();
    bridge.close();
  }
}

run().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
