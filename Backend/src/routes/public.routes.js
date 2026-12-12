const { Router } = require("express");
const {
  getPublicEventBySlugController,
  listPublicEventsController,
} = require("../controllers/publicEvent.controller");
const {
  getPublicTicketPassController,
  registerParticipantController,
} = require("../controllers/registration.controller");
const { createRateLimiter } = require("../middlewares/rateLimit.middleware");

const registrationRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: "Too many registration attempts from your network. Please wait a minute and retry.",
});

const ticketLookupRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: "Too many ticket verification requests. Please retry shortly.",
});

const publicRouter = Router();

publicRouter.get("/events", listPublicEventsController);
publicRouter.get("/events/:slug", getPublicEventBySlugController);
publicRouter.post("/events/:slug/register", registrationRateLimiter, registerParticipantController);
publicRouter.get("/tickets/:registrationId", ticketLookupRateLimiter, getPublicTicketPassController);

module.exports = publicRouter;
