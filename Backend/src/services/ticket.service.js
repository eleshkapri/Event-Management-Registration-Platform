const Event = require("../models/event.model");
const TicketCategory = require("../models/ticketCategory.model");

function parseWindowDate(raw) {
  if (!raw || !String(raw).trim()) return null;
  const parsed = new Date(String(raw).trim());
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Computes event-wide and per-category seat availability plus registration window status.
 */
function evaluateRegistrationAvailability(eventDoc, categories = [], now = new Date()) {
  const maxCapacity = Math.max(0, Number(eventDoc?.maxCapacity) || 0);
  const totalClaimed = categories.reduce((sum, c) => sum + (Number(c.registeredCount) || 0), 0);
  const remainingEventSeats = Math.max(0, maxCapacity - totalClaimed);

  const startDate = parseWindowDate(eventDoc?.registrationStartDate);
  const endDate = parseWindowDate(eventDoc?.registrationEndDate);
  const notYetOpen = Boolean(startDate && now < startDate);
  const windowExpired = Boolean(endDate && now > endDate);
  const statusNotPublished = eventDoc?.status !== "published";

  const enrichedCategories = categories.map((tier) => {
    const claimed = Number(tier.registeredCount) || 0;
    const quantity = Number(tier.quantity) || 0;
    const tierRemaining = Math.max(0, quantity - claimed);
    const effectiveRemaining = Math.min(remainingEventSeats, tierRemaining);

    return {
      id: String(tier._id || tier.id),
      name: tier.name,
      description: tier.description || "",
      quantity,
      registeredCount: claimed,
      remaining: effectiveRemaining,
      isSoldOut: effectiveRemaining <= 0,
    };
  });

  const anyTierOpen = enrichedCategories.some((c) => !c.isSoldOut);
  const soldOut = remainingEventSeats <= 0 || !anyTierOpen;

  let closedReason = null;
  let closedMessage = "";
  if (statusNotPublished) {
    if (eventDoc?.status === "cancelled") {
      closedReason = "cancelled";
      closedMessage = "This event has been cancelled by the organizer.";
    } else if (eventDoc?.status === "closed") {
      closedReason = "closed";
      closedMessage = "Registrations for this event are closed.";
    } else {
      closedReason = "unpublished";
      closedMessage = "This event is not currently accepting registrations.";
    }
  } else if (notYetOpen) {
    closedReason = "before_start";
    closedMessage = "Registrations have not opened yet.";
  } else if (windowExpired) {
    closedReason = "ended";
    closedMessage = "The registration window has ended.";
  } else if (soldOut) {
    closedReason = "sold_out";
    closedMessage = "All seats for this event have been claimed.";
  }

  return {
    maxCapacity,
    totalClaimed,
    remainingSeats: remainingEventSeats,
    notYetOpen,
    windowExpired,
    soldOut,
    isRegistrationOpen: closedReason === null,
    closedReason,
    closedMessage,
    categories: enrichedCategories,
  };
}

/**
 * Two-phase atomic seat reservation: claims an event-wide seat slot first,
 * then claims a tier slot, rolling back cleanly if the tier sold out first.
 */
async function reserveTicketSeatAtomically({ event, ticketCategoryId, now = new Date() }) {
  const categories = await TicketCategory.find({ eventId: event._id }).sort({ order: 1 }).lean();
  const availability = evaluateRegistrationAvailability(event, categories, now);

  if (!availability.isRegistrationOpen) {
    return {
      ok: false,
      status: 400,
      code: availability.closedReason?.toUpperCase() || "REGISTRATION_CLOSED",
      message: availability.closedMessage,
    };
  }

  const targetTier = availability.categories.find((c) => c.id === String(ticketCategoryId));
  if (!targetTier) {
    return {
      ok: false,
      status: 404,
      code: "CATEGORY_NOT_FOUND",
      message: "Selected ticket category does not belong to this event.",
    };
  }

  if (targetTier.isSoldOut) {
    return {
      ok: false,
      status: 409,
      code: "CATEGORY_SOLD_OUT",
      message: `"${targetTier.name}" has no remaining seats.`,
    };
  }

  const lockedEvent = await Event.findOneAndUpdate(
    {
      _id: event._id,
      status: "published",
      $expr: { $lt: ["$claimedCount", "$maxCapacity"] },
    },
    { $inc: { claimedCount: 1 } },
    { returnDocument: "after" }
  );

  if (!lockedEvent) {
    return {
      ok: false,
      status: 409,
      code: "EVENT_CAPACITY_FULL",
      message: "Maximum event registration capacity has been reached.",
    };
  }

  const lockedTier = await TicketCategory.findOneAndUpdate(
    {
      _id: ticketCategoryId,
      eventId: event._id,
      $expr: { $lt: ["$registeredCount", "$quantity"] },
    },
    { $inc: { registeredCount: 1 } },
    { returnDocument: "after" }
  );

  if (!lockedTier) {
    await Event.updateOne({ _id: event._id }, { $inc: { claimedCount: -1 } });
    return {
      ok: false,
      status: 409,
      code: "CATEGORY_SOLD_OUT",
      message: `"${targetTier.name}" just sold out. Please pick another ticket category.`,
    };
  }

  return { ok: true, event: lockedEvent, tier: lockedTier };
}

async function releaseTicketSeatAtomically({ eventId, ticketCategoryId }) {
  await Promise.all([
    Event.updateOne({ _id: eventId, claimedCount: { $gt: 0 } }, { $inc: { claimedCount: -1 } }),
    TicketCategory.updateOne(
      { _id: ticketCategoryId, eventId, registeredCount: { $gt: 0 } },
      { $inc: { registeredCount: -1 } }
    ),
  ]);
}

module.exports = {
  parseWindowDate,
  evaluateRegistrationAvailability,
  reserveTicketSeatAtomically,
  releaseTicketSeatAtomically,
};
