const { z } = require("zod");
const { sanitizeHttpUrl, sanitizeMediaPath, sanitizeText } = require("../utils/security");

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+\d\s()-]{7,20}$/;

function validateOptionalHttpField(label) {
  return z
    .string()
    .optional()
    .transform((v) => String(v ?? "").trim())
    .superRefine((val, ctx) => {
      if (val && !sanitizeHttpUrl(val)) {
        ctx.addIssue({
          code: "custom",
          message: `${label} must start with http:// or https://.`,
        });
      }
    })
    .transform((val) => (val ? sanitizeHttpUrl(val) : ""));
}

function optionalEventWindowField(label) {
  return z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "", 40))
    .superRefine((val, ctx) => {
      if (val && Number.isNaN(new Date(val).getTime())) {
        ctx.addIssue({
          code: "custom",
          message: `${label} is not a valid date/time.`,
        });
      }
    });
}

function hasEnoughPhoneDigits(phoneStr) {
  return PHONE_RE.test(phoneStr) && phoneStr.replace(/\D/g, "").length >= 6;
}

function validateMediaField(fallback = "") {
  return z
    .string()
    .optional()
    .transform((v) => String(v ?? "").trim())
    .superRefine((val, ctx) => {
      if (val && !sanitizeMediaPath(val, "")) {
        ctx.addIssue({
          code: "custom",
          message: "Media asset must be an uploaded /uploads/ path, stock /images/ path, or valid http(s) URL.",
        });
      }
    })
    .transform((val) => sanitizeMediaPath(val, fallback));
}

const ticketStarterSchema = z.object({
  name: z
    .string()
    .transform((v) => sanitizeText(v, 80))
    .refine((v) => v.length >= 2, "Ticket category name must be at least 2 characters."),
  description: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "", 220)),
  quantity: z.coerce
    .number()
    .int()
    .min(1, "Ticket quantity must be at least 1.")
    .max(50000, "Ticket quantity cannot exceed 50,000."),
});

const baseEventFields = {
  name: z
    .string()
    .transform((v) => sanitizeText(v, 140))
    .refine((v) => v.length >= 3, "Event name must be at least 3 characters."),
  description: z
    .string()
    .transform((v) => sanitizeText(v, 2500))
    .refine((v) => v.length >= 15, "Event description must be at least 15 characters."),
  category: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v || "Tech Conference", 60))
    .refine((v) => v.length >= 2, "Category must be at least 2 characters."),
  date: z
    .string()
    .transform((v) => sanitizeText(v, 20))
    .refine((v) => DATE_RE.test(v), "Event date must use YYYY-MM-DD format."),
  startTime: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v || "09:00", 10))
    .refine((v) => TIME_RE.test(v), "Start time must use HH:MM format."),
  endTime: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v || "17:00", 10))
    .refine((v) => TIME_RE.test(v), "End time must use HH:MM format."),
  mode: z.enum(["offline", "online", "hybrid"]).default("offline"),
  venue: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "", 240)),
  meetingLink: validateOptionalHttpField("Meeting link"),
  organizerDetails: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "", 200)),
  contactEmail: z
    .string()
    .transform((v) => sanitizeText(v, 120).toLowerCase())
    .refine((v) => EMAIL_RE.test(v), "Please provide a valid contact email address."),
  contactPhone: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "", 40))
    .refine((v) => !v || hasEnoughPhoneDigits(v), "Please enter a valid contact phone number."),
  bannerUrl: validateMediaField("/images/hero-auditorium.jpg"),
  logoUrl: validateMediaField(""),
  galleryImages: z
    .array(z.string())
    .max(6, "Up to 6 gallery images are allowed.")
    .optional()
    .default([])
    .superRefine((arr, ctx) => {
      if (arr.some((item) => item && !sanitizeMediaPath(item, ""))) {
        ctx.addIssue({
          code: "custom",
          message: "All gallery items must be valid uploaded or http(s) image paths.",
        });
      }
    })
    .transform((arr) => arr.map((u) => sanitizeMediaPath(u, "")).filter(Boolean)),
  promoVideoUrl: validateOptionalHttpField("Promotional video URL"),
  maxCapacity: z.coerce
    .number()
    .int()
    .min(1, "Maximum capacity must be at least 1 seat.")
    .max(50000, "Maximum capacity cannot exceed 50,000.")
    .default(150),
  registrationStartDate: optionalEventWindowField("Registration open date"),
  registrationEndDate: optionalEventWindowField("Registration close date"),
};

const createEventSchema = z
  .object({
    ...baseEventFields,
    ticketCategories: z.array(ticketStarterSchema).min(1).max(10).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode !== "online" && !data.venue) {
      ctx.addIssue({
        code: "custom",
        path: ["venue"],
        message: "Venue address is required for in-person and hybrid events.",
      });
    }
    if (data.mode !== "offline" && !data.meetingLink) {
      ctx.addIssue({
        code: "custom",
        path: ["meetingLink"],
        message: "Meeting link is required for online and hybrid events.",
      });
    }
    if (data.registrationStartDate || data.registrationEndDate) {
      const start = data.registrationStartDate ? new Date(data.registrationStartDate) : new Date();
      const end = data.registrationEndDate
        ? new Date(data.registrationEndDate)
        : new Date(`${data.date}T23:59:59Z`);
      if (end <= start) {
        ctx.addIssue({
          code: "custom",
          path: ["registrationEndDate"],
          message: "Registration closing time must be after opening time.",
        });
      }
    }
  });

const updateEventSchema = z.object(baseEventFields).partial();

const updateEventStatusSchema = z.object({
  status: z.enum(["draft", "published", "closed", "cancelled"], {
    message: "Status must be one of draft, published, closed, or cancelled.",
  }),
});

module.exports = { createEventSchema, updateEventSchema, updateEventStatusSchema };
