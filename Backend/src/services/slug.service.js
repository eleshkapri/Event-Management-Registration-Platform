const crypto = require("crypto");
const Event = require("../models/event.model");

function sanitizeSlug(value, fallback = "event") {
  const cleaned = String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return cleaned || fallback;
}

/**
 * Generates a unique URL slug across all events, appending numeric or hex suffixes on collision.
 */
async function generateUniqueEventSlug(name, excludeEventId = null) {
  const base = sanitizeSlug(name, "event");
  const excludeFilter = excludeEventId ? { _id: { $ne: excludeEventId } } : {};

  if (!(await Event.exists({ slug: base, ...excludeFilter }))) {
    return base;
  }

  for (let suffix = 2; suffix <= 15; suffix += 1) {
    const candidate = `${base.slice(0, 74)}-${suffix}`;
    if (!(await Event.exists({ slug: candidate, ...excludeFilter }))) {
      return candidate;
    }
  }

  const randomHex = crypto.randomBytes(2).toString("hex");
  return `${base.slice(0, 74)}-${randomHex}`;
}

module.exports = { sanitizeSlug, generateUniqueEventSlug };
