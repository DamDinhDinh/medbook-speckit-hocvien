const express = require("express");
const notificationService = require("../services/notificationService");
const { demoAuth } = require("../middleware/demoAuth");

const router = express.Router();

router.get("/notifications", demoAuth, async (req, res, next) => {
  try {
    const data = await notificationService.listMyNotifications(req.user.id, {
      unreadOnly: req.query.unreadOnly,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/notifications/:id/read", demoAuth, async (req, res, next) => {
  try {
    const data = await notificationService.markAsRead({
      notificationId: req.params.id,
      userId: req.user.id,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
