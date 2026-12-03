const express = require("express");
const waitingListService = require("../services/waitingListService");
const offerEngine = require("../services/offerEngine");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

router.post("/waiting-list", demoAuth, async (req, res, next) => {
  try {
    const entry = await waitingListService.createEntry({
      user: req.user,
      body: req.body,
    });
    res.status(201).json({ data: entry });
  } catch (error) {
    next(error);
  }
});

router.get("/my-waiting-list", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await waitingListService.listMyEntries(req.user.patientId);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.get("/waiting-list", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const data = await waitingListService.listEntriesForStaff(req.query);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.patch("/waiting-list/:id/priority", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const data = await waitingListService.updatePriority({
      entryId: req.params.id,
      user: req.user,
      body: req.body,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/waiting-list/:id/cancel", demoAuth, async (req, res, next) => {
  try {
    const { entry, revokedSlotId } = await waitingListService.cancelEntryWithResult({
      entryId: req.params.id,
      user: req.user,
    });
    if (revokedSlotId) {
      try {
        await offerEngine.onSlotBecameAvailable(revokedSlotId);
      } catch (engineError) {
        console.error("offerEngine.onSlotBecameAvailable failed after waitlist cancel:", engineError);
      }
    }
    res.json({ data: entry });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
