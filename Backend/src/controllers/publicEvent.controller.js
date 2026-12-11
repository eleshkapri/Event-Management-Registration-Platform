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

module.exports = { getPublicEventBySlugController };
