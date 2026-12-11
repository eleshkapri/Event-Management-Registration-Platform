const { Router } = require("express");
const {
  getMeController,
  loginOrganizationController,
  logoutOrganizationController,
  registerOrganizationController,
} = require("../controllers/auth.controller");
const { authOrganization } = require("../middlewares/auth.middleware");
const { createRateLimiter } = require("../middlewares/rateLimit.middleware");
const { handleOptionalImageUpload } = require("../middlewares/upload.middleware");

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many authentication attempts. Please wait a few minutes and try again.",
});

const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  handleOptionalImageUpload("logo"),
  registerOrganizationController
);
authRouter.post("/login", authRateLimiter, loginOrganizationController);
authRouter.post("/logout", logoutOrganizationController);
authRouter.get("/get-me", authOrganization, getMeController);

module.exports = authRouter;
