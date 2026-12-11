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

function emailLayout({ title, eyebrow, heading, accentColor = "#D64218", content, footer }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#F5F5F0; color:#221D19; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F5F5F0;">
      <tr>
        <td align="center" style="padding:32px 14px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;">
            <tr>
              <td style="padding:0 12px 14px; font-size:13px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; color:#625C55;">
                <span style="display:inline-block; width:24px; height:24px; margin-right:8px; border-radius:6px; background-color:#D64218; color:#FFFFFF; font-size:14px; font-weight:800; line-height:24px; text-align:center; vertical-align:middle;">E</span>
                <span style="vertical-align:middle;">${BRAND_NAME}</span>
              </td>
            </tr>
            <tr>
              <td style="overflow:hidden; border-radius:16px; background-color:#FFFFFF; border:1px solid #E2E0D8;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding:28px 28px 24px; background-color:${accentColor}; color:#FFFFFF;">
                      <p style="margin:0 0 8px; font-size:11px; font-weight:700; letter-spacing:1.2px; text-transform:uppercase; color:#FFE6DD;">
                        ${escapeHtml(eyebrow)}
                      </p>
                      <h1 style="margin:0; font-size:24px; line-height:31px; font-weight:700; color:#FFFFFF;">
                        ${escapeHtml(heading)}
                      </h1>
                    </td>
                  </tr>
                  ${content}
                  <tr>
                    <td style="padding:20px 28px; border-top:1px solid #ECEAE2; background-color:#FAF9F5;">
                      <p style="margin:0 0 4px; font-size:13px; font-weight:700; color:#221D19;">
                        ${BRAND_NAME} Registration Desk
                      </p>
                      <p style="margin:0; font-size:12px; line-height:18px; color:#7A736A;">
                        ${escapeHtml(footer)}
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:18px 14px 0; font-size:12px; line-height:18px; color:#8A8278;">
                &copy; ${CURRENT_YEAR} ${BRAND_NAME}. Sent securely via encrypted mail transport.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function detailRow(label, value, bordered = true) {
  const border = bordered ? " border-top:1px solid #ECEAE2;" : "";
  return `<tr>
    <td style="padding:11px 10px 11px 0;${border} font-size:13px; line-height:19px; color:#625C55; white-space:nowrap; vertical-align:top;">
      ${escapeHtml(label)}
    </td>
    <td align="right" style="padding:11px 0;${border} font-size:13px; line-height:19px; font-weight:700; color:#221D19; word-break:break-word; vertical-align:top;">
      ${escapeHtml(value)}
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
}) {
  const recipientName = participantName || "Attendee";
  const eventName = event?.name || "EventCraft Pass";
  const ticketName = `${ticketCategoryName || "General Admission"} (Free)`;
  const scheduleDisplay = formatReadableSchedule(event?.date, event?.startTime, event?.endTime);
  const locationText =
    event?.mode === "online"
      ? event?.meetingLink || "Online Event"
      : event?.venue || "Venue TBA";
  const safeTicketUrl = sanitizeHttpHref(ticketUrl);
  const safeEventUrl = sanitizeHttpHref(eventUrl);

  const html = emailLayout({
    title: `Registration Confirmed: ${eventName}`,
    eyebrow: "Confirmed Free Entry Pass",
    heading: `You're registered for ${eventName}`,
    accentColor: "#D64218",
    content: `
      <tr>
        <td style="padding:26px 28px 12px;">
          <p style="margin:0 0 8px; font-size:17px; line-height:24px; font-weight:700; color:#221D19;">
            Hello ${escapeHtml(recipientName)},
          </p>
          <p style="margin:0; font-size:14px; line-height:22px; color:#625C55;">
            Your complimentary seat has been reserved. Present the Registration ID or scan the QR entry pass below when checking in.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 28px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #E2E0D8; border-radius:12px; background-color:#FAF9F5;">
            <tr>
              <td align="center" style="padding:16px 18px; border-bottom:1px solid #E2E0D8; background-color:#FFFFFF;">
                <p style="margin:0 0 5px; font-size:11px; font-weight:700; color:#625C55; text-transform:uppercase; letter-spacing:0.8px;">
                  Registration ID
                </p>
                <p style="margin:0; font-family:Consolas, 'Courier New', monospace; font-size:20px; line-height:26px; font-weight:700; color:#0F766E;">
                  ${escapeHtml(registrationId)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:4px 18px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  ${detailRow("Attendee", recipientName, false)}
                  ${detailRow("Ticket Tier", ticketName)}
                  ${detailRow("Schedule", scheduleDisplay)}
                  ${detailRow("Venue / Access", locationText)}
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      ${
        hasQrAttachment
          ? `<tr>
               <td style="padding:0 28px 20px;">
                 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px dashed #CBC7BD; border-radius:12px; background-color:#FFFFFF;">
                   <tr>
                     <td align="center" style="padding:18px 14px;">
                       <img src="cid:eventcraft-ticket-qr" alt="Event Entry QR Code" width="168" height="168" style="display:block; margin:0 auto 10px; border-radius:8px; border:1px solid #E2E0D8;" />
                       <p style="margin:0; font-size:12px; line-height:18px; color:#625C55;">
                         Scan QR at check-in to open your verified live pass
                       </p>
                     </td>
                   </tr>
                 </table>
               </td>
             </tr>`
          : ""
      }
      ${
        safeTicketUrl || safeEventUrl
          ? `<tr>
               <td align="center" style="padding:0 28px 26px;">
                 ${
                   safeTicketUrl
                     ? `<a href="${escapeHtml(safeTicketUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#D64218; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:700; padding:11px 20px; border-radius:8px; margin:4px;">
                          Open Digital Ticket
                        </a>`
                     : ""
                 }
                 ${
                   safeEventUrl
                     ? `<a href="${escapeHtml(safeEventUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#FFFFFF; color:#221D19; border:1px solid #D6D3C9; text-decoration:none; font-size:13px; font-weight:700; padding:11px 20px; border-radius:8px; margin:4px;">
                          Visit Event Website
                        </a>`
                     : ""
                 }
               </td>
             </tr>`
          : ""
      }`,
    footer: `You received this pass because ${registrationId} was registered for ${eventName}.`,
  });

  const text = [
    `Registration Confirmed: ${eventName}`,
    `Attendee: ${recipientName}`,
    `Registration ID: ${registrationId}`,
    `Ticket Category: ${ticketName}`,
    `Date & Time: ${scheduleDisplay}`,
    `Location / Access: ${locationText}`,
    ...(safeTicketUrl ? [`Digital Ticket Pass: ${safeTicketUrl}`] : []),
    ...(safeEventUrl ? [`Event Website: ${safeEventUrl}`] : []),
  ].join("\n");

  return {
    subject: `Registration Confirmed: ${eventName} (${registrationId})`,
    html,
    text,
  };
}

module.exports = {
  buildConfirmationEmailContent,
  escapeHtml,
  formatReadableSchedule,
  sanitizeHttpHref,
};
