const { Router } = require("express");
const {
  adminLoginController,
  getAdminOverviewController,
  moderateEventStatusController,
  toggleOrganizationStatusController,
} = require("../controllers/admin.controller");
const { requireAdmin } = require("../middlewares/admin.middleware");
const { authOrganization } = require("../middlewares/auth.middleware");

const adminRouter = Router();

adminRouter.post("/login", adminLoginController);

adminRouter.use(authOrganization, requireAdmin);

adminRouter.get("/overview", getAdminOverviewController);
adminRouter.patch("/organizations/:id/status", toggleOrganizationStatusController);
adminRouter.patch("/events/:id/status", moderateEventStatusController);

module.exports = adminRouter;
