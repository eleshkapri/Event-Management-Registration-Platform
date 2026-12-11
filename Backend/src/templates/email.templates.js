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

function formatEventModeBadge(mode) {
  if (mode === "online") return "Online Event";
  if (mode === "hybrid") return "Hybrid Event";
  return "In-Person Event";
}

function emailLayout({
  title,
  preheader,
  eyebrow,
  heading,
  subheading,
  badgeText,
  content,
  footer,
}) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="color-scheme" content="light only" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#F4F4F7; color:#1D1916; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing:antialiased;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">
      ${escapeHtml(preheader || title)}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4F4F7;">
      <tr>
        <td align="center" style="padding:36px 14px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;">
            <tr>
              <td style="padding:0 6px 16px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block; width:28px; height:28px; margin-right:9px; border-radius:8px; background-color:#D64218; color:#FFFFFF; font-size:15px; font-weight:800; line-height:28px; text-align:center; vertical-align:middle;">E</span>
                      <span style="font-size:14px; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:#221D19; vertical-align:middle;">${BRAND_NAME}</span>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block; padding:5px 11px; border-radius:999px; background-color:#ECFDF5; border:1px solid #BBF7D0; color:#15803D; font-size:11px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase;">
                        ${escapeHtml(badgeText || "Verified Pass")}
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="overflow:hidden; border-radius:18px; background-color:#FFFFFF; border:1px solid #E2E0D8; box-shadow:0 12px 32px rgba(29, 25, 22, 0.08);">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding:30px 28px 26px; background-color:#D64218; background:linear-gradient(135deg, #D64218 0%, #B83510 56%, #0F766E 100%); color:#FFFFFF;">
                      <p style="margin:0 0 8px; font-size:11px; font-weight:700; letter-spacing:1.3px; text-transform:uppercase; color:#FFE4DA;">
                        ${escapeHtml(eyebrow)}
                      </p>
                      <h1 style="margin:0 0 10px; font-size:25px; line-height:32px; font-weight:800; letter-spacing:-0.02em; color:#FFFFFF;">
                        ${escapeHtml(heading)}
                      </h1>
                      ${
                        subheading
                          ? `<p style="margin:0; font-size:13px; line-height:20px; color:#FFF2ED;">
                               ${escapeHtml(subheading)}
                             </p>`
                          : ""
                      }
                    </td>
                  </tr>
                  ${content}
                  <tr>
                    <td style="padding:20px 28px; border-top:1px solid #ECEAE2; background-color:#FAF9F5;">
                      <p style="margin:0 0 4px; font-size:13px; font-weight:700; color:#221D19;">
                        ${BRAND_NAME} Registration Desk
                      </p>
                      <p style="margin:0; font-size:12px; line-height:18px; color:#6E675E;">
                        ${escapeHtml(footer)}
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:18px 14px 0; font-size:12px; line-height:18px; color:#827A70;">
                &copy; ${CURRENT_YEAR} ${BRAND_NAME}. Digital entry passes delivered securely via encrypted OAuth2 mail transport.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function detailRow(label, value, { bordered = true, href = "" } = {}) {
  const border = bordered ? " border-top:1px solid #ECEAE2;" : "";
  const safeHref = href ? sanitizeHttpHref(href) : "";
  const formattedValue = safeHref
    ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" style="color:#0F766E; text-decoration:underline; word-break:break-all;">${escapeHtml(value)}</a>`
    : escapeHtml(value);

  return `<tr>
    <td style="padding:11px 12px 11px 0;${border} font-size:13px; line-height:19px; color:#625C55; white-space:nowrap; vertical-align:top;">
      ${escapeHtml(label)}
    </td>
    <td align="right" style="padding:11px 0;${border} font-size:13px; line-height:19px; font-weight:700; color:#1D1916; word-break:break-word; vertical-align:top;">
      ${formattedValue}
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
  const modeBadge = formatEventModeBadge(event?.mode);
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
  const supportEmail = event?.contactEmail || "";

  const html = emailLayout({
    title: `Registration Confirmed: ${eventName}`,
    preheader: `Confirmed free pass ${registrationId} for ${eventName} (${scheduleDisplay}).`,
    eyebrow: "Confirmed Free Entry Pass",
    heading: `You're registered for ${eventName}`,
    subheading: `${scheduleDisplay}  •  ${modeBadge}`,
    badgeText: "Seat Confirmed",
    content: `
      <tr>
        <td style="padding:26px 28px 10px;">
          <p style="margin:0 0 8px; font-size:17px; line-height:24px; font-weight:700; color:#1D1916;">
            Hello ${escapeHtml(recipientName)},
          </p>
          <p style="margin:0; font-size:14px; line-height:22px; color:#5A534C;">
            Your complimentary seat has been confirmed. Present your Registration ID or scan the QR entry pass below at check-in.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 28px 18px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #E2E0D8; border-radius:14px; background-color:#FAF9F5; overflow:hidden;">
            <tr>
              <td style="padding:16px 20px; border-bottom:1.5px dashed #D6D2C6; background-color:#FFFFFF;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      <p style="margin:0 0 4px; font-size:11px; font-weight:700; color:#625C55; text-transform:uppercase; letter-spacing:0.9px;">
                        Registration ID
                      </p>
                      <p style="margin:0; font-family:Consolas, 'Courier New', monospace; font-size:21px; line-height:26px; font-weight:800; letter-spacing:0.03em; color:#0F766E;">
                        ${escapeHtml(registrationId)}
                      </p>
                    </td>
                    <td align="right" style="vertical-align:middle;">
                      <span style="display:inline-block; padding:6px 12px; border-radius:999px; background-color:#FFF0EA; color:#B83510; font-size:11px; font-weight:700; letter-spacing:0.04em; text-transform:uppercase;">
                        Free Pass
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:6px 20px 8px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  ${detailRow("Attendee", recipientName, { bordered: false })}
                  ${detailRow("Ticket Tier", ticketName)}
                  ${detailRow("Schedule", scheduleDisplay)}
                  ${detailRow("Venue / Access", locationText, { href: safeMeetingLink })}
                  ${detailRow("Host Organizer", organizerName)}
                  ${supportEmail ? detailRow("Support Email", supportEmail) : ""}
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
                 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #E2E0D8; border-radius:14px; background-color:#FAF9F5;">
                   <tr>
                     <td align="center" style="padding:20px 16px;">
                       <div style="display:inline-block; padding:12px; background-color:#FFFFFF; border:1px solid #E2E0D8; border-radius:12px; margin-bottom:10px;">
                         <img src="cid:eventcraft-ticket-qr" alt="Event Entry QR Code" width="176" height="176" style="display:block; margin:0 auto; border-radius:6px;" />
                       </div>
                       <p style="margin:0 0 3px; font-size:13px; line-height:19px; font-weight:700; color:#1D1916;">
                         Instant Check-In QR Pass
                       </p>
                       <p style="margin:0; font-size:12px; line-height:18px; color:#625C55;">
                         Scan this QR code at the venue entrance to verify your live pass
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
               <td align="center" style="padding:0 28px 20px;">
                 ${
                   safeTicketUrl
                     ? `<a href="${escapeHtml(safeTicketUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#D64218; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:700; padding:12px 22px; border-radius:10px; margin:4px;">
                          Open Digital Ticket
                        </a>`
                     : ""
                 }
                 ${
                   safeEventUrl
                     ? `<a href="${escapeHtml(safeEventUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#FFFFFF; color:#1D1916; border:1px solid #D6D3C9; text-decoration:none; font-size:13px; font-weight:700; padding:12px 22px; border-radius:10px; margin:4px;">
                          Visit Event Website
                        </a>`
                     : ""
                 }
               </td>
             </tr>`
          : ""
      }
      <tr>
        <td style="padding:0 28px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-radius:12px; background-color:#F0FDFA; border:1px solid #CCFBF1;">
            <tr>
              <td style="padding:14px 18px; font-size:12px; line-height:19px; color:#115E59;">
                <strong style="display:block; margin-bottom:4px; font-size:12px; color:#0F766E;">Quick Arrival Checklist</strong>
                &bull; Save your Registration ID (<strong>${escapeHtml(registrationId)}</strong>) or bookmark your digital pass.<br />
                &bull; Arrive 15 minutes early for QR badge scanning${event?.mode === "online" ? " or test your browser before joining online" : " with valid photo ID if requested"}.
              </td>
            </tr>
          </table>
        </td>
      </tr>`,
    footer: `You received this confirmation pass because ${registrationId} was registered for ${eventName}.`,
  });

  const text = [
    `Registration Confirmed: ${eventName}`,
    `Attendee: ${recipientName}`,
    `Registration ID: ${registrationId}`,
    `Ticket Category: ${ticketName}`,
    `Date & Time: ${scheduleDisplay}`,
    `Location / Access: ${locationText}`,
    ...(supportEmail ? [`Organizer Support: ${supportEmail}`] : []),
    ...(safeTicketUrl ? [`Digital Ticket Pass: ${safeTicketUrl}`] : []),
    ...(safeEventUrl ? [`Event Website: ${safeEventUrl}`] : []),
  ].join("\n");

  return {
    subject: `Registration Confirmed: ${eventName} (${registrationId})`,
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
