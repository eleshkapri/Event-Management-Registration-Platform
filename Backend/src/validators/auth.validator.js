const { z } = require("zod");
const { sanitizeText } = require("../utils/security");

const registerSchema = z.object({
  name: z
    .string()
    .transform((v) => sanitizeText(v, 120))
    .refine((v) => v.length >= 2, "Organization name must be at least 2 characters."),
  email: z
    .string()
    .transform((v) => sanitizeText(v, 120).toLowerCase())
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Please enter a valid organization email."),
  phone: z
    .string()
    .transform((v) => sanitizeText(v, 40))
    .refine((v) => /^[+\d\s()-]{7,18}$/.test(v), "Please enter a valid phone number."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must not exceed 128 characters."),
  description: z
    .string()
    .transform((v) => sanitizeText(v, 1000))
    .refine((v) => v.length >= 10, "Organization description must be at least 10 characters."),
});

const loginSchema = z.object({
  email: z
    .string()
    .transform((v) => sanitizeText(v, 120).toLowerCase())
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Please enter a valid organization email."),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters.")
    .max(128, "Password must not exceed 128 characters."),
});

module.exports = { registerSchema, loginSchema };
