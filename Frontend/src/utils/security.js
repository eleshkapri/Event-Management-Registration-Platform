/**
 * Frontend input sanitization, safe URL/email checks, and magic-byte upload validation helpers.
 */

const HTML_TAG_RE = /<[^>]*>/g;
const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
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

export function sanitizeText(value, maxLength = 500) {
  if (value === null || value === undefined) return "";
  return stripControlChars(String(value))
    .replace(HTML_TAG_RE, "")
    .trim()
    .slice(0, maxLength);
}

export function sanitizeSlug(value, fallback = "event") {
  const cleaned = String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return cleaned || fallback;
}

export function safeEmailHref(email) {
  const clean = sanitizeText(email, 120);
  if (!clean || /[?&\r\n\s]/.test(clean) || !EMAIL_RE.test(clean)) {
    return null;
  }
  return `mailto:${clean}`;
}

export function sanitizeHttpUrl(url) {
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

export function isSafeHttpUrl(url) {
  if (!url || !String(url).trim()) return true;
  return Boolean(sanitizeHttpUrl(url));
}

export function resolveApiOrigin() {
  const envUrl = typeof import.meta !== "undefined" ? import.meta.env?.VITE_API_URL : "";
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.origin;
    } catch {
      // fall back safely
    }
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return window.location.origin;
    }
  }
  return "http://localhost:3000";
}

export function safeMediaSrc(url, fallback = "/images/hero-auditorium.jpg") {
  if (!url || typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (trimmed.startsWith("/images/") && !trimmed.includes("..")) {
    return trimmed;
  }
  if (trimmed.startsWith("/uploads/") && !trimmed.includes("..")) {
    return `${resolveApiOrigin()}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "blob:") return trimmed;
    if ((parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password) {
      return parsed.href;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function safeInternalPath(path, fallback = "/") {
  if (!path || typeof path !== "string") return fallback;
  const trimmed = path.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return trimmed;
  }
  return fallback;
}

export function sanitizeRecord(record, maxValueLen = 1000) {
  const clean = {};
  for (const [rawKey, rawVal] of Object.entries(record || {})) {
    const key = sanitizeText(rawKey, 120);
    if (!key || FORBIDDEN_KEYS.has(key)) continue;
    clean[key] = Array.isArray(rawVal)
      ? rawVal.slice(0, 25).map((item) => sanitizeText(item, 200))
      : sanitizeText(rawVal, maxValueLen);
  }
  return clean;
}

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;
const ALLOWED_ATTACHMENT_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);
const ALLOWED_ATTACHMENT_EXT_RE = /\.(pdf|png|jpe?g|webp)$/i;

export function validateImageUpload(file, maxSizeMb = 3) {
  if (!file) return { valid: false, error: "No file selected." };
  if (!ALLOWED_IMAGE_TYPES.has(file.type) || !ALLOWED_IMAGE_EXT_RE.test(file.name || "")) {
    return {
      valid: false,
      error: "Only PNG, JPG, and WebP images are permitted.",
    };
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    return {
      valid: false,
      error: `Image must be between 1 byte and ${maxSizeMb} MB.`,
    };
  }
  return { valid: true, error: "" };
}

export async function validateImageWithSignature(file, maxSizeMb = 3) {
  const basic = validateImageUpload(file, maxSizeMb);
  if (!basic.valid) return basic;
  if (typeof file.slice !== "function") return basic;

  try {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isPng =
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    const isJpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isWebp =
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;

    if (!isPng && !isJpg && !isWebp) {
      return {
        valid: false,
        error: "File contents do not match a valid PNG, JPG, or WebP image.",
      };
    }
    return { valid: true, error: "" };
  } catch {
    return { valid: false, error: "Could not verify uploaded image signature." };
  }
}

export function validateAttachmentUpload(file, maxSizeMb = 5) {
  if (!file) return { valid: false, error: "No file selected." };
  if (!ALLOWED_ATTACHMENT_TYPES.has(file.type) || !ALLOWED_ATTACHMENT_EXT_RE.test(file.name || "")) {
    return {
      valid: false,
      error: "Only PDF, PNG, JPG, or WebP files are allowed.",
    };
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    return {
      valid: false,
      error: `Attachment must be under ${maxSizeMb} MB.`,
    };
  }
  return { valid: true, error: "" };
}
