const os = require("os");
const QRCode = require("qrcode");
const { isAllowedClientOrigin } = require("../utils/security");

const QR_STYLE = {
  type: "png",
  width: 240,
  margin: 2,
  color: {
    dark: "#221D19",
    light: "#FFFFFF",
  },
};

function pickLocalLanIpv4() {
  const nets = os.networkInterfaces();
  const candidates = [];

  for (const name of Object.keys(nets)) {
    const lower = name.toLowerCase();
    for (const net of nets[name] || []) {
      if (!net || net.internal || net.family !== "IPv4") continue;
      if (net.address.startsWith("169.254.") || net.address.startsWith("127.")) continue;
      let priority = 3;
      if (/wi-fi|wifi|wlan/i.test(lower)) priority = 0;
      else if (/ethernet|eth|en0/i.test(lower)) priority = 1;
      else if (net.address.startsWith("192.168.") || net.address.startsWith("10.")) priority = 2;
      candidates.push({ address: net.address, priority });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address || "";
}

function resolveClientOrigin(candidate) {
  const configuredPublic = String(process.env.PUBLIC_URL || process.env.QR_BASE_URL || "").trim();
  const safeCandidate =
    candidate && isAllowedClientOrigin(candidate) ? String(candidate).trim() : "";
  const raw = String(
    configuredPublic || safeCandidate || process.env.CLIENT_URL || "http://localhost:5173"
  ).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      if (
        !configuredPublic &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
      ) {
        const lanIp = pickLocalLanIpv4();
        if (lanIp) {
          parsed.hostname = lanIp;
          return parsed.origin;
        }
      }
      return parsed.origin;
    }
  } catch {
    // fall back to localhost/LAN frontend origin
  }
  const lanIp = pickLocalLanIpv4();
  return lanIp ? `http://${lanIp}:5173` : "http://localhost:5173";
}

function buildNotepadTicketSummary({
  registrationId,
  event,
  participantName,
  ticketCategoryName,
  ticketUrl,
  eventUrl,
}) {
  let venueOrLink = event?.venue || "Venue TBA";
  if (event?.mode === "online") {
    venueOrLink = event?.meetingLink || "Online Event";
  } else if (event?.mode === "hybrid") {
    venueOrLink = [event?.venue, event?.meetingLink].filter(Boolean).join(" | ") || "Hybrid Event";
  }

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
