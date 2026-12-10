const crypto = require("crypto");
const mongoose = require("mongoose");
const Event = require("../models/event.model");
const Registration = require("../models/registration.model");
const { sendRegistrationConfirmationEmail } = require("../services/email.service");
const { generateTicketQrAssets, resolveClientOrigin } = require("../services/qr.service");
const {
  releaseTicketSeatAtomically,
  reserveTicketSeatAtomically,
} = require("../services/ticket.service");
const { sanitizeText } = require("../utils/security");
const { validateDynamicSubmission } = require("../validators/form.validator");

const REG_ID_RE = /^EVT-\d{4}-[A-F0-9]{4,10}$/i;

function generateRegistrationCode() {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `EVT-${year}-${hex}`;
}

function maskEmailAddress(email) {
  const clean = String(email || "").trim().toLowerCase();
  const atIdx = clean.indexOf("@");
  if (atIdx <= 1) return clean ? `***${clean.slice(Math.max(0, atIdx))}` : "";
  return `${clean[0]}${"*".repeat(Math.min(4, atIdx - 1))}${clean.slice(atIdx)}`;
}

async function createRegistrationDocumentWithRetry(docPayload) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const registrationId = generateRegistrationCode();
    try {
      const created = await Registration.create({
        ...docPayload,
        registrationId,
      });
      return created;
    } catch (err) {
      if (err?.code === 11000 && err?.keyPattern?.registrationId) {
        continue;
      }
      throw err;
    }
  }
  throw new Error("Could not generate unique registration identifier.");
}

async function registerParticipantController(req, res) {
  let reservedSeat = null;

  try {
    const rawSlug = String(req.params.slug || "")
      .toLowerCase()
      .trim()
      .slice(0, 120);

    if (!rawSlug) {
      return res.status(404).json({ message: "Event not found." });
    }

    const event = await Event.findOne({ slug: rawSlug }).populate("organizationId", "name isActive");
    if (!event) {
      return res.status(404).json({ message: "This event does not exist." });
    }

    if (event.organizationId && event.organizationId.isActive === false) {
      return res.status(403).json({ message: "This event is currently unavailable." });
    }

    if (event.status !== "published") {
      return res.status(400).json({
        message:
          event.status === "cancelled"
            ? "This event has been cancelled by the organizer."
            : "Registrations are not open for this event.",
      });
    }

    const { ticketCategoryId, submittedData } = req.body || {};
    if (!ticketCategoryId || !mongoose.isValidObjectId(String(ticketCategoryId))) {
      return res.status(400).json({ message: "Please select a valid ticket category." });
    }

    const validation = validateDynamicSubmission(event.formFields || [], submittedData || {});
    if (!validation.valid) {
      const firstErr = Object.values(validation.fieldErrors)[0] || "Please check all required fields.";
      return res.status(400).json({
        message: firstErr,
        fieldErrors: validation.fieldErrors,
      });
    }

    let fallbackName = validation.participantName;
    let fallbackEmail = validation.participantEmail;
    let fallbackPhone = validation.participantPhone;

    if (!fallbackName || !fallbackEmail) {
      for (const [key, val] of Object.entries(validation.submittedData)) {
        const str = sanitizeText(Array.isArray(val) ? val.join(", ") : val, 120);
        if (!fallbackEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
          fallbackEmail = str.toLowerCase();
        } else if (!fallbackName && str && !/phone|mobile|email/i.test(key)) {
          fallbackName = str;
        }
      }
    }

    if (!fallbackName) fallbackName = "Event Attendee";
    if (!fallbackEmail) {
      return res.status(400).json({
        message: "A valid email address is required to deliver your entry pass.",
      });
    }
    if (!fallbackPhone) fallbackPhone = "—";

    const reservation = await reserveTicketSeatAtomically({
      event,
      ticketCategoryId: String(ticketCategoryId),
    });

    if (!reservation.ok) {
      return res.status(reservation.status).json({
        code: reservation.code,
        message: reservation.message,
      });
    }
    reservedSeat = { eventId: event._id, ticketCategoryId: reservation.tier._id };

    const registrationDoc = await createRegistrationDocumentWithRetry({
      eventId: event._id,
      organizationId: event.organizationId?._id || event.organizationId,
      ticketCategoryId: reservation.tier._id,
      ticketCategoryName: reservation.tier.name,
      participantName: fallbackName,
      participantEmail: fallbackEmail,
      participantPhone: fallbackPhone,
      submittedData: validation.submittedData,
      status: "confirmed",
    });
    reservedSeat = null;

    const qrAssets = await generateTicketQrAssets({
      registrationId: registrationDoc.registrationId,
      event,
      participantName: registrationDoc.participantName,
      ticketCategoryName: registrationDoc.ticketCategoryName,
      clientUrl: resolveClientOrigin(req.headers.origin),
    });

    const emailResult = await Promise.race([
      sendRegistrationConfirmationEmail({
        to: fallbackEmail,
        participantName: fallbackName,
        event,
        registrationId: registrationDoc.registrationId,
        ticketCategoryName: reservation.tier.name,
        ticketUrl: qrAssets.ticketUrl,
        eventUrl: qrAssets.eventUrl,
        qrPngBuffer: qrAssets.qrPngBuffer,
      }),
      new Promise((resolve) =>
        setTimeout(() => resolve({ sent: false, messageId: "", previewUrl: "" }), 9500)
      ),
    ]);

    return res.status(201).json({
      message: emailResult.sent
        ? "Registration confirmed! Confirmation email sent with your QR pass."
        : "Registration confirmed! Download your QR ticket pass below.",
      confirmation: {
        id: String(registrationDoc._id),
        registrationId: registrationDoc.registrationId,
        participantName: registrationDoc.participantName,
        participantEmail: registrationDoc.participantEmail,
        participantPhone: registrationDoc.participantPhone,
        ticketCategoryId: String(registrationDoc.ticketCategoryId),
        ticketCategoryName: registrationDoc.ticketCategoryName,
        submittedData: registrationDoc.submittedData,
        status: registrationDoc.status,
        createdAt: registrationDoc.createdAt,
        ticketUrl: qrAssets.ticketUrl,
        eventUrl: qrAssets.eventUrl,
        notepadSummary: qrAssets.notepadSummary,
        qrDataUrl: qrAssets.qrDataUrl,
        eventQrDataUrl: qrAssets.eventQrDataUrl,
        notepadQrDataUrl: qrAssets.notepadQrDataUrl,
        emailSent: Boolean(emailResult.sent),
        emailPreviewUrl: emailResult.previewUrl || "",
        event: {
          id: String(event._id),
          slug: event.slug,
          name: event.name,
          date: event.date,
          startTime: event.startTime,
          endTime: event.endTime,
          mode: event.mode,
          venue: event.venue,
          meetingLink: event.meetingLink,
        },
      },
    });
  } catch (err) {
    if (reservedSeat) {
      await releaseTicketSeatAtomically(reservedSeat).catch(() => {});
    }
    return res.status(500).json({
      message: err?.message || "Could not complete registration. Please try again.",
    });
  }
}

