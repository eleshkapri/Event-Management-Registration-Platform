const { Router } = require("express");
const {
  adminLoginController,
  getAdminOverviewController,
  moderateEventStatusController,
  toggleOrganizationStatusController,
} = require("../controllers/admin.controller");
const { requireAdmin } = require("../middlewares/admin.middleware");
const { authOrganization } = require("../middlewares/auth.middleware");
const { createRateLimiter } = require("../middlewares/rateLimit.middleware");

const adminAuthRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many administrator login attempts. Please wait 15 minutes before retrying.",
});

const adminRouter = Router();

adminRouter.post("/login", adminAuthRateLimiter, adminLoginController);

adminRouter.use(authOrganization, requireAdmin);

adminRouter.get("/overview", getAdminOverviewController);
adminRouter.patch("/organizations/:id/status", toggleOrganizationStatusController);
adminRouter.patch("/events/:id/status", moderateEventStatusController);

module.exports = adminRouter;
