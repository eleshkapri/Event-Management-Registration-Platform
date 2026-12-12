const mongoose = require("mongoose");
const TicketCategory = require("../models/ticketCategory.model");
const { syncEventSeatsWithRegistrations } = require("../services/ticket.service");
const { updateTicketsSchema } = require("../validators/ticket.validator");
const { serializeEventWithCategories } = require("./event.controller");

async function updateEventTicketsController(req, res) {
  try {
    const parsed = updateTicketsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid ticket & capacity configuration.",
      });
    }

    const { maxCapacity, registrationStartDate, registrationEndDate, ticketCategories } = parsed.data;
    const event = req.event;

    const existingDocs = await TicketCategory.find({ eventId: event._id }).sort({ order: 1 });
    const existingById = new Map(existingDocs.map((doc) => [String(doc._id), doc]));
    const totalClaimed = existingDocs.reduce((sum, d) => sum + (Number(d.registeredCount) || 0), 0);

    if (maxCapacity < totalClaimed) {
      return res.status(400).json({
        message: `Maximum event capacity (${maxCapacity}) cannot be lower than the ${totalClaimed} seats already claimed.`,
      });
    }

    const keptIds = new Set();
    for (const item of ticketCategories) {
      if (item.id && mongoose.isValidObjectId(item.id) && existingById.has(item.id)) {
        const current = existingById.get(item.id);
        if (item.quantity < current.registeredCount) {
          return res.status(400).json({
            message: `"${item.name}" already has ${current.registeredCount} claimed seats; seat limit cannot be lower than ${current.registeredCount}.`,
          });
        }
        keptIds.add(item.id);
      }
    }

    for (const existing of existingDocs) {
      if (!keptIds.has(String(existing._id)) && existing.registeredCount > 0) {
        return res.status(400).json({
          message: `Cannot remove "${existing.name}" because ${existing.registeredCount} attendee(s) have already registered under this category.`,
        });
      }
    }

    // Delete removed categories only when registeredCount is still 0 (prevents concurrent registration race)
    const idsToDelete = existingDocs
      .filter((existing) => !keptIds.has(String(existing._id)))
      .map((existing) => existing._id);
    if (idsToDelete.length > 0) {
      const delRes = await TicketCategory.deleteMany({
        _id: { $in: idsToDelete },
        eventId: event._id,
        registeredCount: 0,
      });
      if (delRes.deletedCount !== idsToDelete.length) {
        return res.status(409).json({
          message: "One or more removed ticket categories just received a registration. Refresh and try again.",
        });
      }
    }

    // Update existing or insert newly added categories in order
    for (let idx = 0; idx < ticketCategories.length; idx += 1) {
      const item = ticketCategories[idx];
      if (item.id && keptIds.has(item.id)) {
        await TicketCategory.updateOne(
          { _id: item.id, eventId: event._id },
          {
            $set: {
              name: item.name,
              description: item.description,
              quantity: item.quantity,
              order: idx,
            },
          }
        );
      } else {
        await TicketCategory.create({
          eventId: event._id,
          name: item.name,
          description: item.description,
          quantity: item.quantity,
          registeredCount: 0,
          order: idx,
        });
      }
    }

    event.maxCapacity = maxCapacity;
    event.registrationStartDate = registrationStartDate;
    event.registrationEndDate = registrationEndDate;
    await event.save();

    const serialized = await serializeEventWithCategories(event);
    return res.status(200).json({
      message: "Ticket categories & capacity settings saved.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not save ticket categories & capacity settings." });
  }
}

async function syncEventTicketsController(req, res) {
  try {
    const { event: syncedEvent } = await syncEventSeatsWithRegistrations(req.event._id);
    const serialized = await serializeEventWithCategories(syncedEvent || req.event);
    return res.status(200).json({
      message: "Left seat counts synchronized with confirmed registrations.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not synchronize event seat counts." });
  }
}

module.exports = { syncEventTicketsController, updateEventTicketsController };
