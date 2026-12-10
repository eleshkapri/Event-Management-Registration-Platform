const { Router } = require("express");
const { getPublicEventBySlugController } = require("../controllers/publicEvent.controller");

const publicRouter = Router();

publicRouter.get("/events/:slug", getPublicEventBySlugController);

module.exports = publicRouter;
