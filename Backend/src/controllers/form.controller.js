const { updateFormSchema } = require("../validators/form.validator");
const { serializeEventWithCategories } = require("./event.controller");

async function updateEventFormController(req, res) {
  try {
    const parsed = updateFormSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid registration form definition.",
      });
    }

    const event = req.event;
    event.formFields = parsed.data.formFields;
    event.markModified("formFields");
    await event.save();

    const serialized = await serializeEventWithCategories(event);
    return res.status(200).json({
      message: "Dynamic registration form saved.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not save registration form configuration." });
  }
}

module.exports = { updateEventFormController };