async function getPublicTicketPassController(req, res) {
  try {
    const cleanId = String(req.params.registrationId || "").trim().toUpperCase();
    if (!REG_ID_RE.test(cleanId)) {
      return res.status(400).json({ message: "Invalid ticket Registration ID format." });
    }

    const reg = await Registration.findOne({ registrationId: cleanId })
      .populate("eventId", "slug name date startTime endTime mode venue meetingLink bannerUrl category organizerDetails status")
      .lean();

    if (!reg || !reg.eventId || reg.eventId.status === "takedown") {
      return res.status(404).json({ message: "Ticket pass could not be found." });
    }

    const ev = reg.eventId;
    const qrAssets = await generateTicketQrAssets({
      registrationId: reg.registrationId,
      event: ev,
      participantName: reg.participantName,
      ticketCategoryName: reg.ticketCategoryName,
      clientUrl: resolveClientOrigin(req.headers.origin),
    });

    return res.status(200).json({
      ticket: {
        registrationId: reg.registrationId,
        participantName: reg.participantName,
        participantEmailHint: maskEmailAddress(reg.participantEmail),
        ticketCategoryName: reg.ticketCategoryName,
        status: reg.status,
        createdAt: reg.createdAt,
        ticketUrl: qrAssets.ticketUrl,
        eventUrl: qrAssets.eventUrl,
        notepadSummary: qrAssets.notepadSummary,
        qrDataUrl: qrAssets.qrDataUrl,
        eventQrDataUrl: qrAssets.eventQrDataUrl,
        notepadQrDataUrl: qrAssets.notepadQrDataUrl,
        event: {
          id: String(ev._id),
          slug: ev.slug,
          name: ev.name,
          category: ev.category,
          date: ev.date,
          startTime: ev.startTime,
          endTime: ev.endTime,
          mode: ev.mode,
          venue: ev.venue,
          meetingLink: ev.status === "published" ? ev.meetingLink : "",
          bannerUrl: ev.bannerUrl,
          organizerDetails: ev.organizerDetails,
          status: ev.status,
        },
      },
    });
  } catch {
    return res.status(500).json({ message: "Could not load ticket verification pass." });
  }
}

module.exports = { registerParticipantController, getPublicTicketPassController };
