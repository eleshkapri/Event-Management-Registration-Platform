const { Router } = require("express");
const { getDashboardSummaryController } = require("../controllers/dashboard.controller");
const { authOrganization } = require("../middlewares/auth.middleware");

const dashboardRouter = Router();

dashboardRouter.get("/summary", authOrganization, getDashboardSummaryController);

module.exports = dashboardRouter;
