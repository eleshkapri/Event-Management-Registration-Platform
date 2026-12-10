const { Router } = require("express");
const {
  getMeController,
  loginOrganizationController,
  logoutOrganizationController,
  registerOrganizationController,
} = require("../controllers/auth.controller");
const { authOrganization } = require("../middlewares/auth.middleware");
const { handleOptionalImageUpload } = require("../middlewares/upload.middleware");

const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 25;
const authBuckets = new Map();

function authRateLimiter(req, res, next) {
  const key = req.ip || "local";
  const now = Date.now();
  const entry = authBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    authBuckets.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    if (authBuckets.size > 5000) authBuckets.clear();
    return next();
  }
  entry.count += 1;
  if (entry.count > AUTH_MAX_ATTEMPTS) {
    return res.status(429).json({
      message: "Too many authentication attempts. Please wait a few minutes and try again.",
    });
  }
  return next();
}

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
