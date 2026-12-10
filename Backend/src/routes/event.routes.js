const { Router } = require("express");
const {
  createEventController,
  deleteEventController,
  getEventByIdController,
  listOrgEventsController,
  updateEventController,
} = require("../controllers/event.controller");
const { authOrganization } = require("../middlewares/auth.middleware");
const { verifyEventOwnership } = require("../middlewares/ownership.middleware");

const eventRouter = Router();

eventRouter.use(authOrganization);

eventRouter.get("/", listOrgEventsController);
eventRouter.post("/", createEventController);
eventRouter.get("/:id", verifyEventOwnership, getEventByIdController);
eventRouter.patch("/:id", verifyEventOwnership, updateEventController);
eventRouter.delete("/:id", verifyEventOwnership, deleteEventController);

module.exports = eventRouter;
