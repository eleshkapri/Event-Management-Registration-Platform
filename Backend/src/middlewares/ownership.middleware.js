const mongoose = require("mongoose");
const Event = require("../models/event.model");

/**
 * Enforces strict server-side multi-tenant event ownership.
 */
async function verifyEventOwnership(req, res, next) {
  try {
    const eventId = req.params.eventId || req.params.id;
    if (!eventId || !mongoose.isValidObjectId(eventId)) {
      return res.status(400).json({ message: "Invalid event identifier." });
    }

    const event = await Event.findById(eventId);
    if (!event) {
      return res.status(404).json({ message: "Event not found." });
    }

    if (String(event.organizationId) !== String(req.organization._id)) {
      return res.status(403).json({
        message: "You do not have permission to access or modify this event.",
      });
    }

    req.event = event;
    return next();
  } catch {
    return res.status(500).json({ message: "Unable to verify event ownership." });
  }
}

module.exports = { verifyEventOwnership };
