const { Router } = require("express");
const { updateLandingPageController } = require("../controllers/builder.controller");
const {
  createEventController,
  deleteEventController,
  getEventByIdController,
  listOrgEventsController,
  updateEventController,
  updateEventStatusController,
} = require("../controllers/event.controller");
const { updateEventFormController } = require("../controllers/form.controller");
const {
  exportEventParticipantsCsvController,
  getEventAnalyticsController,
  listEventParticipantsController,
} = require("../controllers/management.controller");
const {
  syncEventTicketsController,
  updateEventTicketsController,
} = require("../controllers/ticket.controller");
const { authOrganization } = require("../middlewares/auth.middleware");
const { verifyEventOwnership } = require("../middlewares/ownership.middleware");

const eventRouter = Router();

eventRouter.use(authOrganization);

eventRouter.get("/", listOrgEventsController);
eventRouter.post("/", createEventController);
eventRouter.get("/:id", verifyEventOwnership, getEventByIdController);
eventRouter.get("/:id/analytics", verifyEventOwnership, getEventAnalyticsController);
eventRouter.get("/:id/participants", verifyEventOwnership, listEventParticipantsController);
eventRouter.get("/:id/participants/export", verifyEventOwnership, exportEventParticipantsCsvController);
eventRouter.patch("/:id", verifyEventOwnership, updateEventController);
eventRouter.patch("/:id/status", verifyEventOwnership, updateEventStatusController);
eventRouter.put("/:id/landing-page", verifyEventOwnership, updateLandingPageController);
eventRouter.put("/:id/form", verifyEventOwnership, updateEventFormController);
eventRouter.put("/:id/tickets", verifyEventOwnership, updateEventTicketsController);
eventRouter.post("/:id/tickets/sync", verifyEventOwnership, syncEventTicketsController);
eventRouter.delete("/:id", verifyEventOwnership, deleteEventController);

module.exports = eventRouter;
