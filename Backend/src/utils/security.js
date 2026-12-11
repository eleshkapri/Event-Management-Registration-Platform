const crypto = require("crypto");

const HTML_TAG_RE = /<[^<>]*>/g;
const UNCLOSED_TAG_TAIL_RE = /<[a-z!/][^>]*$/i;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const LOCAL_DEV_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

function stripControlChars(str) {
  let out = "";
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code >= 32 && (code < 127 || code > 159)) {
      out += str[i];
    } else if (code === 10 || code === 13 || code === 9) {
      out += " ";
    }
  }
  return out;
}

function sanitizeText(value, maxLength = 500) {
  if (value === null || value === undefined) return "";
  let clean = stripControlChars(String(value));
  let prev = "";
  // Loop until nested/overlapping HTML fragments (e.g. <scr<script>ipt>) are stripped.
  do {
    prev = clean;
    clean = clean.replace(HTML_TAG_RE, "");
  } while (clean !== prev);
  clean = clean.replace(UNCLOSED_TAG_TAIL_RE, "");
  return clean.trim().slice(0, maxLength);
}

function sanitizeMongoObject(input, { allowTopLevelDots = false } = {}) {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMongoObject(item));
  }
  if (input && typeof input === "object" && !(input instanceof Date) && !Buffer.isBuffer(input)) {
    const clean = {};
    for (const [key, val] of Object.entries(input)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith("$") || (!allowTopLevelDots && key.includes("."))) {
        continue;
      }
      // Always strip dotted keys at any nested level below an explicit top-level answer map.
      clean[key] = sanitizeMongoObject(val, { allowTopLevelDots: false });
    }
    return clean;
  }
  return input;
}

function detectImageExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  if (isPng) return ".png";

  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (isJpg) return ".jpg";

  const isWebp =
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50;
  if (isWebp) return ".webp";

  return null;
}

function sanitizeHttpUrl(url) {
  const raw = String(url || "").trim();
  if (!raw || raw.length > 1024 || /[\r\n\t]/.test(raw)) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    if (parsed.username || parsed.password) return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function sanitizeMediaPath(url, fallback = "") {
  if (!url || typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.length > 1024 ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    /[<>"'\r\n\t]/.test(trimmed) ||
    /%2e/i.test(trimmed)
  ) {
    return fallback;
  }
  if (trimmed.startsWith("/images/") || trimmed.startsWith("/uploads/")) {
    return trimmed;
  }
  const safeExternal = sanitizeHttpUrl(trimmed);
  return safeExternal || fallback;
}

function normalizeOrigin(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== "string") return "";
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // invalid origin
  }
  return "";
}

function getAllowedClientOrigins() {
  const configuredList = [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    process.env.PUBLIC_URL,
    process.env.QR_BASE_URL,
    ...(String(process.env.CORS_ORIGINS || "").split(",")),
  ]
    .map((val) => normalizeOrigin(val))
    .filter(Boolean);

  if (configuredList.length === 0) {
    configuredList.push("http://localhost:5173");
  }
  return new Set(configuredList);
}

function hasExplicitAllowedClientOrigin() {
  return [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    process.env.PUBLIC_URL,
    process.env.QR_BASE_URL,
    ...(String(process.env.CORS_ORIGINS || "").split(",")),
  ]
    .map((val) => normalizeOrigin(val))
    .some(Boolean);
}

function isAllowedClientOrigin(origin) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (getAllowedClientOrigins().has(normalized)) return true;
  if (process.env.NODE_ENV !== "production" && LOCAL_DEV_ORIGIN_RE.test(normalized)) {
    return true;
  }
  return false;
}

function purgeExpiredRateBuckets(buckets, now = Date.now(), maxCap = 5000) {
  for (const [k, v] of buckets.entries()) {
    if (!v || now > v.resetAt) {
      buckets.delete(k);
    }
  }
  while (buckets.size > maxCap) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

function hashTokenDigest(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && !secret.startsWith("replace_with")) {
    if (process.env.NODE_ENV === "production" && secret.length < 24) {
      throw new Error("JWT_SECRET must be at least 24 characters in production.");
    }
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set to a strong secret in production.");
  }
  if (!global.__ecDevJwtSecret) {
    global.__ecDevJwtSecret = crypto.randomBytes(32).toString("hex");
  }
  return global.__ecDevJwtSecret;
}

module.exports = {
  sanitizeText,
  sanitizeMongoObject,
  detectImageExtension,
  sanitizeHttpUrl,
  sanitizeMediaPath,
  normalizeOrigin,
  isAllowedClientOrigin,
  hasExplicitAllowedClientOrigin,
  purgeExpiredRateBuckets,
  hashTokenDigest,
  getJwtSecret,
};
