const { z } = require("zod");
const { sanitizeMediaPath, sanitizeText } = require("../utils/security");

const ALLOWED_TEMPLATES = ["editorial-warm", "summit-split"];
const ALLOWED_THEMES = ["coral", "teal", "ocean", "forest", "charcoal"];
const ALLOWED_FONTS = ["jakarta", "inter", "mono"];
const ALLOWED_SECTION_TYPES = ["about", "schedule", "speakers", "sponsors", "venue", "faqs", "contact"];

function sanitizeItemsArray(items, allowedKeys, maxItems = 25) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, maxItems).map((item) => {
    const clean = {};
    const obj = item && typeof item === "object" ? item : {};
    for (const key of allowedKeys) {
      clean[key] = sanitizeText(obj[key] ?? "", key === "bio" || key === "a" ? 600 : 180);
    }
    return clean;
  });
}

function sanitizeSectionData(type, rawData) {
  const data = rawData && typeof rawData === "object" ? rawData : {};

  switch (type) {
    case "about":
      return {
        summary: sanitizeText(data.summary ?? "", 1400),
        callouts: Array.isArray(data.callouts)
          ? data.callouts.slice(0, 12).map((c) => sanitizeText(c, 180)).filter(Boolean)
          : [],
      };
    case "schedule":
      return {
        items: sanitizeItemsArray(data.items, ["time", "title", "track", "speaker"]),
      };
    case "speakers":
      return {
        items: sanitizeItemsArray(data.items, ["name", "role", "bio"]),
      };
    case "sponsors":
      return {
        items: sanitizeItemsArray(data.items, ["name", "tier"]),
      };
    case "venue":
      return {
        venueName: sanitizeText(data.venueName ?? "", 180),
        address: sanitizeText(data.address ?? "", 280),
        instructions: sanitizeText(data.instructions ?? "", 400),
      };
    case "faqs":
      return {
        items: sanitizeItemsArray(data.items, ["q", "a"]),
      };
    case "contact":
      return {
        organizer: sanitizeText(data.organizer ?? "", 160),
        email: sanitizeText(data.email ?? "", 120),
        phone: sanitizeText(data.phone ?? "", 40),
        hours: sanitizeText(data.hours ?? "", 120),
      };
    default:
      return {};
  }
}

const sectionSchema = z
  .object({
    id: z
      .string()
      .transform((v) => sanitizeText(v, 64))
      .refine((v) => v.length >= 2, "Section ID is required."),
    type: z.enum(ALLOWED_SECTION_TYPES),
    title: z
      .string()
      .transform((v) => sanitizeText(v, 120))
      .refine((v) => v.length >= 1, "Section heading is required."),
    enabled: z.boolean().optional().default(true),
    data: z.record(z.string(), z.unknown()).optional().default({}),
  })
  .transform((sec) => ({
    id: sec.id,
    type: sec.type,
    title: sec.title,
    enabled: sec.enabled !== false,
    data: sanitizeSectionData(sec.type, sec.data),
  }));

function validateMediaString(fallback = "") {
  return z
    .string()
    .transform((v) => v.trim())
    .superRefine((val, ctx) => {
      if (val && !sanitizeMediaPath(val, "")) {
        ctx.addIssue({
          code: "custom",
          message: "Media asset must be a valid uploaded /uploads/ path, stock /images/ path, or http(s) URL.",
        });
      }
    })
    .transform((val) => sanitizeMediaPath(val, fallback));
}

const landingPageUpdateSchema = z.object({
  templateId: z.enum(ALLOWED_TEMPLATES),
  themeColorId: z.enum(ALLOWED_THEMES),
  fontId: z.enum(ALLOWED_FONTS),
  heroHeadline: z
    .string()
    .transform((v) => sanitizeText(v, 180))
    .refine((v) => v.length >= 3, "Hero headline must be at least 3 characters."),
  heroSubheadline: z
    .string()
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 600)),
  highlights: z
    .array(z.string())
    .max(10, "Up to 10 highlight bullets are allowed.")
    .optional()
    .default([])
    .transform((arr) => arr.map((item) => sanitizeText(item, 90)).filter(Boolean)),
  sections: z
    .array(sectionSchema)
    .max(20, "Up to 20 sections are allowed per landing page.")
    .default([]),
  bannerUrl: validateMediaString("/images/hero-auditorium.jpg").optional(),
  logoUrl: validateMediaString("").optional(),
  galleryImages: z
    .array(z.string())
    .max(6, "Up to 6 gallery images are allowed.")
    .optional()
    .superRefine((arr, ctx) => {
      if (arr && arr.some((item) => item && !sanitizeMediaPath(item, ""))) {
        ctx.addIssue({
          code: "custom",
          message: "All gallery items must be valid uploaded or http(s) image paths.",
        });
      }
    })
    .transform((arr) => (arr ? arr.map((u) => sanitizeMediaPath(u, "")).filter(Boolean) : undefined)),
});

module.exports = { landingPageUpdateSchema };
