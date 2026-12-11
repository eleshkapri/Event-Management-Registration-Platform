const { z } = require("zod");
const { sanitizeText } = require("../utils/security");

const ALLOWED_FIELD_TYPES = [
  "short_text",
  "long_text",
  "email",
  "phone",
  "number",
  "dropdown",
  "radio",
  "checkbox",
  "date",
  "file",
];

const CHOICE_TYPES = new Set(["dropdown", "radio", "checkbox"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+\d\s()-]{7,18}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(dateStr) {
  if (!DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function hasValidPhoneDigits(phoneStr) {
  if (!PHONE_RE.test(phoneStr)) return false;
  return phoneStr.replace(/\D/g, "").length >= 6;
}

function optionalNumericBound(label) {
  return z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === null || val === undefined || String(val).trim() === "") {
        return undefined;
      }
      const parsed = Number(val);
      if (!Number.isFinite(parsed)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a valid number.` });
        return z.NEVER;
      }
      return parsed;
    });
}

const formFieldSchema = z
  .object({
    id: z
      .string()
      .transform((v) => sanitizeText(v, 64))
      .refine((v) => v.length >= 2, "Field ID is required."),
    label: z
      .string()
      .transform((v) => sanitizeText(v, 120))
      .refine((v) => v.length >= 1, "Every field must have a label."),
    type: z.enum(ALLOWED_FIELD_TYPES),
    required: z.boolean().optional().default(false),
    placeholder: z
      .string()
      .optional()
      .default("")
      .transform((v) => sanitizeText(v, 160)),
    options: z
      .array(z.string())
      .max(30, "Up to 30 options are allowed per choice field.")
      .optional()
      .default([])
      .transform((arr) => arr.map((opt) => sanitizeText(opt, 120)).filter(Boolean)),
    min: optionalNumericBound("Minimum value"),
    max: optionalNumericBound("Maximum value"),
    minLength: optionalNumericBound("Minimum length"),
    maxLength: optionalNumericBound("Maximum length"),
  })
  .superRefine((field, ctx) => {
    if (CHOICE_TYPES.has(field.type) && field.options.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: `"${field.label}" requires at least one non-empty option.`,
      });
    }
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      ctx.addIssue({
        code: "custom",
        path: ["max"],
        message: `"${field.label}" maximum value must be greater than or equal to minimum value.`,
      });
    }
    if (field.minLength !== undefined && field.minLength < 0) {
      ctx.addIssue({
        code: "custom",
        path: ["minLength"],
        message: `"${field.label}" minimum length cannot be negative.`,
      });
    }
    if (field.maxLength !== undefined && field.maxLength < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["maxLength"],
        message: `"${field.label}" maximum length must be at least 1.`,
      });
    }
    if (
      field.minLength !== undefined &&
      field.maxLength !== undefined &&
      field.minLength > field.maxLength
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxLength"],
        message: `"${field.label}" maximum length must be greater than or equal to minimum length.`,
      });
    }
  })
  .transform((field) => {
    const out = {
      id: field.id,
      label: field.label,
      type: field.type,
      required: Boolean(field.required),
      placeholder: field.placeholder,
      options: CHOICE_TYPES.has(field.type) ? field.options : [],
    };
    if (field.type === "number") {
      if (field.min !== undefined) out.min = field.min;
      if (field.max !== undefined) out.max = field.max;
    }
    if (field.type === "short_text" || field.type === "long_text") {
      if (field.minLength !== undefined) out.minLength = Math.floor(field.minLength);
      if (field.maxLength !== undefined) out.maxLength = Math.floor(field.maxLength);
    }
    return out;
  });

const updateFormSchema = z.object({
  formFields: z
    .array(formFieldSchema)
    .min(1, "Include at least one field in the registration form.")
    .max(30, "A registration form can contain at most 30 fields.")
    .superRefine((fields, ctx) => {
      const seenLabels = new Set();
      const seenIds = new Set();
      for (let i = 0; i < fields.length; i += 1) {
        if (seenIds.has(fields[i].id)) {
          ctx.addIssue({
            code: "custom",
            path: [i, "id"],
            message: `Duplicate field ID "${fields[i].id}". Each field ID must be unique.`,
          });
          return;
        }
        seenIds.add(fields[i].id);

        const key = fields[i].label.toLowerCase();
        if (seenLabels.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: [i, "label"],
            message: `Duplicate field label "${fields[i].label}". Each field label must be unique.`,
          });
          return;
        }
        seenLabels.add(key);
      }
    }),
});

/**
 * Shared server-side dynamic registration validator reused when visitors register.
 */
function validateDynamicSubmission(fields = [], rawAnswers = {}) {
  const answers = rawAnswers && typeof rawAnswers === "object" && !Array.isArray(rawAnswers) ? rawAnswers : {};
  const fieldErrors = {};
  const sanitizedData = {};
  let participantName = "";
  let participantEmail = "";
  let participantPhone = "";

  for (const field of fields) {
    const rawVal = answers[field.label];

    if (field.type === "checkbox") {
      const selected = Array.isArray(rawVal)
        ? rawVal
            .filter((item) => typeof item === "string")
            .map((item) => sanitizeText(item, 120))
            .filter(Boolean)
        : [];
      if (field.required && selected.length === 0) {
        fieldErrors[field.label] = `${field.label} is required.`;
        continue;
      }
      if (selected.length > 0 && Array.isArray(field.options) && field.options.length > 0) {
        const allowed = new Set(field.options);
        if (selected.some((opt) => !allowed.has(opt))) {
          fieldErrors[field.label] = `Invalid option selected for ${field.label}.`;
          continue;
        }
      }
      sanitizedData[field.label] = selected;
      continue;
    }

    if (
      rawVal !== undefined &&
      rawVal !== null &&
      typeof rawVal !== "string" &&
      !(field.type === "number" && typeof rawVal === "number")
    ) {
      fieldErrors[field.label] = `Please provide a valid value for ${field.label}.`;
      continue;
    }

    const rawText = sanitizeText(rawVal ?? "", 5000);
    const maxCap = field.type === "long_text" ? 1200 : 240;

    if (field.required && !rawText) {
      fieldErrors[field.label] = `${field.label} is required.`;
      continue;
    }
    if (!rawText) {
      sanitizedData[field.label] = "";
      continue;
    }

    if ((field.type === "short_text" || field.type === "long_text") && field.maxLength !== undefined) {
      if (rawText.length > field.maxLength) {
        fieldErrors[field.label] = `${field.label} must not exceed ${field.maxLength} characters.`;
        continue;
      }
    }

    const cleanVal = rawText.slice(0, maxCap);

    if (field.type === "email") {
      if (!EMAIL_RE.test(cleanVal)) {
        fieldErrors[field.label] = `Please enter a valid email for ${field.label}.`;
        continue;
      }
      if (!participantEmail) participantEmail = cleanVal.toLowerCase();
    } else if (field.type === "phone") {
      if (!hasValidPhoneDigits(cleanVal)) {
        fieldErrors[field.label] = `Please enter a valid phone number for ${field.label}.`;
        continue;
      }
      if (!participantPhone) participantPhone = cleanVal;
    } else if (field.type === "number") {
      const num = Number(cleanVal);
      if (!Number.isFinite(num)) {
        fieldErrors[field.label] = `${field.label} must be a valid number.`;
        continue;
      }
      if (field.min !== undefined && num < field.min) {
        fieldErrors[field.label] = `${field.label} must be at least ${field.min}.`;
        continue;
      }
      if (field.max !== undefined && num > field.max) {
        fieldErrors[field.label] = `${field.label} must be at most ${field.max}.`;
        continue;
      }
    } else if (field.type === "dropdown" || field.type === "radio") {
      if (Array.isArray(field.options) && field.options.length > 0 && !field.options.includes(cleanVal)) {
        fieldErrors[field.label] = `Please choose a valid option for ${field.label}.`;
        continue;
      }
    } else if (field.type === "date") {
      if (!isValidCalendarDate(cleanVal)) {
        fieldErrors[field.label] = `Please provide a valid date for ${field.label}.`;
        continue;
      }
    } else if (field.type === "file") {
      if (cleanVal.includes("..") || cleanVal.includes("\\") || cleanVal.includes("/")) {
        fieldErrors[field.label] = `Invalid filename for ${field.label}.`;
        continue;
      }
    } else if (field.type === "short_text" || field.type === "long_text") {
      if (field.minLength !== undefined && cleanVal.length < field.minLength) {
        fieldErrors[field.label] = `${field.label} requires at least ${field.minLength} characters.`;
        continue;
      }
      if (!participantName && /name/i.test(field.label)) {
        participantName = cleanVal;
      }
    }

    sanitizedData[field.label] = cleanVal;
  }

  const fallbackEmailRaw = sanitizeText(answers["Email Address"] || "", 120).toLowerCase();
  const fallbackPhoneRaw = sanitizeText(answers["Phone Number"] || "", 40);

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    submittedData: sanitizedData,
    participantName: participantName || sanitizeText(answers["Full Name"] || "", 120),
    participantEmail:
      participantEmail || (EMAIL_RE.test(fallbackEmailRaw) ? fallbackEmailRaw : ""),
    participantPhone:
      participantPhone || (hasValidPhoneDigits(fallbackPhoneRaw) ? fallbackPhoneRaw : ""),
  };
}

module.exports = {
  ALLOWED_FIELD_TYPES,
  updateFormSchema,
  validateDynamicSubmission,
};
