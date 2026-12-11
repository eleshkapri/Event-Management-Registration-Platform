const BRAND_NAME = "EventCraft";
const CURRENT_YEAR = new Date().getFullYear();

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function sanitizeHttpHref(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}

function sanitizeEmailAddress(value) {
  const clean = String(value || "").trim().toLowerCase();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(clean) ? clean : "";
}

function formatReadableDate(dateStr) {
  const raw = String(dateStr || "").trim();
  if (!raw) return "Date TBA";
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return raw;
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(utcDate.getTime())) return raw;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
}

function formatTime12h(hhmm) {
  const raw = String(hhmm || "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return raw;
  let hours = Number(match[1]);
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${match[2]} ${suffix}`;
}

function formatReadableSchedule(dateStr, startTime, endTime) {
  const dateLabel = formatReadableDate(dateStr);
  const startLabel = formatTime12h(startTime);
  const endLabel = formatTime12h(endTime);
  if (startLabel && endLabel) return `${dateLabel} • ${startLabel} – ${endLabel}`;
  if (startLabel) return `${dateLabel} • ${startLabel}`;
  return dateLabel;
}

function formatBookedTimestamp(dateInput = new Date()) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return "Confirmed";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(dt);
}

function formatEventModeLabel(mode) {
  if (mode === "online") return "Online";
  if (mode === "hybrid") return "Hybrid";
  return "In-person";
}

function ticketDetailRow(label, value, { bordered = true, mono = false, href = "" } = {}) {
  const border = bordered ? " border-top:1px solid #EAE7DF;" : "";
  const fontSpec = mono
    ? "font-family:Consolas, 'Courier New', monospace; font-size:14px; font-weight:700; letter-spacing:0.02em;"
    : "font-size:13.5px; font-weight:600;";
  const safeHref = href ? sanitizeHttpHref(href) : "";
  const formatted = safeHref
    ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="color:#0F766E; text-decoration:underline; word-break:break-all;">${escapeHtml(value)}</a>`
    : escapeHtml(value);

  return `<tr>
    <td style="padding:10px 12px 10px 0;${border} font-size:13px; line-height:19px; color:#5C564F; white-space:nowrap; vertical-align:top;">
      ${escapeHtml(label)}
    </td>
    <td align="right" style="padding:10px 0;${border} ${fontSpec} line-height:19px; color:#1D1A17; word-break:break-word; vertical-align:top;">
      ${formatted}
    </td>
  </tr>`;
}

function buildConfirmationEmailContent({
  participantName,
  event,
  registrationId,
  ticketCategoryName,
  ticketUrl,
  eventUrl,
  hasQrAttachment = false,
  registeredAt,
}) {
  const recipientName = participantName || "Guest";
  const eventName = event?.name || "Event Pass";
  const categoryLabel = String(event?.category || "Event").trim();
  const ticketCategory = ticketCategoryName || "General Admission";
  const ticketName = `${ticketCategory} (Free)`;
  const scheduleDisplay = formatReadableSchedule(event?.date, event?.startTime, event?.endTime);
  const modeLabel = formatEventModeLabel(event?.mode);
  const safeMeetingLink =
    event?.mode === "online" || event?.mode === "hybrid"
      ? sanitizeHttpHref(event?.meetingLink)
      : "";
  const locationText =
    event?.mode === "online"
      ? safeMeetingLink || "Link will be shared by the organizer"
      : event?.venue || "Venue details to follow";
  const safeTicketUrl = sanitizeHttpHref(ticketUrl);
  const safeEventUrl = sanitizeHttpHref(eventUrl);
  const organizerName = event?.organizerDetails || "Event Organizer";
  const safeSupportEmail = sanitizeEmailAddress(event?.contactEmail) || "support@eventcraft.in";
  const bookedOnDisplay = formatBookedTimestamp(registeredAt);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="color-scheme" content="light only" />
    <title>${escapeHtml(`Your ticket for ${eventName}`)}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#F5F5F0; color:#1D1A17; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F5F5F0;">
      <tr>
        <td align="center" style="padding:28px 12px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px; background-color:#FFFFFF; border:1px solid #E2E0D8; border-top:4px solid #D64218; border-radius:12px; overflow:hidden;">
            <tr>
              <td style="padding:20px 26px 16px; border-bottom:1px solid #EAE7DF; background-color:#FFFFFF;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block; width:26px; height:26px; margin-right:9px; border-radius:7px; background-color:#D64218; color:#FFFFFF; font-size:14px; font-weight:800; line-height:26px; text-align:center; vertical-align:middle;">E</span>
                      <span style="font-size:15px; font-weight:800; letter-spacing:-0.01em; color:#1D1A17; vertical-align:middle;">${BRAND_NAME}</span>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block; padding:5px 11px; border-radius:999px; background-color:#ECFDF5; border:1px solid #BBF7D0; color:#15803D; font-size:11px; font-weight:700;">
                        Seat Confirmed
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 26px 14px; background-color:#FFFFFF;">
                <p style="margin:0 0 8px; font-size:16px; line-height:23px; font-weight:700; color:#1D1A17;">
                  Hi ${escapeHtml(recipientName)},
                </p>
                <p style="margin:0; font-size:14px; line-height:21px; color:#5C564F;">
                  Your spot for <strong style="color:#1D1A17;">${escapeHtml(eventName)}</strong> is confirmed. Show your Registration ID or scan the QR code below when you check in.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 26px 20px; background-color:#FFFFFF;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #E2E0D8; border-radius:10px; background-color:#FAF9F5; overflow:hidden;">
                  <tr>
                    <td style="padding:18px 20px; border-bottom:1px dashed #D6D2C7; background-color:#FFFFFF;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td style="vertical-align:top; padding-right:14px;">
                            <p style="margin:0 0 5px; font-size:11px; line-height:15px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#7A736A;">
                              ${escapeHtml(`${categoryLabel} · ${modeLabel}`)}
                            </p>
                            <h1 style="margin:0 0 8px; font-size:18px; line-height:24px; font-weight:800; color:#1D1A17;">
                              ${escapeHtml(eventName)}
                            </h1>
                            <p style="margin:0; font-size:13px; line-height:19px; font-weight:600; color:#5C564F;">
                              ${escapeHtml(scheduleDisplay)}
                            </p>
                          </td>
                          ${
                            hasQrAttachment
                              ? `<td width="112" align="right" style="vertical-align:middle;">
                                   <div style="display:inline-block; padding:6px; border:1px solid #E2E0D8; border-radius:8px; background-color:#FFFFFF; text-align:center;">
                                     <img src="cid:eventcraft-ticket-qr" alt="Ticket QR Code" width="96" height="96" style="display:block; margin:0 auto;" />
                                     <span style="display:block; margin-top:4px; font-size:9px; font-weight:700; color:#5C564F;">Scan at entry</span>
                                   </div>
                                 </td>`
                              : ""
                          }
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:14px 20px 8px; background-color:#FAF9F5;">
                      <p style="margin:0 0 6px; font-size:11px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:#7A736A;">
                        Ticket Details
                      </p>
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        ${ticketDetailRow("Registration ID", registrationId, { bordered: false, mono: true })}
                        ${ticketDetailRow("Attendee", recipientName)}
                        ${ticketDetailRow("Pass Type", ticketName)}
                        ${ticketDetailRow(event?.mode === "online" ? "Access Link" : "Venue", locationText, { href: safeMeetingLink })}
                        ${ticketDetailRow("Organizer", organizerName)}
                        ${ticketDetailRow("Booked On", bookedOnDisplay)}
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:14px 20px; border-top:1px solid #EAE7DF; background-color:#FFFFFF;">
                      ${
                        safeTicketUrl || safeEventUrl
                          ? `${
                              safeTicketUrl
                                ? `<a href="${escapeHtml(safeTicketUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#D64218; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:700; padding:10px 18px; border-radius:7px; margin:3px;">
                                     Open Digital Ticket
                                   </a>`
                                : ""
                            }
                            ${
                              safeEventUrl
                                ? `<a href="${escapeHtml(safeEventUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#FFFFFF; color:#1D1A17; border:1px solid #D6D2C7; text-decoration:none; font-size:13px; font-weight:700; padding:10px 18px; border-radius:7px; margin:3px;">
                                     Visit Event Page
                                   </a>`
                                : ""
                            }`
                          : `<span style="font-size:12.5px; color:#5C564F;">
                               Keep Registration ID <strong style="color:#1D1A17;">${escapeHtml(registrationId)}</strong> handy at check-in.
                             </span>`
                      }
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:0 26px 20px; font-size:12.5px; line-height:19px; color:#5C564F;">
                <p style="margin:0 0 6px; font-size:12px; font-weight:700; color:#1D1A17;">
                  Check-in notes
                </p>
                <ul style="margin:0; padding-left:18px;">
                  <li>Arrive 15 minutes before the event starts so volunteers can scan your pass.</li>
                  <li>If you selected a Student Pass, carry a valid student ID to the desk.</li>
                  <li>Need help? Write to <a href="${escapeHtml(`mailto:${safeSupportEmail}`)}" style="color:#D64218; font-weight:600; text-decoration:underline;">${escapeHtml(safeSupportEmail)}</a>.</li>
                </ul>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:14px 26px 18px; border-top:1px solid #EAE7DF; background-color:#FAF9F5; font-size:11.5px; color:#7A736A;">
                Sent by ${BRAND_NAME} on behalf of ${escapeHtml(organizerName)}. &copy; ${CURRENT_YEAR} ${BRAND_NAME}.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Hi ${recipientName},`,
    `Your spot for ${eventName} is confirmed.`,
    `Registration ID: ${registrationId}`,
    `Ticket Type: ${ticketName}`,
    `Date & Time: ${scheduleDisplay}`,
    `Location: ${locationText}`,
    `Organizer: ${organizerName}`,
    `Questions? Contact ${safeSupportEmail}`,
    ...(safeTicketUrl ? [`Digital Ticket: ${safeTicketUrl}`] : []),
    ...(safeEventUrl ? [`Event Page: ${safeEventUrl}`] : []),
  ].join("\n");

  return {
    subject: `Your ticket for ${eventName} (${registrationId})`,
    html,
    text,
  };
}

function getConfirmationEmailHtml(params) {
  return buildConfirmationEmailContent(params).html;
}

module.exports = {
  buildConfirmationEmailContent,
  escapeHtml,
  formatReadableSchedule,
  getConfirmationEmailHtml,
  sanitizeHttpHref,
};
