const nodemailer = require("nodemailer");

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
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month, day));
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
  const minutes = match[2];
  const suffix = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${suffix}`;
}

function formatReadableSchedule(dateStr, startTime, endTime) {
  const dateLabel = formatReadableDate(dateStr);
  const startLabel = formatTime12h(startTime);
  const endLabel = formatTime12h(endTime);
  if (startLabel && endLabel) return `${dateLabel} • ${startLabel} – ${endLabel}`;
  if (startLabel) return `${dateLabel} • ${startLabel}`;
  return dateLabel;
}

function normalizeSmtpPassword(host, rawPass) {
  const pass = String(rawPass || "").trim();
  if (
    host.toLowerCase().includes("gmail") &&
    /^[a-z0-9]{4}(?:\s+[a-z0-9]{4}){3}$/i.test(pass)
  ) {
    return pass.replace(/\s+/g, "");
  }
  return pass;
}

function resolveSenderAddress({ host, user }) {
  const configuredFrom = String(process.env.EMAIL_FROM || "").trim();
  const isRealHost = Boolean(host) && !host.includes("ethereal.email");

  if (
    isRealHost &&
    user &&
    (!configuredFrom ||
      configuredFrom.includes("ethereal.email") ||
      configuredFrom.includes(".local"))
  ) {
    return `"EventCraft" <${user}>`;
  }

  return configuredFrom || (user ? `"EventCraft" <${user}>` : '"EventCraft" <noreply@eventcraft.local>');
}

function createEmailTransporter() {
  if (process.env.EMAIL_TRANSPORT === "json") {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      host: "json",
      user: "",
    };
  }

  const host = String(process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = normalizeSmtpPassword(host, process.env.SMTP_PASS);

  if (host && user && pass && !user.startsWith("your_")) {
    return {
      transporter: nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
      host,
      user,
    };
  }

  return {
    transporter: nodemailer.createTransport({ jsonTransport: true }),
    host: "json",
    user: "",
  };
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
  const safeParticipant = escapeHtml(participantName || "Attendee");
  const safeEventName = escapeHtml(event?.name || "Event");
  const safeRegId = escapeHtml(registrationId);
  const safeTicketName = escapeHtml(ticketCategoryName || "General Admission");
  const scheduleDisplay = formatReadableSchedule(event?.date, event?.startTime, event?.endTime);
  const safeDate = escapeHtml(scheduleDisplay);
  const locationText =
    event?.mode === "online"
      ? event?.meetingLink || "Online Event"
      : event?.venue || "Venue TBA";
  const safeLocation = escapeHtml(locationText);
  const safeTicketUrl = sanitizeHttpHref(ticketUrl);
  const safeEventUrl = sanitizeHttpHref(eventUrl);

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Registration Confirmed: ${safeEventName}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#F5F5F0; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color:#221D19;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5F5F0; padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px; background-color:#FFFFFF; border:1px solid #E2E0D8; border-radius:14px; overflow:hidden;">
            <tr>
              <td style="height:4px; background-color:#D64218; font-size:0; line-height:0;">&nbsp;</td>
            </tr>
            <tr>
              <td style="padding:26px 24px 22px;">
                <p style="margin:0 0 8px; font-size:11px; font-weight:700; color:#D64218; letter-spacing:0.08em; text-transform:uppercase;">
                  EventCraft Entry Pass
                </p>
                <h1 style="margin:0 0 10px; font-size:21px; line-height:1.28; font-weight:700; color:#221D19;">
                  You're registered for ${safeEventName}
                </h1>
                <p style="margin:0 0 18px; font-size:14px; line-height:1.6; color:#625C55;">
                  Hi ${safeParticipant}, your complimentary seat is confirmed. Present your Registration ID or scan the QR pass below at check-in.
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F6F1; border:1px solid #E2E0D8; border-radius:10px; margin-bottom:18px;">
                  <tr>
                    <td style="padding:14px 16px;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td style="padding:6px 12px 6px 0; font-size:13px; line-height:1.5; color:#625C55; white-space:nowrap; vertical-align:top; width:112px;">
                            Registration ID
                          </td>
                          <td style="padding:6px 0; font-size:13px; line-height:1.5; color:#221D19; vertical-align:top;">
                            <span style="display:inline-block; font-family:Consolas, 'Courier New', monospace; font-weight:700; background-color:#FFFFFF; border:1px solid #D6D3C9; border-radius:6px; padding:2px 8px; color:#221D19;">${safeRegId}</span>
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:6px 12px 6px 0; font-size:13px; line-height:1.5; color:#625C55; white-space:nowrap; vertical-align:top;">
                            Ticket Tier
                          </td>
                          <td style="padding:6px 0; font-size:13px; line-height:1.5; font-weight:600; color:#221D19; vertical-align:top;">
                            ${safeTicketName} (Free)
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:6px 12px 6px 0; font-size:13px; line-height:1.5; color:#625C55; white-space:nowrap; vertical-align:top;">
                            Schedule
                          </td>
                          <td style="padding:6px 0; font-size:13px; line-height:1.5; color:#221D19; vertical-align:top;">
                            ${safeDate}
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:6px 12px 0 0; font-size:13px; line-height:1.5; color:#625C55; white-space:nowrap; vertical-align:top;">
                            Venue / Access
                          </td>
                          <td style="padding:6px 0 0; font-size:13px; line-height:1.5; color:#221D19; word-break:break-word; vertical-align:top;">
                            ${safeLocation}
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                ${
                  hasQrAttachment
                    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px dashed #CBC7BD; border-radius:10px; background-color:#FFFFFF; margin-bottom:18px;">
                         <tr>
                           <td align="center" style="padding:18px 14px;">
                             <img src="cid:eventcraft-ticket-qr" alt="Event Entry QR Code" width="168" height="168" style="display:block; margin:0 auto 10px; border-radius:8px; border:1px solid #E2E0D8;" />
                             <p style="margin:0; font-size:12px; line-height:1.45; color:#625C55;">
                               Scan QR at check-in to open your verified live ticket pass
                             </p>
                           </td>
                         </tr>
                       </table>`
                    : ""
                }

                ${
                  safeTicketUrl || safeEventUrl
                    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:18px;">
                         <tr>
                           <td align="center">
                             ${
                               safeTicketUrl
                                 ? `<a href="${escapeHtml(safeTicketUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#D64218; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:600; padding:10px 18px; border-radius:8px; margin:4px;">
                                      Open Digital Ticket
                                    </a>`
                                 : ""
                             }
                             ${
                               safeEventUrl
                                 ? `<a href="${escapeHtml(safeEventUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block; background-color:#FFFFFF; color:#221D19; border:1px solid #D6D3C9; text-decoration:none; font-size:13px; font-weight:600; padding:10px 18px; border-radius:8px; margin:4px;">
                                      Visit Event Website
                                    </a>`
                                 : ""
                             }
                           </td>
                         </tr>
                       </table>`
                    : ""
                }

                <p style="margin:0; padding-top:14px; border-top:1px solid #ECEAE2; font-size:12px; line-height:1.5; color:#7A736A; text-align:center;">
                  Sent securely by EventCraft. Do not reply directly to this automated message.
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
    `Registration Confirmed: ${event?.name || "Event"}`,
    `Attendee: ${participantName || "Attendee"}`,
    `Registration ID: ${registrationId}`,
    `Ticket Category: ${ticketCategoryName || "General Admission"} (Free)`,
    `Date & Time: ${scheduleDisplay}`,
    `Location / Access: ${locationText}`,
    ...(safeTicketUrl ? [`Digital Ticket Pass: ${safeTicketUrl}`] : []),
    ...(safeEventUrl ? [`Event Website: ${safeEventUrl}`] : []),
  ].join("\n");

  return {
    subject: `Registration Confirmed: ${event?.name || "EventCraft Pass"} (${registrationId})`,
    html,
    text,
  };
}

async function sendRegistrationConfirmationEmail({
  to,
  participantName,
  event,
  registrationId,
  ticketCategoryName,
  ticketUrl,
  eventUrl,
  qrPngBuffer,
}) {
  const { transporter, host, user } = createEmailTransporter();
  const from = resolveSenderAddress({ host, user });
  const { subject, html, text } = buildConfirmationEmailContent({
    participantName,
    event,
    registrationId,
    ticketCategoryName,
    ticketUrl,
    eventUrl,
    hasQrAttachment: Boolean(qrPngBuffer),
  });

  const mailOptions = {
    from,
    to,
    subject,
    text,
    html,
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(qrPngBuffer
      ? {
          attachments: [
            {
              filename: `${registrationId}-qr.png`,
              content: qrPngBuffer,
              contentType: "image/png",
              contentDisposition: "inline",
              cid: "eventcraft-ticket-qr",
            },
          ],
        }
      : {}),
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    const previewUrl = nodemailer.getTestMessageUrl(info) || "";
    return { sent: true, messageId: info.messageId || "", previewUrl };
  } catch (err) {
    console.warn(`[EventCraft Mail] Delivery failed (${host}): ${err?.message || "Unknown SMTP error"}`);
    return {
      sent: false,
      messageId: "",
      previewUrl: "",
      error: err?.message || "SMTP delivery failed",
    };
  }
}

module.exports = {
  buildConfirmationEmailContent,
  escapeHtml,
  formatReadableSchedule,
  normalizeSmtpPassword,
  resolveSenderAddress,
  sanitizeHttpHref,
  sendRegistrationConfirmationEmail,
};
