const Event = require("../models/event.model");
const Registration = require("../models/registration.model");
const TicketCategory = require("../models/ticketCategory.model");
const { deleteUploadedFile } = require("../middlewares/upload.middleware");
const { generateUniqueEventSlug } = require("../services/slug.service");
const { evaluateRegistrationAvailability } = require("../services/ticket.service");
const {
  createEventSchema,
  updateEventSchema,
  updateEventStatusSchema,
} = require("../validators/event.validator");

function buildStarterLandingConfig(data) {
  return {
    templateId: "editorial-warm",
    themeColorId: "coral",
    fontId: "jakarta",
    heroHeadline: data.name,
    heroSubheadline: data.description,
    highlights: [
      data.mode === "online"
        ? "Live online interactive session"
        : data.venue || "In-person summit venue",
      "100% complimentary event registration",
      "Instant pass ID & downloadable QR ticket",
    ],
    sections: [
      {
        id: "sec_about",
        type: "about",
        title: "About the Event",
        enabled: true,
        data: {
          summary: data.description,
          callouts: ["Curated agenda", "Interactive Q&A session"],
        },
      },
      {
        id: "sec_venue",
        type: "venue",
        title: "Venue Details",
        enabled: true,
        data: {
          venueName: data.mode === "online" ? "Online Event" : data.venue || "Venue TBA",
          address:
            data.mode === "online"
              ? data.meetingLink || "Access link shared after registration"
              : data.venue || "Address TBA",
          instructions: "Keep your confirmation registration ID ready for check-in.",
        },
      },
      {
        id: "sec_contact",
        type: "contact",
        title: "Contact Information",
        enabled: true,
        data: {
          organizer: data.organizerDetails || "Event Organizer",
          email: data.contactEmail || "",
          phone: data.contactPhone || "",
          hours: "Mon–Fri, 10:00 AM – 6:00 PM",
        },
      },
    ],
  };
}

const DEFAULT_FORM_FIELDS = [
  { id: "fld_def_name", label: "Full Name", type: "short_text", required: true, placeholder: "Your full name", options: [] },
  { id: "fld_def_email", label: "Email Address", type: "email", required: true, placeholder: "you@domain.com", options: [] },
  { id: "fld_def_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98765 43210", options: [] },
];

async function serializeEventWithCategories(eventDoc, prefetchedCategories = null) {
  const categories =
    prefetchedCategories !== null
      ? prefetchedCategories
      : await TicketCategory.find({ eventId: eventDoc._id })
          .select("name description quantity registeredCount order")
          .sort({ order: 1 })
          .lean();

  const availability = evaluateRegistrationAvailability(eventDoc, categories);
  const raw = eventDoc.toJSON ? eventDoc.toJSON() : { ...eventDoc, id: String(eventDoc._id) };
  delete raw._id;
  delete raw.__v;

  return {
    ...raw,
    claimedSeats: availability.totalClaimed,
    remainingSeats: availability.remainingSeats,
    isRegistrationOpen: availability.isRegistrationOpen,
    closedReason: availability.closedReason,
    ticketCategories: availability.categories,
  };
}

async function listOrgEventsController(req, res) {
  try {
    const events = await Event.find({ organizationId: req.organization._id })
      .sort({ date: 1, createdAt: -1 })
      .lean();
    const eventIds = events.map((ev) => ev._id);
    const categories = eventIds.length
      ? await TicketCategory.find({ eventId: { $in: eventIds } })
          .select("eventId name description quantity registeredCount order")
          .sort({ order: 1 })
          .lean()
      : [];

    const byEvent = new Map();
    for (const cat of categories) {
      const k = String(cat.eventId);
      if (!byEvent.has(k)) byEvent.set(k, []);
      byEvent.get(k).push(cat);
    }

    const serialized = await Promise.all(
      events.map((ev) => serializeEventWithCategories(ev, byEvent.get(String(ev._id)) || []))
    );
    return res.status(200).json({ events: serialized });
  } catch {
    return res.status(500).json({ message: "Could not load organization events." });
  }
}

async function createEventController(req, res) {
  try {
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid event submission details.",
      });
    }

    const data = parsed.data;
    const regStart = data.registrationStartDate || new Date().toISOString();
    const regEnd = data.registrationEndDate || `${data.date}T23:59:59Z`;

    let createdEvent = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const slug = await generateUniqueEventSlug(data.name);
      try {
        createdEvent = await Event.create({
          organizationId: req.organization._id,
          slug,
          name: data.name,
          description: data.description,
          category: data.category,
          date: data.date,
          startTime: data.startTime,
          endTime: data.endTime,
          mode: data.mode,
          venue: data.mode === "online" ? "" : data.venue || "",
          meetingLink: data.mode === "offline" ? "" : data.meetingLink || "",
          organizerDetails: data.organizerDetails || req.organization.name,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone || "",
          bannerUrl: data.bannerUrl,
          logoUrl: data.logoUrl,
          galleryImages: data.galleryImages || [],
          promoVideoUrl: data.promoVideoUrl || "",
          status: "draft",
          registrationStartDate: regStart,
          registrationEndDate: regEnd,
          maxCapacity: data.maxCapacity,
          landingPageConfig: buildStarterLandingConfig({
            ...data,
            organizerDetails: data.organizerDetails || req.organization.name,
          }),
          formFields: DEFAULT_FORM_FIELDS,
        });
        break;
      } catch (createErr) {
        if (createErr?.code === 11000 && createErr?.keyPattern?.slug && attempt < 2) {
          continue;
        }
        throw createErr;
      }
    }

    try {
      const starterTiers = data.ticketCategories?.length
        ? data.ticketCategories
        : [
            {
              name: "General Admission",
              description: "Standard complimentary event pass.",
              quantity: data.maxCapacity,
            },
          ];

      await TicketCategory.insertMany(
        starterTiers.map((tier, idx) => ({
          eventId: createdEvent._id,
          name: tier.name,
          description: tier.description || "",
          quantity: tier.quantity,
          registeredCount: 0,
          order: idx,
        }))
      );
    } catch (tierErr) {
      await Event.deleteOne({ _id: createdEvent._id });
      throw tierErr;
    }

    const serialized = await serializeEventWithCategories(createdEvent);
    return res.status(201).json({
      message: "Event created cleanly as a draft.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not create event. Please retry." });
  }
}

