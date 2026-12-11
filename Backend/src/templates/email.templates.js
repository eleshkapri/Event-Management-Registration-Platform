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

function formatTicketHeaderDateParts(dateStr) {
  const raw = String(dateStr || "").trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { compactDate: raw || "DATE TBA", weekdayUpper: "EVT" };
  }
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(utcDate.getTime())) {
    return { compactDate: raw, weekdayUpper: "EVT" };
  }
  const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })
    .format(utcDate)
    .toUpperCase();
  const day = String(utcDate.getUTCDate()).padStart(2, "0");
  const year = utcDate.getUTCFullYear();
  const weekdayUpper = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })
    .format(utcDate)
    .toUpperCase();
  return { compactDate: `${day}-${month}-${year}`, weekdayUpper };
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
  if (mode === "online") return "ONLINE";
  if (mode === "hybrid") return "HYBRID";
  return "IN-PERSON";
}

function buildEventReservationJsonLd({
  event,
  registrationId,
  participantName,
  ticketName,
  locationText,
  safeTicketUrl,
  organizerName,
}) {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(String(event?.date || "").trim())
    ? String(event.date).trim()
    : "";
  if (!datePart) return "";
  const timePart = /^\d{2}:\d{2}$/.test(String(event?.startTime || "").trim())
    ? String(event.startTime).trim()
    : "09:00";

  const payload = {
    "@context": "http://schema.org",
    "@type": "EventReservation",
    reservationNumber: String(registrationId || ""),
    reservationStatus: "http://schema.org/Confirmed",
    underName: {
      "@type": "Person",
      name: String(participantName || "Attendee"),
    },
    reservationFor: {
      "@type": "Event",
      name: String(event?.name || "EventCraft Pass"),
      startDate: `${datePart}T${timePart}:00`,
      location: {
        "@type": "Place",
        name: String(locationText || "Event Venue"),
        address: String(locationText || "Event Venue"),
      },
      organizer: {
        "@type": "Organization",
        name: String(organizerName || BRAND_NAME),
      },
    },
    reservedTicket: {
      "@type": "Ticket",
      name: String(ticketName || "General Admission"),
      ...(safeTicketUrl ? { url: safeTicketUrl } : {}),
    },
  };

  const safeJson = JSON.stringify(payload)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");

  return `<script type="application/ld+json">${safeJson}</script>`;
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
  const recipientName = participantName || "Attendee";
  const eventName = event?.name || "EventCraft Pass";
  const categoryLabel = String(event?.category || "Featured Event").trim();
  const ticketCategory = ticketCategoryName || "General Admission";
  const ticketName = `${ticketCategory} (Free)`;
  const scheduleDisplay = formatReadableSchedule(event?.date, event?.startTime, event?.endTime);
  const headerStartTime = formatTime12h(event?.startTime) || "09:00 AM";
  const { compactDate, weekdayUpper } = formatTicketHeaderDateParts(event?.date);
  const modeLabel = formatEventModeLabel(event?.mode);
  const safeMeetingLink =
    event?.mode === "online" || event?.mode === "hybrid"
      ? sanitizeHttpHref(event?.meetingLink)
      : "";
  const locationText =
    event?.mode === "online"
      ? safeMeetingLink || "Online Event Link Sent"
      : event?.venue || "Venue TBA";
  const safeTicketUrl = sanitizeHttpHref(ticketUrl);
  const safeEventUrl = sanitizeHttpHref(eventUrl);
  const organizerName = event?.organizerDetails || "EventCraft Organizer";
  const safeSupportEmail = sanitizeEmailAddress(event?.contactEmail) || "support@eventcraft.in";
  const bookedOnDisplay = formatBookedTimestamp(registeredAt);
  const venueHeadline =
    event?.mode === "online" ? `${organizerName} — Virtual Hall` : `${locationText}`;

  const schemaScript = buildEventReservationJsonLd({
    event,
    registrationId,
    participantName: recipientName,
    ticketName,
    locationText,
    safeTicketUrl,
    organizerName,
  });

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="color-scheme" content="light only" />
    <title>${escapeHtml(`Registration Confirmed: ${eventName}`)}</title>
    ${schemaScript}
  </head>
  <body style="margin:0; padding:0; background-color:#F4F5F7; color:#1F2937; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing:antialiased;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">
      ${escapeHtml(`Ticket Confirmed (${registrationId}) for ${eventName} — ${scheduleDisplay}.`)}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4F5F7;">
      <tr>
        <td align="center" style="padding:24px 12px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px; background-color:#FFFFFF; border:1px solid #E5E7EB; border-radius:10px; overflow:hidden;">
            <tr>
              <td style="padding:22px 24px 18px; background-color:#FFFFFF;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td width="110" style="font-size:1px; line-height:1px;">&nbsp;</td>
                    <td align="center" style="vertical-align:middle;">
                      <div style="font-size:32px; line-height:34px; font-weight:900; letter-spacing:0.06em; color:#E5A800; font-family:Arial, Helvetica, sans-serif;">
                        EVENT<span style="color:#1F2937;">CRAFT</span>
                      </div>
                      <div style="margin-top:3px; font-size:9px; font-weight:800; letter-spacing:0.18em; text-transform:uppercase; color:#1F2937;">
                        CURATED EVENT EXPERIENCE
                      </div>
                    </td>
                    <td width="110" align="right" style="vertical-align:middle;">
                      ${
                        hasQrAttachment
                          ? `<div style="display:inline-block; padding:5px; border:1px solid #D1D5DB; border-radius:6px; background-color:#FFFFFF; text-align:center;">
                               <img src="cid:eventcraft-ticket-qr" alt="Ticket QR Code" width="84" height="84" style="display:block; margin:0 auto;" />
                               <span style="display:block; margin-top:3px; font-size:8px; font-weight:700; letter-spacing:0.05em; color:#4B5563;">SCAN PASS</span>
                             </div>`
                          : `<div style="display:inline-block; padding:8px 10px; border:1px solid #BBF7D0; border-radius:6px; background-color:#ECFDF5; color:#15803D; font-size:10px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase;">
                               CONFIRMED
                             </div>`
                      }
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" style="background-color:#E5B200; padding:10px 20px;">
                <span style="font-size:15px; line-height:20px; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:#111827;">
                  THANK YOU FOR CHOOSING ${BRAND_NAME.toUpperCase()}
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 24px 12px; background-color:#FFFFFF;">
                <p style="margin:0 0 6px; font-size:16px; line-height:22px; font-weight:800; color:#111827;">
                  Dear ${escapeHtml(recipientName)},
                </p>
                <p style="margin:0; font-size:13.5px; line-height:20px; color:#4B5563;">
                  Your seat has been successfully booked through <strong style="color:#0284C7;">DIGITAL REGISTRATION</strong>.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 24px 20px; background-color:#FFFFFF;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1.5px solid #C5D5E6; border-radius:12px; background-color:#FFFFFF;">
                  <tr>
                    <td align="center" style="padding:12px 18px; border-bottom:1px dashed #CBD5E1; background-color:#F8FAFC;">
                      <span style="font-size:13.5px; line-height:18px; font-weight:700; color:#1F2937;">
                        ${escapeHtml(venueHeadline)}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:14px 18px; border-bottom:1px solid #E5E7EB; background-color:#FFFFFF;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td style="vertical-align:middle; padding-right:12px;">
                            <p style="margin:0 0 3px; font-size:10.5px; line-height:14px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#6B7280;">
                              ${escapeHtml(`${categoryLabel} • ${modeLabel}`)}
                            </p>
                            <p style="margin:0; font-size:16px; line-height:22px; font-weight:800; text-transform:uppercase; color:#111827;">
                              ${escapeHtml(eventName)}
                            </p>
                          </td>
                          <td align="right" style="vertical-align:middle; white-space:nowrap;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                              <tr>
                                <td align="right" style="vertical-align:middle; padding-right:8px;">
                                  <div style="font-size:12px; line-height:16px; font-weight:800; color:#111827;">
                                    ${escapeHtml(headerStartTime)}
                                  </div>
                                  <div style="font-size:11px; line-height:15px; font-weight:700; color:#4B5563;">
                                    ${escapeHtml(compactDate)}
                                  </div>
                                </td>
                                <td style="vertical-align:middle; border-left:2px solid #374151; padding-left:8px; font-size:13px; line-height:18px; font-weight:800; color:#111827;">
                                  ${escapeHtml(weekdayUpper)}
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:9px 18px; border-bottom:1px solid #E5E7EB; background-color:#F3F4F6;">
                      <span style="font-size:12.5px; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; color:#374151;">
                        TICKET PASS SUMMARY
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:14px 18px; background-color:#FAFAFA; border-bottom:1px dashed #CBD5E1;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                        <tr>
                          <td style="padding:4px 0 10px; vertical-align:top;">
                            <div style="font-size:13.5px; font-weight:800; color:#1F2937;">
                              1 Pass
                            </div>
                            <div style="margin-top:2px; font-size:12px; color:#4B5563;">
                              ${escapeHtml(`${ticketName} • ${organizerName}`)}
                            </div>
                          </td>
                          <td align="right" style="padding:4px 0 10px; vertical-align:top; font-size:13.5px; font-weight:700; color:#1F2937; white-space:nowrap;">
                            &#8377; 0.00
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:8px 0; border-top:1px solid #E5E7EB; font-size:13px; color:#4B5563;">
                            Platform Booking Fee (Complimentary)
                          </td>
                          <td align="right" style="padding:8px 0; border-top:1px solid #E5E7EB; font-size:13px; font-weight:700; color:#1F2937; white-space:nowrap;">
                            &#8377; 0.00
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:12px 0 10px; border-top:1px solid #D1D5DB; vertical-align:middle;">
                            <div style="font-size:14px; font-weight:800; color:#111827;">
                              Total
                            </div>
                            <div style="margin-top:2px; font-size:12.5px; font-weight:800; color:#374151;">
                              (Registration Id : ${escapeHtml(registrationId)})
                            </div>
                          </td>
                          <td align="right" style="padding:12px 0 10px; border-top:1px solid #D1D5DB; vertical-align:middle; font-size:18px; font-weight:900; color:#0F766E; white-space:nowrap;">
                            FREE PASS
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:12px 0 4px; border-top:1px solid #E5E7EB; font-size:13px; font-weight:700; color:#374151; vertical-align:middle;">
                            Entry Pass Reference
                          </td>
                          <td align="right" style="padding:12px 0 4px; border-top:1px solid #E5E7EB; font-family:Consolas, 'Courier New', monospace; font-size:15px; font-weight:800; color:#111827; vertical-align:middle;">
                            ${escapeHtml(registrationId)}
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding:14px 18px; background-color:#FFFFFF;">
                      ${
                        safeTicketUrl
                          ? `<a href="${escapeHtml(safeTicketUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#D64218; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:700; padding:10px 18px; border-radius:6px; margin:3px;">
                               Open Digital Ticket
                             </a>`
                          : ""
                      }
                      ${
                        safeEventUrl
                          ? `<a href="${escapeHtml(safeEventUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#FFFFFF; color:#111827; border:1px solid #D1D5DB; text-decoration:none; font-size:13px; font-weight:700; padding:10px 18px; border-radius:6px; margin:3px;">
                               Visit Event Website
                             </a>`
                          : ""
                      }
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:4px 24px 14px; font-size:12.5px; line-height:20px; color:#374151;">
                <div><strong>Registration Id :</strong> <span class="mono">${escapeHtml(registrationId)}</span></div>
                <div><strong>Booking Date &amp; Time :</strong> ${escapeHtml(bookedOnDisplay)}</div>
                <div><strong>Event Schedule :</strong> ${escapeHtml(scheduleDisplay)}</div>
                <div><strong>Venue / Access :</strong> ${
                  safeMeetingLink
                    ? `<a href="${escapeHtml(safeMeetingLink)}" target="_blank" rel="noopener noreferrer" style="color:#0F766E; text-decoration:underline; word-break:break-all;">${escapeHtml(locationText)}</a>`
                    : escapeHtml(locationText)
                }</div>
                <div><strong>Pass Type :</strong> COMPLIMENTARY PASS (&#8377; 0.00)</div>
              </td>
            </tr>
            <tr>
              <td style="padding:4px 24px 18px; font-size:11.5px; line-height:18px; color:#4B5563;">
                <p style="margin:0 0 6px; font-size:12px; font-weight:800; color:#111827; text-transform:uppercase; letter-spacing:0.04em;">
                  IMPORTANT NOTES
                </p>
                <p style="margin:0 0 6px;">
                  Present your Registration ID (<strong>${escapeHtml(registrationId)}</strong>) or QR pass at gate check-in. Check-in opens 30 minutes prior to start time.
                </p>
                <p style="margin:0 0 6px;">
                  Student and VIP pass holders may be requested to present a valid college or photo ID at the registration desk.
                </p>
                <p style="margin:0 0 10px;">
                  Organizers reserve the right of admission and seat verification for registered attendees.
                </p>
                <ul style="margin:0; padding-left:18px; color:#374151;">
                  <li><strong>IN-PERSON:</strong> Present QR or Registration ID at the venue gate desk.</li>
                  <li><strong>ONLINE:</strong> Open the verified event access link 10 minutes before session start.</li>
                  <li><strong>FREE PASS:</strong> Complimentary seat reserved directly for ${escapeHtml(recipientName)}.</li>
                </ul>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:14px 24px 22px; border-top:1px solid #E5E7EB; background-color:#FAFAFA; font-size:13px; color:#111827;">
                <strong>For queries, write to </strong>
                <a href="${escapeHtml(`mailto:${safeSupportEmail}`)}" style="color:#0284C7; font-weight:700; text-decoration:underline;">
                  ${escapeHtml(safeSupportEmail)}
                </a>
                <p style="margin:8px 0 0; font-size:11px; color:#6B7280;">
                  &copy; ${CURRENT_YEAR} ${BRAND_NAME}. Sent securely via Gmail OAuth2 transport.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `THANK YOU FOR CHOOSING ${BRAND_NAME.toUpperCase()}`,
    `Dear ${recipientName},`,
    `Registration Confirmed: ${eventName}`,
    `Registration Id: ${registrationId}`,
    `Ticket Category: ${ticketName}`,
    `Event Schedule: ${scheduleDisplay}`,
    `Venue / Access: ${locationText}`,
    `Booking Date & Time: ${bookedOnDisplay}`,
    `Organizer Support: ${safeSupportEmail}`,
    ...(safeTicketUrl ? [`Open Digital Ticket: ${safeTicketUrl}`] : []),
    ...(safeEventUrl ? [`Visit Event Website: ${safeEventUrl}`] : []),
  ].join("\n");

  return {
    subject: `Ticket Booking Confirmation: ${eventName} (${registrationId})`,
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
