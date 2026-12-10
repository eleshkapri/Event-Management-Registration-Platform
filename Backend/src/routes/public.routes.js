const { Router } = require("express");
const { getPublicEventBySlugController } = require("../controllers/publicEvent.controller");
const {
  getPublicTicketPassController,
  registerParticipantController,
} = require("../controllers/registration.controller");

const REG_WINDOW_MS = 60 * 1000;
const REG_MAX_ATTEMPTS = 40;
const registrationBuckets = new Map();

function registrationRateLimiter(req, res, next) {
  const key = req.ip || "local";
  const now = Date.now();
  const entry = registrationBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    registrationBuckets.set(key, { count: 1, resetAt: now + REG_WINDOW_MS });
    if (registrationBuckets.size > 5000) registrationBuckets.clear();
    return next();
  }
  entry.count += 1;
  if (entry.count > REG_MAX_ATTEMPTS) {
    return res.status(429).json({
      message: "Too many registration attempts from your network. Please wait a minute and retry.",
    });
  }
  return next();
}

const publicRouter = Router();

publicRouter.get("/events/:slug", getPublicEventBySlugController);
publicRouter.post("/events/:slug/register", registrationRateLimiter, registerParticipantController);
publicRouter.get("/tickets/:registrationId", getPublicTicketPassController);

module.exports = publicRouter;
