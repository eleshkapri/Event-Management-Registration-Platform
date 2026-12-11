const { z } = require("zod");

const toggleOrgStatusSchema = z.object({
  isActive: z.boolean({ required_error: "isActive boolean flag is required." }),
});

const adminEventModerationSchema = z.object({
  status: z.enum(["takedown", "draft", "published", "closed", "cancelled"], {
    errorMap: () => ({ message: "Invalid moderation status for platform event." }),
  }),
});

module.exports = {
  toggleOrgStatusSchema,
  adminEventModerationSchema,
};
