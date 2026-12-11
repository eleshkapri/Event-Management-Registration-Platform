const { z } = require("zod");
const { sanitizeText } = require("../utils/security");

function optionalWindowDateSchema(label) {
  return z
    .string()
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 40))
    .superRefine((val, ctx) => {
      if (val && Number.isNaN(new Date(val).getTime())) {
        ctx.addIssue({
          code: "custom",
          message: `${label} is not a valid date/time.`,
        });
      }
    });
}

const ticketCategoryItemSchema = z.object({
  id: z
    .string()
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 64)),
  name: z
    .string()
    .transform((v) => sanitizeText(v, 80))
    .refine((v) => v.length >= 2, "Every ticket category name must be at least 2 characters."),
  description: z
    .string()
    .optional()
    .default("")
    .transform((v) => sanitizeText(v, 260)),
  quantity: z.coerce
    .number()
    .int()
    .min(1, "Ticket category seat limit must be at least 1.")
    .max(50000, "Ticket category seat limit cannot exceed 50,000."),
});

const updateTicketsSchema = z
  .object({
    maxCapacity: z.coerce
      .number()
      .int()
      .min(1, "Maximum event capacity must be at least 1 seat.")
      .max(50000, "Maximum event capacity cannot exceed 50,000."),
    registrationStartDate: optionalWindowDateSchema("Registration open date"),
    registrationEndDate: optionalWindowDateSchema("Registration close date"),
    ticketCategories: z
      .array(ticketCategoryItemSchema)
      .min(1, "Keep at least one complimentary ticket category.")
      .max(12, "Up to 12 ticket categories are allowed per event."),
  })
  .superRefine((data, ctx) => {
    const seen = new Set();
    const seenIds = new Set();
    for (let i = 0; i < data.ticketCategories.length; i += 1) {
      const row = data.ticketCategories[i];
      if (row.id) {
        if (seenIds.has(row.id)) {
          ctx.addIssue({
            code: "custom",
            path: ["ticketCategories", i, "id"],
            message: "Duplicate ticket category identifier submitted.",
          });
          return;
        }
        seenIds.add(row.id);
      }
      const key = row.name.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["ticketCategories", i, "name"],
          message: `Duplicate ticket category name "${row.name}".`,
        });
        return;
      }
      seen.add(key);
    }

    if (data.registrationStartDate && data.registrationEndDate) {
      const start = new Date(data.registrationStartDate);
      const end = new Date(data.registrationEndDate);
      if (end <= start) {
        ctx.addIssue({
          code: "custom",
          path: ["registrationEndDate"],
          message: "Registration close date must be after the registration opening date.",
        });
      }
    }
  });

module.exports = { updateTicketsSchema };
