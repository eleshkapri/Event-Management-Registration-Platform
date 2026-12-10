const crypto = require("crypto");

const HTML_TAG_RE = /<[^>]*>/g;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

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
  return stripControlChars(String(value))
    .replace(HTML_TAG_RE, "")
    .trim()
    .slice(0, maxLength);
}

function sanitizeMongoObject(input) {
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMongoObject(item));
  }
  if (input && typeof input === "object" && !(input instanceof Date) && !Buffer.isBuffer(input)) {
    const clean = {};
    for (const [key, val] of Object.entries(input)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
        continue;
      }
      clean[key] = sanitizeMongoObject(val);
    }
    return clean;
  }
  return input;
}

function detectImageExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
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
  if (!trimmed || trimmed.length > 1024 || trimmed.includes("\\") || trimmed.includes("..")) {
    return fallback;
  }
  if (trimmed.startsWith("/images/") || trimmed.startsWith("/uploads/")) {
    return trimmed;
  }
  const safeExternal = sanitizeHttpUrl(trimmed);
  return safeExternal || fallback;
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && !secret.startsWith("replace_with")) {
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
  getJwtSecret,
};
