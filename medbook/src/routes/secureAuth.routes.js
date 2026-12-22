const express = require("express");
const policy = require("../config/authPolicy");
const service = require("../services/secureAuthService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");
const { rateLimit } = require("../middleware/security");

const router = express.Router();

router.get("/auth/config", (req, res) => {
  res.json({ data: { mode: policy.AUTH_MODE, devMailbox: policy.AUTH_MODE === "secure" && policy.DEV_MAILBOX } });
});

// Chế độ demo: các API còn lại coi như không tồn tại.
const secureOnly = (req, res, next) =>
  policy.AUTH_MODE === "secure" ? next() : res.status(404).json({ error: "Không tìm thấy API" });

const context = (req) => ({ ip: req.ip, userAgent: req.get("user-agent") });
const handle = (work) => async (req, res, next) => {
  try {
    res.json({ data: await work(req) });
  } catch (error) {
    next(error);
  }
};
const open = (path, work) =>
  router.post(path, secureOnly, rateLimit(policy.AUTH_IP_LIMIT_PER_MINUTE), handle((req) => work(req.body || {}, context(req))));
const signedIn = (method, path, work, ...guards) =>
  router[method](path, secureOnly, demoAuth, ...guards, handle(work));

open("/auth/login", service.login);
open("/auth/login/verify", service.verifyLogin);
open("/auth/register", service.register);
open("/auth/register/verify", service.verifyRegister);
open("/auth/forgot", service.forgotPassword);
open("/auth/reset", service.resetPassword);

router.get("/auth/dev-mailbox", secureOnly, handle((req) => service.devMailbox(req.query.email)));

signedIn("post", "/auth/logout", (req) => service.logout(req.user, context(req)));
signedIn("post", "/auth/logout-all", (req) => service.logoutAll(req.user, context(req)));
signedIn("post", "/auth/change-password", (req) => service.changePassword(req.body || {}, req.user, context(req)));
signedIn("get", "/auth/sessions", (req) => service.listSessions(req.user));
signedIn("post", "/auth/sessions/:id/revoke", (req) => service.revokeSession(req.params.id, req.user, context(req)));
signedIn("get", "/auth/activity", (req) => service.myActivity(req.user));
signedIn("get", "/auth/security-events", () => service.allEvents(), requireRole("staff"));

module.exports = router;
