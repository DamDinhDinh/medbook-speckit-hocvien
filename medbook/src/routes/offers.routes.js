const express = require("express");
const offerService = require("../services/offerService");
const offerEngine = require("../services/offerEngine");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

router.get("/my-offers", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await offerService.listMyOffers({
      patientId: req.user.patientId,
      status: req.query.status,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.get("/offers", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const data = await offerService.listOffersForStaff({
      status: req.query.status,
      slotId: req.query.slotId,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/accept", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const { releasedSlotId, ...data } = await offerService.acceptOffer({
      offerId: req.params.id,
      user: req.user,
    });
    if (releasedSlotId) {
      // RS-BR-09: lấp chỗ dây chuyền.
      try {
        await offerEngine.onSlotBecameAvailable(releasedSlotId);
      } catch (engineError) {
        console.error("offerEngine.onSlotBecameAvailable failed after swap:", engineError);
      }
    }
    res.json({ data });
  } catch (error) {
    if (error.dispatchSlotId) {
      try {
        await offerEngine.onSlotBecameAvailable(error.dispatchSlotId);
      } catch (engineError) {
        console.error("offerEngine.onSlotBecameAvailable failed after conflict:", engineError);
      }
    }
    next(error);
  }
});

router.post("/offers/:id/decline", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const { offer, slotId } = await offerService.declineOffer({
      offerId: req.params.id,
      user: req.user,
    });
    if (slotId) {
      try {
        await offerEngine.onSlotBecameAvailable(slotId);
      } catch (engineError) {
        console.error("offerEngine.onSlotBecameAvailable failed after decline:", engineError);
      }
    }
    res.json({ data: offer });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
