const { z } = require("zod");

const toggleOrgStatusSchema = z.object({
  isActive: z.boolean({ message: "isActive boolean flag is required." }),
});

const adminEventModerationSchema = z.object({
  status: z.enum(["takedown", "draft", "published", "closed", "cancelled"], {
    message: "Invalid moderation status for platform event.",
  }),
});

module.exports = {
  toggleOrgStatusSchema,
  adminEventModerationSchema,
};
