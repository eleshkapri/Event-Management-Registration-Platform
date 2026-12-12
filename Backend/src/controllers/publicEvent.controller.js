const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Event = require("../models/event.model");
const Organization = require("../models/organization.model");
const TicketCategory = require("../models/ticketCategory.model");
const TokenBlacklist = require("../models/tokenBlacklist.model");
const { extractToken } = require("../middlewares/auth.middleware");
const { evaluateRegistrationAvailability } = require("../services/ticket.service");
const { getJwtSecret, hashTokenDigest } = require("../utils/security");

async function resolveOptionalOrgId(req) {
  const token = extractToken(req);
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    if (!decoded?.id || !mongoose.isValidObjectId(decoded.id)) {
      return null;
    }
    const tokenDigest = hashTokenDigest(token);
    const blacklisted = await TokenBlacklist.exists({
      token: { $in: [tokenDigest, token] },
    });
    if (blacklisted) return null;

    const viewerOrg = await Organization.findById(decoded.id).select("isActive role").lean();
    if (!viewerOrg || viewerOrg.isActive === false || viewerOrg.role === "admin") {
      return null;
    }
    return String(viewerOrg._id);
  } catch {
    // treat invalid or expired cookies as anonymous visitor
  }
  return null;
}

async function listPublicEventsController(req, res) {
  try {
    const rawFilter = String(req.query.filter || "all")
      .toLowerCase()
      .trim();
    const activeFilter = ["live", "upcoming", "past", "all"].includes(rawFilter) ? rawFilter : "all";
    const todayStr = new Date().toISOString().slice(0, 10);

    const candidateEvents = await Event.find({ status: { $in: ["published", "closed"] } })
      .select(
        "slug name description category date startTime endTime mode venue bannerUrl logoUrl status registrationStartDate registrationEndDate maxCapacity organizerDetails organizationId landingPageConfig.heroHeadline createdAt"
      )
      .populate("organizationId", "name logoUrl isActive")
      .sort({ date: 1, createdAt: -1 })
      .lean();

    const activePublicEvents = candidateEvents.filter(
      (ev) => !ev.organizationId || ev.organizationId.isActive !== false
    );

    const eventIds = activePublicEvents.map((ev) => ev._id);
    const categories = eventIds.length
      ? await TicketCategory.find({ eventId: { $in: eventIds } })
          .select("eventId name description quantity registeredCount order")
          .sort({ order: 1 })
          .lean()
      : [];

    const categoriesByEvent = new Map();
    for (const cat of categories) {
      const key = String(cat.eventId);
      if (!categoriesByEvent.has(key)) categoriesByEvent.set(key, []);
      categoriesByEvent.get(key).push(cat);
    }

    const enriched = activePublicEvents.map((ev) => {
      const tiers = categoriesByEvent.get(String(ev._id)) || [];
      const availability = evaluateRegistrationAvailability(ev, tiers);
      const isDatePast = Boolean(ev.date && ev.date < todayStr);
      const isPast = ev.status === "closed" || isDatePast || availability.windowExpired;
      const isLive =
        ev.status === "published" &&
        !isDatePast &&
        !availability.notYetOpen &&
        !availability.windowExpired;
      const isUpcoming = ev.status === "published" && !isDatePast && availability.notYetOpen;

      return {
        id: String(ev._id),
        slug: ev.slug,
        name: ev.name,
        headline: ev.landingPageConfig?.heroHeadline || ev.name,
        description: ev.description,
        category: ev.category,
        date: ev.date,
        startTime: ev.startTime,
        endTime: ev.endTime,
        mode: ev.mode,
        venue: ev.venue,
        bannerUrl: ev.bannerUrl,
        logoUrl: ev.logoUrl,
        status: ev.status,
        registrationStartDate: ev.registrationStartDate || "",
        registrationEndDate: ev.registrationEndDate || "",
        maxCapacity: availability.maxCapacity,
        claimedSeats: availability.totalClaimed,
        remainingSeats: availability.remainingSeats,
        isRegistrationOpen: availability.isRegistrationOpen,
        closedReason: availability.closedReason,
        closedMessage: availability.closedMessage,
        isLive,
        isUpcoming,
        isPast,
        ticketTierCount: availability.categories.length,
        organization: {
          name: ev.organizationId?.name || ev.organizerDetails || "Event Organizer",
          logoUrl: ev.organizationId?.logoUrl || "",
        },
      };
    });

    const counts = {
      live: enriched.filter((e) => e.isLive).length,
      upcoming: enriched.filter((e) => e.isUpcoming).length,
      past: enriched.filter((e) => e.isPast).length,
      all: enriched.length,
    };

    let filtered = enriched;
    if (activeFilter === "live") {
      filtered = enriched.filter((e) => e.isLive);
    } else if (activeFilter === "upcoming") {
      filtered = enriched.filter((e) => e.isUpcoming);
    } else if (activeFilter === "past") {
      filtered = enriched
        .filter((e) => e.isPast)
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    }

    return res.status(200).json({
      filter: activeFilter,
      counts,
      events: filtered,
    });
  } catch {
    return res.status(500).json({ message: "Could not load public events directory." });
  }
}

