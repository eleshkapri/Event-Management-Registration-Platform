const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const authRouter = require("./routes/auth.routes");
const dashboardRouter = require("./routes/dashboard.routes");
const eventRouter = require("./routes/event.routes");
const publicRouter = require("./routes/public.routes");
const uploadRouter = require("./routes/upload.routes");
const adminRouter = require("./routes/admin.routes");
const { createRateLimiter } = require("./middlewares/rateLimit.middleware");
const { sanitizeRequestPayload } = require("./middlewares/sanitize.middleware");
const { UPLOAD_ROOT } = require("./middlewares/upload.middleware");
const {
  hasExplicitAllowedClientOrigin,
  isAllowedClientOrigin,
  normalizeOrigin,
} = require("./utils/security");

const app = express();
app.disable("x-powered-by");

if (process.env.NODE_ENV === "production" || process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY === "1") {
  app.set("trust proxy", 1);
}

const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many requests. Please try again shortly.",
});

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function securityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

function enforceCookieCsrfGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();

  // Only validate browser origins when authenticating via cookies without an explicit Bearer header.
  const hasCookieToken = Boolean(req.cookies?.token && typeof req.cookies.token === "string");
  const hasBearerHeader = Boolean(
    req.headers.authorization &&
      typeof req.headers.authorization === "string" &&
      req.headers.authorization.startsWith("Bearer ")
  );
  if (!hasCookieToken || hasBearerHeader) return next();

  // Block sandboxed/opaque origins (e.g. Origin: null from sandboxed iframes).
  if (req.headers.origin !== undefined && !normalizeOrigin(req.headers.origin)) {
    return res.status(403).json({ message: "Disallowed request origin." });
  }

  const candidateOrigin = normalizeOrigin(req.headers.origin) || normalizeOrigin(req.headers.referer);
  const fetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();

  if (fetchSite === "cross-site") {
    // Support split-origin deployments (e.g. Vercel frontend -> Render API) only for explicitly
    // allowlisted origins accompanied by our preflight-protected XHR custom header.
    const isCustomXhr = String(req.headers["x-requested-with"] || "").toLowerCase() === "xmlhttprequest";
    if (
      !candidateOrigin ||
      !hasExplicitAllowedClientOrigin() ||
      !isAllowedClientOrigin(candidateOrigin) ||
      !isCustomXhr
    ) {
      return res.status(403).json({ message: "Cross-site state-changing request rejected." });
    }
    return next();
  }

  if (candidateOrigin && !isAllowedClientOrigin(candidateOrigin)) {
    return res.status(403).json({ message: "Disallowed request origin." });
  }

  return next();
}

app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedClientOrigin(origin)),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());
app.use(enforceCookieCsrfGuard);
app.use(sanitizeRequestPayload);

app.use(
  "/uploads",
  (_req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  },
  express.static(UPLOAD_ROOT, { dotfiles: "ignore", index: false, maxAge: "1d" })
);

app.use("/api", apiRateLimiter);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", stage: "module-10-admin" });
});

app.use("/api/auth", authRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/events", eventRouter);
app.use("/api/public", publicRouter);
app.use("/api/uploads", uploadRouter);
app.use("/api/admin", adminRouter);

app.use((_req, res) => {
  res.status(404).json({ message: "Endpoint not found." });
});

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Malformed JSON request payload." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ message: "Request payload exceeds 100 KB limit." });
  }
  return res.status(500).json({ message: "Internal server error." });
});

module.exports = app;
