const Event = require("../models/event.model");
const Registration = require("../models/registration.model");
const TicketCategory = require("../models/ticketCategory.model");
const { evaluateRegistrationAvailability } = require("../services/ticket.service");

async function getDashboardSummaryController(req, res) {
  try {
    const orgId = req.organization._id;
    const todayStr = new Date().toISOString().slice(0, 10);

    const [events, recentDocs] = await Promise.all([
      Event.find({ organizationId: orgId })
        .select(
          "slug name category date startTime endTime mode venue bannerUrl status maxCapacity registrationStartDate registrationEndDate createdAt"
        )
        .sort({ date: 1, createdAt: -1 })
        .lean(),
      Registration.find({ organizationId: orgId })
        .select(
          "registrationId eventId ticketCategoryId ticketCategoryName participantName participantEmail status createdAt"
        )
        .sort({ createdAt: -1 })
        .limit(8)
        .populate("eventId", "name slug")
        .lean(),
    ]);

    const eventIds = events.map((ev) => ev._id);
    const categories = eventIds.length
      ? await TicketCategory.find({ eventId: { $in: eventIds } })
          .select("eventId name description quantity registeredCount order")
          .sort({ order: 1 })
          .lean()
      : [];

    const categoriesByEvent = new Map();
    let totalRegistrations = 0;

    for (const cat of categories) {
      const key = String(cat.eventId);
      if (!categoriesByEvent.has(key)) categoriesByEvent.set(key, []);
      categoriesByEvent.get(key).push({
        id: String(cat._id),
        name: cat.name,
        description: cat.description,
        quantity: cat.quantity,
        registeredCount: cat.registeredCount,
      });
      totalRegistrations += Number(cat.registeredCount) || 0;
    }

    const serializedEvents = events.map((ev) => {
      const tiers = categoriesByEvent.get(String(ev._id)) || [];
      const availability = evaluateRegistrationAvailability(ev, tiers);
      const claimedSeats = tiers.reduce((sum, t) => sum + (Number(t.registeredCount) || 0), 0);
      const isDatePast = Boolean(ev.date && ev.date < todayStr);
      const isPast =
        isDatePast ||
        ev.status === "closed" ||
        ev.status === "cancelled" ||
        ev.status === "takedown" ||
        availability.windowExpired;
      const isLive = ev.status === "published" && !isPast && !availability.notYetOpen;
      const isUpcoming = !isPast && (ev.status === "draft" || availability.notYetOpen);
      return {
        id: String(ev._id),
        slug: ev.slug,
        name: ev.name,
        category: ev.category,
        date: ev.date,
        startTime: ev.startTime,
        endTime: ev.endTime,
        mode: ev.mode,
        venue: ev.venue,
        bannerUrl: ev.bannerUrl,
        status: ev.status,
        registrationStartDate: ev.registrationStartDate || "",
        registrationEndDate: ev.registrationEndDate || "",
        maxCapacity: ev.maxCapacity,
        claimedSeats,
        isLive,
        isUpcoming,
        isPast,
        ticketCategories: tiers,
      };
    });

    const activeEvents = serializedEvents.filter((ev) => ev.isLive).length;

    const recentRegistrations = recentDocs.map((reg) => ({
      id: String(reg._id),
      registrationId: reg.registrationId,
      eventId: reg.eventId?._id ? String(reg.eventId._id) : String(reg.eventId || ""),
      eventName: reg.eventId?.name || "Event",
      ticketCategoryId: String(reg.ticketCategoryId),
      ticketCategoryName: reg.ticketCategoryName,
      participantName: reg.participantName,
      participantEmail: reg.participantEmail,
      status: reg.status,
      createdAt: reg.createdAt,
    }));

    return res.status(200).json({
      stats: {
        totalEvents: serializedEvents.length,
        activeEvents,
        totalRegistrations,
      },
      events: serializedEvents,
      recentRegistrations,
    });
  } catch {
    return res.status(500).json({ message: "Could not load organization dashboard summary." });
  }
}

module.exports = { getDashboardSummaryController };