async function getPublicEventBySlugController(req, res) {
  try {
    const rawSlug = String(req.params.slug || "")
      .toLowerCase()
      .trim()
      .slice(0, 120);

    if (!rawSlug) {
      return res.status(404).json({
        code: "EVENT_NOT_FOUND",
        message: "This event could not be found.",
      });
    }

    const event = await Event.findOne({ slug: rawSlug })
      .populate("organizationId", "name logoUrl isActive")
      .lean();

    if (!event) {
      return res.status(404).json({
        code: "EVENT_NOT_FOUND",
        message: "This event link does not exist or has been removed.",
      });
    }

    if (event.organizationId && event.organizationId.isActive === false) {
      return res.status(404).json({
        code: "EVENT_UNAVAILABLE",
        message: "This event is currently unavailable.",
      });
    }

    if (event.status === "takedown") {
      return res.status(404).json({
        code: "EVENT_UNAVAILABLE",
        message: "This event is no longer available.",
      });
    }

    const viewerOrgId = await resolveOptionalOrgId(req);
    const ownerOrgId = String(event.organizationId?._id || event.organizationId || "");
    const isOwnerViewer = Boolean(viewerOrgId && ownerOrgId && viewerOrgId === ownerOrgId);

    if (event.status === "draft" && !isOwnerViewer) {
      return res.status(404).json({
        code: "EVENT_NOT_PUBLISHED",
        message: "This event page is not published yet.",
      });
    }

    const categories = await TicketCategory.find({ eventId: event._id })
      .select("name description quantity registeredCount order")
      .sort({ order: 1 })
      .lean();

    const availability = evaluateRegistrationAvailability(event, categories);

    return res.status(200).json({
      event: {
        id: String(event._id),
        slug: event.slug,
        name: event.name,
        description: event.description,
        category: event.category,
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime,
        mode: event.mode,
        venue: event.venue,
        meetingLink: event.status === "published" ? event.meetingLink : "",
        organizerDetails: event.organizerDetails,
        contactEmail: event.contactEmail,
        contactPhone: event.contactPhone,
        bannerUrl: event.bannerUrl,
        logoUrl: event.logoUrl,
        galleryImages: Array.isArray(event.galleryImages) ? event.galleryImages : [],
        promoVideoUrl: event.promoVideoUrl,
        status: event.status,
        isOwner: isOwnerViewer,
        isOwnerDraftPreview: event.status === "draft" && isOwnerViewer,
        registrationStartDate: event.registrationStartDate,
        registrationEndDate: event.registrationEndDate,
        maxCapacity: availability.maxCapacity,
        claimedSeats: availability.totalClaimed,
        remainingSeats: availability.remainingSeats,
        isRegistrationOpen: availability.isRegistrationOpen,
        closedReason: availability.closedReason,
        closedMessage: availability.closedMessage,
        landingPageConfig: event.landingPageConfig || {},
        formFields: Array.isArray(event.formFields) ? event.formFields : [],
        ticketCategories: availability.categories,
        organization: {
          name: event.organizationId?.name || event.organizerDetails || "Event Organizer",
          logoUrl: event.organizationId?.logoUrl || "",
        },
      },
    });
  } catch {
    return res.status(500).json({ message: "Could not load public event details." });
  }
}

module.exports = { getPublicEventBySlugController, listPublicEventsController };
