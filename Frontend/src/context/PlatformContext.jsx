import { useState } from "react";
import { INITIAL_EVENTS, INITIAL_REGISTRATIONS } from "../services/mockData";
import {
  sanitizeHttpUrl,
  sanitizeRecord,
  sanitizeSlug,
  sanitizeText,
  safeMediaSrc,
} from "../utils/security";
import { PlatformContext } from "./platformContext";

const ALLOWED_STATUSES = new Set(["draft", "published", "closed", "cancelled"]);

function generateSecureCode() {
  const year = new Date().getFullYear();
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    return `EVT-${year}-${hex.slice(0, 6)}`;
  }
  return `EVT-${year}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
}

function sanitizeLandingConfig(patch) {
  if (!patch || typeof patch !== "object") return {};
  const next = {};

  if (typeof patch.templateId === "string") next.templateId = sanitizeText(patch.templateId, 40);
  if (typeof patch.themeColorId === "string") next.themeColorId = sanitizeText(patch.themeColorId, 40);
  if (typeof patch.fontId === "string") next.fontId = sanitizeText(patch.fontId, 40);
  if (typeof patch.heroHeadline === "string") next.heroHeadline = sanitizeText(patch.heroHeadline, 180);
  if (typeof patch.heroSubheadline === "string") next.heroSubheadline = sanitizeText(patch.heroSubheadline, 600);

  if (Array.isArray(patch.highlights)) {
    next.highlights = patch.highlights.slice(0, 8).map((h) => sanitizeText(h, 90)).filter(Boolean);
  }

  if (Array.isArray(patch.sections)) {
    next.sections = patch.sections.slice(0, 16).map((sec) => {
      const cleanData = {};
      const data = sec?.data || {};
      if (typeof data.summary === "string") cleanData.summary = sanitizeText(data.summary, 1200);
      if (typeof data.venueName === "string") cleanData.venueName = sanitizeText(data.venueName, 160);
      if (typeof data.address === "string") cleanData.address = sanitizeText(data.address, 260);
      if (typeof data.instructions === "string") cleanData.instructions = sanitizeText(data.instructions, 400);
      if (typeof data.organizer === "string") cleanData.organizer = sanitizeText(data.organizer, 140);
      if (typeof data.email === "string") cleanData.email = sanitizeText(data.email, 120);
      if (typeof data.phone === "string") cleanData.phone = sanitizeText(data.phone, 40);
      if (typeof data.hours === "string") cleanData.hours = sanitizeText(data.hours, 120);
      if (Array.isArray(data.callouts)) {
        cleanData.callouts = data.callouts.slice(0, 8).map((c) => sanitizeText(c, 160));
      }
      if (Array.isArray(data.items)) {
        cleanData.items = data.items.slice(0, 20).map((item) => {
          const safeItem = {};
          for (const [k, v] of Object.entries(item || {})) {
            if (typeof v === "string") safeItem[sanitizeText(k, 30)] = sanitizeText(v, 500);
          }
          return safeItem;
        });
      }
      return {
        id: sanitizeText(sec?.id, 60),
        type: sanitizeText(sec?.type, 40),
        title: sanitizeText(sec?.title, 120),
        enabled: sec?.enabled !== false,
        data: cleanData,
      };
    });
  }

  return next;
}

export function PlatformProvider({ children }) {
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [registrations, setRegistrations] = useState(INITIAL_REGISTRATIONS);
  const [toast, setToast] = useState(null);

  const showToast = (message, tone = "success") => {
    const id = Date.now();
    setToast({ id, message: sanitizeText(message, 220), tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  };

  const getEventById = (idOrSlug) =>
    events.find((e) => e.id === idOrSlug || e.slug === idOrSlug);

  const createEvent = (payload) => {
    const id = `evt_${Date.now()}`;
    const cleanName = sanitizeText(payload.name, 140) || "Untitled Event";
    const cleanDesc = sanitizeText(payload.description, 2000);
    const baseSlug = sanitizeSlug(cleanName, "untitled-event");
    const slugExists = events.some((e) => e.slug === baseSlug);
    const slug = slugExists ? `${baseSlug}-${Math.floor(100 + Math.random() * 899)}` : baseSlug;
    const clampedCap = Math.max(1, Math.min(50000, Number(payload.maxCapacity) || 150));

    const newEvent = {
      id,
      slug,
      name: cleanName,
      description: cleanDesc,
      category: sanitizeText(payload.category, 60) || "Conference",
      date: sanitizeText(payload.date, 20),
      startTime: sanitizeText(payload.startTime, 20),
      endTime: sanitizeText(payload.endTime, 20),
      mode: ["offline", "online", "hybrid"].includes(payload.mode) ? payload.mode : "offline",
      venue: sanitizeText(payload.venue, 200),
      meetingLink: sanitizeHttpUrl(payload.meetingLink),
      organizerDetails: sanitizeText(payload.organizerDetails, 160),
      contactEmail: sanitizeText(payload.contactEmail, 120),
      contactPhone: sanitizeText(payload.contactPhone, 40),
      bannerUrl: safeMediaSrc(payload.bannerUrl, "/images/hero-auditorium.jpg"),
      logoUrl: payload.logoUrl ? safeMediaSrc(payload.logoUrl, "") : "",
      galleryImages: (payload.galleryImages || []).map((img) => safeMediaSrc(img, "")).filter(Boolean),
      promoVideoUrl: sanitizeHttpUrl(payload.promoVideoUrl),
      status: "draft",
      registrationStartDate: payload.registrationStartDate || new Date().toISOString().slice(0, 16),
      registrationEndDate: payload.registrationEndDate || `${payload.date}T23:59`,
      maxCapacity: clampedCap,
      ticketCategories: payload.ticketCategories?.length
        ? payload.ticketCategories.slice(0, 10).map((t) => ({
            id: sanitizeText(t.id, 60) || `tkt_${Date.now()}`,
            name: sanitizeText(t.name, 80) || "General Admission",
            description: sanitizeText(t.description, 220),
            quantity: Math.max(1, Math.min(50000, Number(t.quantity) || 50)),
            registeredCount: 0,
          }))
        : [
            {
              id: `tkt_${Date.now()}`,
              name: "General Admission",
              description: "Standard complimentary event pass.",
              quantity: clampedCap,
              registeredCount: 0,
            },
          ],
      landingPageConfig: {
        templateId: "editorial-warm",
        themeColorId: "coral",
        fontId: "jakarta",
        heroHeadline: cleanName,
        heroSubheadline: cleanDesc,
        highlights: [
          `${payload.mode === "online" ? "Live online session" : sanitizeText(payload.venue, 120) || "In-person venue"}`,
          "Free instant registration pass",
          "Downloadable QR check-in code",
        ],
        sections: [
          {
            id: `sec_about_${Date.now()}`,
            type: "about",
            title: "About the Event",
            enabled: true,
            data: { summary: cleanDesc, callouts: ["Curated agenda", "Interactive Q&A"] },
          },
          {
            id: `sec_venue_${Date.now()}`,
            type: "venue",
            title: "Venue Details",
            enabled: true,
            data: {
              venueName: payload.mode === "online" ? "Online Event" : sanitizeText(payload.venue, 160) || "TBA",
              address:
                payload.mode === "online"
                  ? sanitizeHttpUrl(payload.meetingLink) || "Link sent after registration"
                  : sanitizeText(payload.venue, 200) || "TBA",
              instructions: "Bring your registration pass for quick check-in.",
            },
          },
          {
            id: `sec_contact_${Date.now()}`,
            type: "contact",
            title: "Contact Information",
            enabled: true,
            data: {
              organizer: sanitizeText(payload.organizerDetails, 140) || "Event Organizer",
              email: sanitizeText(payload.contactEmail, 120) || "support@eventcraft.local",
              phone: sanitizeText(payload.contactPhone, 40) || "",
              hours: "Mon–Fri, 10:00 AM – 6:00 PM",
            },
          },
        ],
      },
      formFields: [
        { id: "fld_def_name", label: "Full Name", type: "short_text", required: true, placeholder: "Your full name", options: [] },
        { id: "fld_def_email", label: "Email Address", type: "email", required: true, placeholder: "you@domain.com", options: [] },
        { id: "fld_def_phone", label: "Phone Number", type: "phone", required: true, placeholder: "+91 98765 43210", options: [] },
      ],
    };

    setEvents((prev) => [newEvent, ...prev]);
    showToast(`Created "${newEvent.name}" draft.`);
    return newEvent;
  };

  const updateEvent = (eventId, patch) => {
    if (!patch || typeof patch !== "object") return;
    const safePatch = {};
    if (typeof patch.name === "string") safePatch.name = sanitizeText(patch.name, 140);
    if (typeof patch.category === "string") safePatch.category = sanitizeText(patch.category, 60);
    if (typeof patch.description === "string") safePatch.description = sanitizeText(patch.description, 2000);
    if (typeof patch.date === "string") safePatch.date = sanitizeText(patch.date, 20);
    if (typeof patch.startTime === "string") safePatch.startTime = sanitizeText(patch.startTime, 20);
    if (typeof patch.endTime === "string") safePatch.endTime = sanitizeText(patch.endTime, 20);
    if (["offline", "online", "hybrid"].includes(patch.mode)) safePatch.mode = patch.mode;
    if (typeof patch.venue === "string") safePatch.venue = sanitizeText(patch.venue, 200);
    if (typeof patch.meetingLink === "string") safePatch.meetingLink = sanitizeHttpUrl(patch.meetingLink);
    if (typeof patch.organizerDetails === "string") safePatch.organizerDetails = sanitizeText(patch.organizerDetails, 160);
    if (typeof patch.contactEmail === "string") safePatch.contactEmail = sanitizeText(patch.contactEmail, 120);
    if (typeof patch.contactPhone === "string") safePatch.contactPhone = sanitizeText(patch.contactPhone, 40);
    if (typeof patch.promoVideoUrl === "string") safePatch.promoVideoUrl = sanitizeHttpUrl(patch.promoVideoUrl);
    if (typeof patch.bannerUrl === "string") safePatch.bannerUrl = safeMediaSrc(patch.bannerUrl);
    if (typeof patch.logoUrl === "string") safePatch.logoUrl = patch.logoUrl ? safeMediaSrc(patch.logoUrl, "") : "";

    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, ...safePatch } : ev))
    );
  };

  const updateLandingConfig = (eventId, configPatch) => {
    const cleanPatch = sanitizeLandingConfig(configPatch);
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? { ...ev, landingPageConfig: { ...ev.landingPageConfig, ...cleanPatch } }
          : ev
      )
    );
  };

  const updateFormFields = (eventId, formFields) => {
    const cleanFields = (Array.isArray(formFields) ? formFields : []).slice(0, 30).map((f) => ({
      id: sanitizeText(f.id, 60) || `fld_${Date.now()}`,
      label: sanitizeText(f.label, 120) || "Question",
      type: sanitizeText(f.type, 30) || "short_text",
      required: Boolean(f.required),
      placeholder: sanitizeText(f.placeholder, 160),
      min: f.min !== undefined && f.min !== "" ? Number(f.min) : "",
      max: f.max !== undefined && f.max !== "" ? Number(f.max) : "",
      options: Array.isArray(f.options)
        ? f.options.slice(0, 20).map((opt) => sanitizeText(opt, 100))
        : [],
    }));
    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, formFields: cleanFields } : ev))
    );
  };

  const updateTicketSettings = (eventId, { ticketCategories, maxCapacity, registrationStartDate, registrationEndDate }) => {
    const cleanCats = (Array.isArray(ticketCategories) ? ticketCategories : []).slice(0, 12).map((c) => {
      const taken = Math.max(0, Number(c.registeredCount) || 0);
      const qty = Math.max(taken, Math.min(50000, Number(c.quantity) || 1));
      return {
        id: sanitizeText(c.id, 60) || `tkt_${Date.now()}`,
        name: sanitizeText(c.name, 80) || "Admission Pass",
        description: sanitizeText(c.description, 240),
        quantity: qty,
        registeredCount: taken,
      };
    });

    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              ticketCategories: cleanCats,
              maxCapacity: Math.max(1, Math.min(50000, Number(maxCapacity) || 1)),
              registrationStartDate: sanitizeText(registrationStartDate, 32),
              registrationEndDate: sanitizeText(registrationEndDate, 32),
            }
          : ev
      )
    );
  };

  const updateEventStatus = (eventId, status) => {
    if (!ALLOWED_STATUSES.has(status)) return;
    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, status } : ev))
    );
    showToast(`Event status updated to "${status}".`);
  };

  const deleteEvent = (eventId) => {
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
    setRegistrations((prev) => prev.filter((r) => r.eventId !== eventId));
    showToast("Event removed from workspace.", "neutral");
  };

  const registerParticipant = ({ slug, ticketCategoryId, answers }) => {
    const targetEvent = events.find((e) => e.slug === slug);
    if (!targetEvent) throw new Error("Event not found");
    if (targetEvent.status !== "published") {
      throw new Error("Registrations are only open for published events.");
    }
    if (targetEvent.registrationEndDate && new Date(targetEvent.registrationEndDate) < new Date()) {
      throw new Error("The registration window for this event has closed.");
    }

    const ticket = targetEvent.ticketCategories.find((t) => t.id === ticketCategoryId);
    if (!ticket) throw new Error("Please select a valid ticket category.");

    const totalTaken = targetEvent.ticketCategories.reduce((s, t) => s + t.registeredCount, 0);
    if (totalTaken >= targetEvent.maxCapacity || ticket.registeredCount >= ticket.quantity) {
      throw new Error("Selected ticket category has no seats remaining.");
    }

    const sanitizedAnswers = sanitizeRecord(answers, 1000);

    const findAnswer = (matchers) => {
      const found = Object.entries(sanitizedAnswers).find(([key]) =>
        matchers.some((m) => key.toLowerCase().includes(m))
      );
      return found ? String(found[1]) : "";
    };

    const participantName = findAnswer(["name"]) || "Guest Attendee";
    const participantEmail = findAnswer(["email"]).toLowerCase() || "attendee@example.com";
    const participantPhone = findAnswer(["phone", "mobile"]) || "—";

    const alreadyRegistered = registrations.some(
      (r) =>
        r.eventId === targetEvent.id &&
        String(r.participantEmail || "").trim().toLowerCase() === participantEmail
    );
    if (alreadyRegistered) {
      throw new Error("This email address is already registered for this event.");
    }

    const registrationId = generateSecureCode();

    const record = {
      id: `reg_${Date.now()}`,
      registrationId,
      eventId: targetEvent.id,
      eventName: targetEvent.name,
      ticketCategoryId: ticket.id,
      ticketCategoryName: ticket.name,
      participantName,
      participantEmail,
      participantPhone,
      createdAt: new Date().toISOString(),
      answers: sanitizedAnswers,
    };

    setRegistrations((prev) => [record, ...prev]);
    setEvents((prev) =>
      prev.map((ev) =>
        ev.id === targetEvent.id
          ? {
              ...ev,
              ticketCategories: ev.ticketCategories.map((t) =>
                t.id === ticketCategoryId
                  ? { ...t, registeredCount: t.registeredCount + 1 }
                  : t
              ),
            }
          : ev
      )
    );

    return { record, event: targetEvent, ticket };
  };

  return (
    <PlatformContext.Provider
      value={{
        events,
        registrations,
        toast,
        showToast,
        getEventById,
        createEvent,
        updateEvent,
        updateLandingConfig,
        updateFormFields,
        updateTicketSettings,
        updateEventStatus,
        deleteEvent,
        registerParticipant,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
}
