const { purgeExpiredRateBuckets } = require("../utils/security");

function createRateLimiter({ windowMs, max, message }) {
  const buckets = new Map();

  return function rateLimiterMiddleware(req, res, next) {
    const key = req.ip || "local";
    const now = Date.now();
    const entry = buckets.get(key);

    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 4000) {
        purgeExpiredRateBuckets(buckets, now);
      }
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ message });
    }
    return next();
  };
}

module.exports = { createRateLimiter };
