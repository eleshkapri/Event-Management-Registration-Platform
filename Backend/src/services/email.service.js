const nodemailer = require("nodemailer");
const {
  buildConfirmationEmailContent,
  escapeHtml,
  formatReadableSchedule,
  getConfirmationEmailHtml,
  sanitizeHttpHref,
} = require("../templates/email.templates");

function isConfiguredSecret(value) {
  const clean = String(value || "").trim();
  if (!clean) return false;
  return !/^(your_|replace_|example|<)/i.test(clean);
}

function getOAuth2Credentials() {
  const user = String(process.env.EMAIL_USER || process.env.GOOGLE_USER || "").trim();
  const clientId = String(process.env.CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(
    process.env.CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || ""
  ).trim();
  const refreshToken = String(
    process.env.REFRESH_TOKEN || process.env.GOOGLE_REFRESH_TOKEN || ""
  ).trim();

  const ready =
    isConfiguredSecret(user) &&
    isConfiguredSecret(clientId) &&
    isConfiguredSecret(clientSecret) &&
    isConfiguredSecret(refreshToken);

  return { ready, user, clientId, clientSecret, refreshToken };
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

function resolveSenderAddress({ mode, host, user }) {
  const configuredFrom = String(process.env.EMAIL_FROM || "").trim();

  if (mode === "gmail-oauth2" && user) {
    if (
      !configuredFrom ||
      configuredFrom.includes("ethereal.email") ||
      configuredFrom.includes(".local") ||
      !configuredFrom.includes("@")
    ) {
      return `"EventCraft" <${user}>`;
    }
    const parsedMatch = configuredFrom.match(/^(?:"?([^"<]+)"?\s*)?<([^<>@\s]+@[^<>@\s]+)>$/);
    if (parsedMatch) {
      const displayName = (parsedMatch[1] || "EventCraft").trim().replace(/"/g, "");
      const configuredEmail = parsedMatch[2].trim().toLowerCase();
      return `"${displayName || "EventCraft"}" <${
        configuredEmail === user.toLowerCase() ? user : configuredEmail
      }>`;
    }
    return configuredFrom.includes("<") ? configuredFrom : `"EventCraft" <${user}>`;
  }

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

let cachedTransportKey = "";
let cachedTransportEntry = null;

function createEmailTransporter() {
  if (process.env.EMAIL_TRANSPORT === "json") {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      mode: "json",
      host: "json",
      user: "",
    };
  }

  const oauth = getOAuth2Credentials();
  if (oauth.ready) {
    const key = `oauth2:${oauth.user}:${oauth.clientId}:${oauth.clientSecret}:${oauth.refreshToken}`;
    if (cachedTransportEntry && cachedTransportKey === key) {
      return cachedTransportEntry;
    }
    cachedTransportKey = key;
    cachedTransportEntry = {
      transporter: nodemailer.createTransport({
        service: "gmail",
        auth: {
          type: "OAuth2",
          user: oauth.user,
          clientId: oauth.clientId,
          clientSecret: oauth.clientSecret,
          refreshToken: oauth.refreshToken,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
      mode: "gmail-oauth2",
      host: "gmail",
      user: oauth.user,
    };
    return cachedTransportEntry;
  }

  const host = String(process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = normalizeSmtpPassword(host, process.env.SMTP_PASS);

  if (isConfiguredSecret(host) && isConfiguredSecret(user) && isConfiguredSecret(pass)) {
    const key = `smtp:${host}:${port}:${user}:${pass}`;
    if (cachedTransportEntry && cachedTransportKey === key) {
      return cachedTransportEntry;
    }
    cachedTransportKey = key;
    cachedTransportEntry = {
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
      mode: host.includes("ethereal.email") ? "smtp-sandbox" : "smtp",
      host,
      user,
    };
    return cachedTransportEntry;
  }

  return {
    transporter: nodemailer.createTransport({ jsonTransport: true }),
    mode: "json",
    host: "json",
    user: "",
  };
}

function verifyEmailTransport() {
  if (process.env.EMAIL_TRANSPORT === "json") return;

  const { transporter, mode, host } = createEmailTransporter();
  if (mode === "json") {
    const rawUser = String(process.env.GOOGLE_USER || process.env.EMAIL_USER || "").trim();
    const rawClientId = String(process.env.CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "").trim();
    const rawClientSecret = String(
      process.env.CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || ""
    ).trim();
    const rawRefreshToken = String(
      process.env.REFRESH_TOKEN || process.env.GOOGLE_REFRESH_TOKEN || ""
    ).trim();

    if (
      isConfiguredSecret(rawClientId) ||
      isConfiguredSecret(rawClientSecret) ||
      isConfiguredSecret(rawRefreshToken)
    ) {
      const issues = [];
      if (!isConfiguredSecret(rawUser)) issues.push("GOOGLE_USER");
      if (!isConfiguredSecret(rawClientId)) issues.push("GOOGLE_CLIENT_ID");
      if (!isConfiguredSecret(rawClientSecret)) issues.push("GOOGLE_CLIENT_SECRET");
      if (!isConfiguredSecret(rawRefreshToken)) issues.push("GOOGLE_REFRESH_TOKEN");
      console.warn(
        `[EventCraft Mail] Partial Gmail OAuth2 configuration in Backend/.env; still placeholder/missing: ${issues.join(", ")}. Running in JSON preview fallback until fixed.`
      );
    } else {
      console.info(
        "[EventCraft Mail] Mail credentials not set; running in JSON preview fallback (configure Gmail OAuth2 in Backend/.env for live delivery)."
      );
    }
    return;
  }

  transporter.verify((error) => {
    if (error) {
      console.error(`[EventCraft Mail] Error connecting to email server (${mode}/${host}):`, error.message);
    } else {
      console.log(`Email server is ready to send messages (${mode})`);
    }
  });
}

async function sendEmail({ to, subject, text, html, attachments = [] }) {
  const { transporter, mode, host, user } = createEmailTransporter();
  const from = resolveSenderAddress({ mode, host, user });

  const mailOptions = {
    from,
    to,
    subject,
    text,
    html,
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(attachments.length > 0 ? { attachments } : {}),
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    const previewUrl = nodemailer.getTestMessageUrl(info) || "";
    if (mode !== "json") {
      const accepted = Array.isArray(info.accepted) ? info.accepted.length : 0;
      const rejected = Array.isArray(info.rejected) ? info.rejected.length : 0;
      console.log(
        `[EventCraft Mail] Sent (${mode}) messageId=${info.messageId || "ok"} accepted=${accepted} rejected=${rejected} response=${info.response || "ok"}`
      );
      if (previewUrl) {
        console.log(`[EventCraft Mail] Preview URL: ${previewUrl}`);
      }
    }
    return { sent: true, mode, messageId: info.messageId || "", previewUrl };
  } catch (err) {
    console.warn(`[EventCraft Mail] Delivery failed (${mode}/${host}): ${err?.message || "Unknown error"}`);
    return {
      sent: false,
      mode,
      messageId: "",
      previewUrl: "",
      error: err?.message || "Mail delivery failed",
    };
  }
}

function isPublicRoutableHttpUrl(rawUrl) {
  const safe = sanitizeHttpHref(rawUrl);
  if (!safe) return false;
  try {
    const host = new URL(safe).hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]" ||
      host.startsWith("192.168.") ||
      host.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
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
  const emailableTicketUrl = isPublicRoutableHttpUrl(ticketUrl) ? ticketUrl : "";
  const emailableEventUrl = isPublicRoutableHttpUrl(eventUrl) ? eventUrl : "";

  const { subject, html, text } = buildConfirmationEmailContent({
    participantName,
    event,
    registrationId,
    ticketCategoryName,
    ticketUrl: emailableTicketUrl,
    eventUrl: emailableEventUrl,
    hasQrAttachment: Boolean(qrPngBuffer),
  });

  const attachments = qrPngBuffer
    ? [
        {
          filename: `${registrationId}-qr.png`,
          content: qrPngBuffer,
          contentType: "image/png",
          contentDisposition: "inline",
          cid: "eventcraft-ticket-qr",
        },
      ]
    : [];

  return sendEmail({ to, subject, text, html, attachments });
}

module.exports = {
  buildConfirmationEmailContent,
  createEmailTransporter,
  escapeHtml,
  formatReadableSchedule,
  getConfirmationEmailHtml,
  getOAuth2Credentials,
  isPublicRoutableHttpUrl,
  normalizeSmtpPassword,
  resolveSenderAddress,
  sanitizeHttpHref,
  sendEmail,
  sendRegistrationConfirmationEmail,
  verifyEmailTransport,
};
