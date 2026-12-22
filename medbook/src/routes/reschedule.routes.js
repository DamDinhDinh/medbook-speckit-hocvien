const express = require("express");
const rescheduleService = require("../services/rescheduleService");
const offerEngine = require("../services/offerEngine");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

const handle = (status, work) => async (req, res, next) => {
  try {
    res.status(status).json({ data: await work(req) });
  } catch (error) {
    next(error);
  }
};

router.get(
  "/appointments/:id/reschedule-options",
  demoAuth,
  handle(200, (req) => rescheduleService.listOptions({ appointmentId: req.params.id, user: req.user })),
);

router.post(
  "/appointments/:id/reschedule",
  demoAuth,
  handle(200, async (req) => {
    const { appointment, dispatchSlotIds } = await rescheduleService.reschedule({
      appointmentId: req.params.id,
      user: req.user,
      body: req.body,
    });
    // RS-BR-09: điều phối sau commit; lỗi ở đây không làm hỏng lần đổi lịch đã xong.
    for (const slotId of dispatchSlotIds) {
      try {
        await offerEngine.onSlotBecameAvailable(slotId);
      } catch (engineError) {
        console.error("offerEngine.onSlotBecameAvailable failed after reschedule:", engineError);
      }
    }
    return appointment;
  }),
);

router.post(
  "/appointments/:id/earlier-request",
  demoAuth,
  requireRole("patient"),
  handle(201, (req) => rescheduleService.requestEarlier({ appointmentId: req.params.id, user: req.user, body: req.body })),
);

router.get(
  "/my-reschedules",
  demoAuth,
  requireRole("patient"),
  handle(200, (req) => rescheduleService.listMine(req.user.patientId)),
);

router.get(
  "/reschedules",
  demoAuth,
  requireRole("staff"),
  handle(200, () => rescheduleService.listAll()),
);

module.exports = router;
