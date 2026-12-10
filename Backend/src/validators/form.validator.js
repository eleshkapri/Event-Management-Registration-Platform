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

function optionalNumericBound(label) {
  return z
    .union([z.number(), z.string(), z.null(), z.undefined()])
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
      for (let i = 0; i < fields.length; i += 1) {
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
  const answers = rawAnswers && typeof rawAnswers === "object" ? rawAnswers : {};
  const fieldErrors = {};
  const sanitizedData = {};
  let participantName = "";
  let participantEmail = "";
  let participantPhone = "";

  for (const field of fields) {
    const rawVal = answers[field.label];

    if (field.type === "checkbox") {
      const selected = Array.isArray(rawVal)
        ? rawVal.map((item) => sanitizeText(item, 120)).filter(Boolean)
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

    const cleanVal = sanitizeText(rawVal ?? "", field.type === "long_text" ? 1200 : 240);
    if (field.required && !cleanVal) {
      fieldErrors[field.label] = `${field.label} is required.`;
      continue;
    }
    if (!cleanVal) {
      sanitizedData[field.label] = "";
      continue;
    }

    if (field.type === "email") {
      if (!EMAIL_RE.test(cleanVal)) {
        fieldErrors[field.label] = `Please enter a valid email for ${field.label}.`;
        continue;
      }
      if (!participantEmail) participantEmail = cleanVal.toLowerCase();
    } else if (field.type === "phone") {
      if (!PHONE_RE.test(cleanVal)) {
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
      if (!DATE_RE.test(cleanVal)) {
        fieldErrors[field.label] = `Please provide a valid date for ${field.label}.`;
        continue;
      }
    } else if (field.type === "short_text" || field.type === "long_text") {
      if (field.minLength !== undefined && cleanVal.length < field.minLength) {
        fieldErrors[field.label] = `${field.label} requires at least ${field.minLength} characters.`;
        continue;
      }
      if (field.maxLength !== undefined && cleanVal.length > field.maxLength) {
        fieldErrors[field.label] = `${field.label} must not exceed ${field.maxLength} characters.`;
        continue;
      }
      if (!participantName && /name/i.test(field.label)) {
        participantName = cleanVal;
      }
    }

    sanitizedData[field.label] = cleanVal;
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    submittedData: sanitizedData,
    participantName: participantName || sanitizeText(answers["Full Name"] || "", 120),
    participantEmail: participantEmail || sanitizeText(answers["Email Address"] || "", 120).toLowerCase(),
    participantPhone: participantPhone || sanitizeText(answers["Phone Number"] || "", 40),
  };
}

module.exports = {
  ALLOWED_FIELD_TYPES,
  updateFormSchema,
  validateDynamicSubmission,
};
