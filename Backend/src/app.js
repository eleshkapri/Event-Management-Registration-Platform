const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const authRouter = require("./routes/auth.routes");
const dashboardRouter = require("./routes/dashboard.routes");
const eventRouter = require("./routes/event.routes");
const publicRouter = require("./routes/public.routes");
const uploadRouter = require("./routes/upload.routes");
const adminRouter = require("./routes/admin.routes");
const { sanitizeRequestPayload } = require("./middlewares/sanitize.middleware");
const { UPLOAD_ROOT } = require("./middlewares/upload.middleware");

const app = express();
app.disable("x-powered-by");

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 120;
const rateBuckets = new Map();

function securityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  next();
}

function apiRateLimiter(req, res, next) {
  const key = req.ip || "local";
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (rateBuckets.size > 5000) rateBuckets.clear();
    return next();
  }
  entry.count += 1;
  if (entry.count > RATE_MAX_REQUESTS) {
    return res.status(429).json({ message: "Too many requests. Please try again shortly." });
  }
  return next();
}

const LOCAL_DEV_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

function isAllowedCorsOrigin(origin) {
  const configured = String(process.env.CLIENT_URL || "http://localhost:5173").trim();
  if (!origin) return true;
  if (origin === configured) return true;
  if (process.env.NODE_ENV !== "production" && LOCAL_DEV_ORIGIN_RE.test(origin)) {
    return true;
  }
  return false;
}

app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => callback(null, isAllowedCorsOrigin(origin)),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());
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