async function getEventByIdController(req, res) {
  try {
    const serialized = await serializeEventWithCategories(req.event);
    return res.status(200).json({ event: serialized });
  } catch {
    return res.status(500).json({ message: "Could not load event workspace." });
  }
}

async function updateEventController(req, res) {
  try {
    const parsed = updateEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid event update values.",
      });
    }

    const patch = parsed.data;
    const event = req.event;
    const nextMode = patch.mode ?? event.mode;
    const nextVenue = patch.venue !== undefined ? patch.venue : event.venue;
    const nextLink = patch.meetingLink !== undefined ? patch.meetingLink : event.meetingLink;

    if (nextMode !== "online" && !String(nextVenue || "").trim()) {
      return res.status(400).json({
        message: "Venue address is required for in-person and hybrid events.",
      });
    }
    if (nextMode !== "offline" && !String(nextLink || "").trim()) {
      return res.status(400).json({
        message: "Meeting link is required for online and hybrid events.",
      });
    }

    const staleFiles = [];
    if (patch.bannerUrl && patch.bannerUrl !== event.bannerUrl && event.bannerUrl?.startsWith("/uploads/")) {
      staleFiles.push(event.bannerUrl);
    }
    if (patch.logoUrl !== undefined && patch.logoUrl !== event.logoUrl && event.logoUrl?.startsWith("/uploads/")) {
      staleFiles.push(event.logoUrl);
    }
    if (patch.galleryImages) {
      const nextSet = new Set(patch.galleryImages);
      for (const oldImg of event.galleryImages || []) {
        if (oldImg?.startsWith("/uploads/") && !nextSet.has(oldImg)) {
          staleFiles.push(oldImg);
        }
      }
    }

    const editableKeys = [
      "name",
      "description",
      "category",
      "date",
      "startTime",
      "endTime",
      "mode",
      "venue",
      "meetingLink",
      "organizerDetails",
      "contactEmail",
      "contactPhone",
      "bannerUrl",
      "logoUrl",
      "galleryImages",
      "promoVideoUrl",
    ];

    for (const key of editableKeys) {
      if (patch[key] !== undefined) {
        event[key] = patch[key];
      }
    }
    if (nextMode === "offline") event.meetingLink = "";
    if (nextMode === "online") event.venue = "";

    await event.save();
    await Promise.all(staleFiles.map((fileUrl) => deleteUploadedFile(fileUrl, req.organization._id)));

    const serialized = await serializeEventWithCategories(event);
    return res.status(200).json({
      message: "Event details saved.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not save event updates." });
  }
}

async function updateEventStatusController(req, res) {
  try {
    const parsed = updateEventStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid event lifecycle status.",
      });
    }

    const event = req.event;
    if (event.status === "takedown") {
      return res.status(403).json({
        message: "This event was taken down by platform administration and cannot change status.",
      });
    }

    const nextStatus = parsed.data.status;
    if (nextStatus === "published") {
      const tierCount = await TicketCategory.countDocuments({ eventId: event._id });
      const missing = [];
      if (!event.name || !event.date || !event.contactEmail) missing.push("basic details");
      if (event.mode !== "online" && !event.venue) missing.push("venue address");
      if (event.mode !== "offline" && !event.meetingLink) missing.push("meeting link");
      if (tierCount < 1 || Number(event.maxCapacity) < 1) missing.push("at least 1 ticket tier");
      if (!event.landingPageConfig || !event.landingPageConfig.heroHeadline) {
        missing.push("landing page hero heading");
      }

      if (missing.length > 0) {
        return res.status(400).json({
          message: `Complete before publishing: ${missing.join(", ")}.`,
        });
      }
    }

    event.status = nextStatus;
    await event.save();

    const serialized = await serializeEventWithCategories(event);
    const messages = {
      published: "Event published and live on its public URL.",
      draft: "Event unpublished and moved back to draft.",
      closed: "Event registrations closed.",
      cancelled: "Event marked as cancelled.",
    };

    return res.status(200).json({
      message: messages[nextStatus] || "Event status updated.",
      event: serialized,
    });
  } catch {
    return res.status(500).json({ message: "Could not update event status." });
  }
}

async function deleteEventController(req, res) {
  try {
    const event = req.event;
    const filesToCleanup = [
      event.bannerUrl,
      event.logoUrl,
      ...(Array.isArray(event.galleryImages) ? event.galleryImages : []),
    ];

    await Promise.all([
      TicketCategory.deleteMany({ eventId: event._id }),
      Registration.deleteMany({ eventId: event._id }),
      Event.deleteOne({ _id: event._id }),
    ]);

    await Promise.all(filesToCleanup.map((url) => deleteUploadedFile(url, req.organization._id)));

    return res.status(200).json({ message: "Event and its records were deleted." });
  } catch {
    return res.status(500).json({ message: "Could not delete event." });
  }
}

module.exports = {
  serializeEventWithCategories,
  listOrgEventsController,
  createEventController,
  getEventByIdController,
  updateEventController,
  updateEventStatusController,
  deleteEventController,
};
