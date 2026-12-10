const QRCode = require("qrcode");

const QR_STYLE = {
  type: "png",
  width: 240,
  margin: 2,
  color: {
    dark: "#221D19",
    light: "#FFFFFF",
  },
};

function resolveClientOrigin(candidate) {
  const raw = String(candidate || process.env.CLIENT_URL || "http://localhost:5173").trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // fall back to localhost frontend origin
  }
  return "http://localhost:5173";
}

function buildNotepadTicketSummary({
  registrationId,
  event,
  participantName,
  ticketCategoryName,
  ticketUrl,
  eventUrl,
}) {
  const venueOrLink =
    event?.mode === "online"
      ? event?.meetingLink || "Online Event"
      : event?.venue || "Venue TBA";

  return [
    "==========================================",
    "        EVENTCRAFT DIGITAL TICKET",
    "==========================================",
    `Registration ID : ${registrationId}`,
    `Event           : ${event?.name || "Event"}`,
    `Ticket Category : ${ticketCategoryName || "General Admission"} (Free)`,
    `Attendee        : ${participantName || "Attendee"}`,
    `Date & Time     : ${event?.date || ""} | ${event?.startTime || ""} - ${event?.endTime || ""}`,
    `Venue / Link    : ${venueOrLink}`,
    `Digital Ticket  : ${ticketUrl}`,
    `Event Website   : ${eventUrl}`,
    "==========================================",
  ].join("\n");
}

/**
 * Generates QR PNGs for Ticket Redirect URL (default), Event Website URL, and Notepad text,
 * plus the email CID buffer pointing directly to the live Ticket Pass page.
 */
async function generateTicketQrAssets({
  registrationId,
  event,
  participantName = "Attendee",
  ticketCategoryName = "General Admission",
  clientUrl,
}) {
  const baseOrigin = resolveClientOrigin(clientUrl);
  const ticketUrl = `${baseOrigin}/ticket/${encodeURIComponent(registrationId)}`;
  const eventUrl = `${baseOrigin}/event/${encodeURIComponent(event?.slug || "")}`;
  const notepadSummary = buildNotepadTicketSummary({
    registrationId,
    event,
    participantName,
    ticketCategoryName,
    ticketUrl,
    eventUrl,
  });

  const [qrDataUrl, qrPngBuffer, eventQrDataUrl, notepadQrDataUrl] = await Promise.all([
    QRCode.toDataURL(ticketUrl, QR_STYLE),
    QRCode.toBuffer(ticketUrl, QR_STYLE),
    QRCode.toDataURL(eventUrl, QR_STYLE),
    QRCode.toDataURL(notepadSummary, QR_STYLE),
  ]);

  return {
    ticketUrl,
    eventUrl,
    notepadSummary,
    qrDataUrl,
    qrPngBuffer,
    eventQrDataUrl,
    notepadQrDataUrl,
  };
}

module.exports = { generateTicketQrAssets, resolveClientOrigin, buildNotepadTicketSummary };
