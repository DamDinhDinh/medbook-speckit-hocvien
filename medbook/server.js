const express = require("express");
const path = require("path");
require("./src/config/env");
const { pool, waitForDatabase } = require("./src/db/pool");
const { migrate } = require("./src/db/migrate");
const { seed } = require("./src/db/seed");
const authRoutes = require("./src/routes/auth.routes");
const doctorRoutes = require("./src/routes/doctors.routes");
const appointmentRoutes = require("./src/routes/appointments.routes");
const waitingListRoutes = require("./src/routes/waitingList.routes");
const offersRoutes = require("./src/routes/offers.routes");
const notificationRoutes = require("./src/routes/notifications.routes");
const rescheduleRoutes = require("./src/routes/reschedule.routes");
const secureAuthRoutes = require("./src/routes/secureAuth.routes");
const secureAuthService = require("./src/services/secureAuthService");
const authPolicy = require("./src/config/authPolicy");
const { securityHeaders } = require("./src/middleware/security");
const offerEngine = require("./src/services/offerEngine");

const PORT = Number(process.env.PORT || 4300);

const app = express();

app.disable("x-powered-by");
app.use(securityHeaders);
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", async (req, res, next) => {
  try {
    await pool.query("select 1");
    res.json({ ok: true, service: "medbook" });
  } catch (error) {
    next(error);
  }
});

app.use("/api", authRoutes);
app.use("/api", doctorRoutes);
app.use("/api", appointmentRoutes);
app.use("/api", waitingListRoutes);
app.use("/api", offersRoutes);
app.use("/api", notificationRoutes);
app.use("/api", rescheduleRoutes);
app.use("/api", secureAuthRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Không tìm thấy API" });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, req, res, _next) => {
  const status = error.statusCode || 500;
  if (status >= 500) console.error(error);
  // Lỗi 5xx không trả chi tiết kỹ thuật ra ngoài.
  // SA-BR-17: lỗi của bộ đọc body (error.type) chỉ trả câu chung.
  const message = error.type ? "Dữ liệu gửi lên không hợp lệ" : error.message;
  res.status(status).json({ error: status >= 500 ? "Lỗi máy chủ" : message });
});

async function migrateAndSeed(options = {}) {
  await migrate();
  await seed(options);
  if (authPolicy.AUTH_MODE === "secure") await secureAuthService.seedPasswords();
}

async function start() {
  await waitForDatabase();
  await migrateAndSeed();
  offerEngine.startSweeper();
  if (authPolicy.AUTH_MODE !== "secure") console.warn("CẢNH BÁO: AUTH_MODE=demo, ai cũng giả mạo được tài khoản.");
  const server = app.listen(PORT, () => {
    console.log(`MedBook đang chạy tại http://localhost:${PORT}`);
  });

  const shutdown = () => {
    offerEngine.stopSweeper();
    server.close(() => {
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

if (require.main === module) {
  start().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { app, pool, migrateAndSeed, waitForDatabase };
