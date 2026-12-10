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

function createEmailTransporter() {
  if (process.env.EMAIL_TRANSPORT === "json") {
    return nodemailer.createTransport({ jsonTransport: true });
  }

  const host = String(process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || "").trim();

  if (host && user && pass && !user.startsWith("your_")) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 5000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  }

  return nodemailer.createTransport({ jsonTransport: true });
}

async function sendRegistrationConfirmationEmail({
  to,
  participantName,
  event,
  registrationId,
  ticketCategoryName,
  qrPngBuffer,
}) {
  const from = process.env.EMAIL_FROM || '"EventCraft" <noreply@eventcraft.local>';
  const transporter = createEmailTransporter();

  const safeParticipant = escapeHtml(participantName || "Attendee");
  const safeEventName = escapeHtml(event?.name || "Event");
  const safeRegId = escapeHtml(registrationId);
  const safeTicketName = escapeHtml(ticketCategoryName || "General Admission");
  const safeDate = escapeHtml(`${event?.date || ""} (${event?.startTime || ""} – ${event?.endTime || ""})`);
  const locationText =
    event?.mode === "online"
      ? event?.meetingLink || "Online Event"
      : event?.venue || "Venue TBA";
  const safeLocation = escapeHtml(locationText);

  const html = `
    <div style="font-family: 'Inter', Arial, sans-serif; background:#F5F5F0; padding:24px; color:#221D19;">
      <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E0D8; border-radius:14px; padding:24px;">
        <p style="margin:0 0 8px; font-size:12px; font-weight:700; color:#D64218; letter-spacing:0.06em; text-transform:uppercase;">
          EventCraft Entry Pass
        </p>
        <h1 style="margin:0 0 10px; font-size:22px; color:#221D19;">
          You're registered for ${safeEventName}
        </h1>
        <p style="margin:0 0 18px; font-size:14px; line-height:1.55; color:#625C55;">
          Hi ${safeParticipant}, your complimentary seat has been confirmed. Present the Registration ID or QR pass below at check-in.
        </p>
        <div style="background:#EFEFE8; border-radius:10px; padding:16px; margin-bottom:18px;">
          <p style="margin:0 0 6px; font-size:13px;"><strong>Registration ID:</strong> <code>${safeRegId}</code></p>
          <p style="margin:0 0 6px; font-size:13px;"><strong>Ticket Category:</strong> ${safeTicketName} (Free)</p>
          <p style="margin:0 0 6px; font-size:13px;"><strong>Schedule:</strong> ${safeDate}</p>
          <p style="margin:0; font-size:13px;"><strong>Location / Access:</strong> ${safeLocation}</p>
        </div>
        ${
          qrPngBuffer
            ? `<div style="text-align:center; padding:8px 0;">
                 <img src="cid:eventcraft-ticket-qr" alt="Event Entry QR Code" width="170" height="170" style="border-radius:8px; border:1px solid #E2E0D8;" />
               </div>`
            : ""
        }
        <p style="margin:14px 0 0; font-size:12px; color:#625C55;">
          Sent securely by EventCraft. Do not reply directly to this automated message.
        </p>
      </div>
    </div>
  `;

  const text = [
    `Registration Confirmed: ${event?.name || "Event"}`,
    `Attendee: ${participantName || "Attendee"}`,
    `Registration ID: ${registrationId}`,
    `Ticket Category: ${ticketCategoryName} (Free)`,
    `Date & Time: ${event?.date || ""} (${event?.startTime || ""} - ${event?.endTime || ""})`,
    `Location / Access: ${locationText}`,
  ].join("\n");

  const mailOptions = {
    from,
    to,
    subject: `Registration Confirmed: ${event?.name || "EventCraft Pass"} (${registrationId})`,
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
    return {
      sent: false,
      messageId: "",
      previewUrl: "",
      error: err?.message || "SMTP delivery failed",
    };
  }
}

module.exports = { escapeHtml, sendRegistrationConfirmationEmail };
