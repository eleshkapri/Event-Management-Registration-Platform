const crypto = require("crypto");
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

function unwrapOuterQuotes(value) {
  let clean = String(value || "").replace(/[\r\n]+/g, " ").trim();
  while (
    clean.length >= 2 &&
    ((clean.startsWith('"') && clean.endsWith('"')) ||
      (clean.startsWith("'") && clean.endsWith("'")))
  ) {
    clean = clean.slice(1, -1).trim();
  }
  return clean;
}

function resolveSenderAddress({ mode, host, user }) {
  const configuredFrom = unwrapOuterQuotes(process.env.EMAIL_FROM || "");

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
let cachedOAuthTokenKey = "";
let cachedOAuthTokenEntry = null;

function toBase64Url(buffer) {
  return Buffer.from(buffer)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function wrapBase64Lines(base64Str, width = 76) {
  const lines = [];
  for (let i = 0; i < base64Str.length; i += width) {
    lines.push(base64Str.slice(i, i + width));
  }
  return lines.join("\r\n");
}

function encodeRfc2047Utf8(text) {
  const clean = String(text || "").replace(/[\r\n]+/g, " ").trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function formatFromHeader(rawFrom) {
  const clean = unwrapOuterQuotes(rawFrom);
  const parsed = clean.match(/^(?:"?([^"<]+)"?\s*)?<([^<>@\s]+@[^<>@\s]+)>$/);
  if (parsed) {
    const displayName = (parsed[1] || "EventCraft").trim().replace(/"/g, "");
    const emailAddr = parsed[2].trim();
    const safeName = /^[\x20-\x7E]*$/.test(displayName)
      ? `"${displayName}"`
      : encodeRfc2047Utf8(displayName);
    return `${safeName} <${emailAddr}>`;
  }
  return clean;
}

/**
 * Builds an RFC-2822 raw MIME message whose root uses multipart/related when inline CID images
 * are attached, so Gmail REST API (users.messages.send) resolves cid: references cleanly.
 */
function buildRawMimeMessage(mailOptions) {
  const attachments = Array.isArray(mailOptions.attachments) ? mailOptions.attachments : [];
  const altBoundary = `ec_alt_${crypto.randomBytes(10).toString("hex")}`;
  const relBoundary = `ec_rel_${crypto.randomBytes(10).toString("hex")}`;
  const fromHeader = formatFromHeader(mailOptions.from);
  const domainPart = (fromHeader.match(/@([^>\s]+)/)?.[1] || "gmail.com").toLowerCase();
  const msgId = `<${crypto.randomUUID()}@${domainPart}>`;

  const headers = [
    `From: ${fromHeader}`,
    `To: ${String(mailOptions.to || "").replace(/[\r\n]+/g, " ").trim()}`,
    `Subject: ${encodeRfc2047Utf8(mailOptions.subject || "")}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    "MIME-Version: 1.0",
  ];

  const altPart = [
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64Lines(Buffer.from(String(mailOptions.text || ""), "utf8").toString("base64")),
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64Lines(Buffer.from(String(mailOptions.html || ""), "utf8").toString("base64")),
    `--${altBoundary}--`,
  ].join("\r\n");

  if (attachments.length === 0) {
    return Buffer.from(
      [
        ...headers,
        `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
        "",
        altPart,
        "",
      ].join("\r\n"),
      "utf8"
    );
  }

  const inlineParts = attachments.map((att) => {
    const cleanFilename = String(att.filename || "pass-qr.png").replace(/["\r\n]/g, "");
    const cleanCid = String(att.cid || "eventcraft-ticket-qr").replace(/[<> \r\n]/g, "");
    const buf = Buffer.isBuffer(att.content)
      ? att.content
      : Buffer.from(String(att.content || ""), "utf8");

    return [
      `--${relBoundary}`,
      `Content-Type: ${att.contentType || "image/png"}; name="${cleanFilename}"`,
      `Content-Disposition: ${att.contentDisposition || "inline"}; filename="${cleanFilename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-ID: <${cleanCid}>`,
      `X-Attachment-Id: ${cleanCid}`,
      "",
      wrapBase64Lines(buf.toString("base64")),
    ].join("\r\n");
  });

  return Buffer.from(
    [
      ...headers,
      `Content-Type: multipart/related; boundary="${relBoundary}"`,
      "",
      `--${relBoundary}`,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      "",
      altPart,
      ...inlineParts,
      `--${relBoundary}--`,
      "",
    ].join("\r\n"),
    "utf8"
  );
}

async function fetchGmailAccessToken(oauth) {
  const tokenKey = `${oauth.user}:${oauth.clientId}:${oauth.clientSecret}:${oauth.refreshToken}`;
  const now = Date.now();
  if (
    cachedOAuthTokenEntry &&
    cachedOAuthTokenKey === tokenKey &&
    cachedOAuthTokenEntry.expiresAt > now + 30000
  ) {
    return cachedOAuthTokenEntry.accessToken;
  }

  const body = new URLSearchParams({
    client_id: oauth.clientId,
    client_secret: oauth.clientSecret,
    refresh_token: oauth.refreshToken,
    grant_type: "refresh_token",
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
      const reason = data.error_description || data.error || `HTTP ${res.status}`;
      throw new Error(`OAuth2 token exchange failed: ${reason}`);
    }
    const expiresInMs = Math.max(Number(data.expires_in) || 3500, 60) * 1000;
    cachedOAuthTokenKey = tokenKey;
    cachedOAuthTokenEntry = {
      accessToken: data.access_token,
      expiresAt: Date.now() + expiresInMs,
    };
    return data.access_token;
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaGmailHttpsApi(mailOptions, oauth) {
  const accessToken = await fetchGmailAccessToken(oauth);
  const rawBuffer = buildRawMimeMessage(mailOptions);
  const encodedRaw = toBase64Url(rawBuffer);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: encodedRaw }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        cachedOAuthTokenEntry = null;
      }
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      throw new Error(`Gmail REST API error (${res.status}): ${errMsg}`);
    }
    return {
      sent: true,
      mode: "gmail-rest",
      messageId: data.id || "",
      previewUrl: "",
    };
  } finally {
    clearTimeout(timer);
  }
}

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
        family: 4,
        auth: {
          type: "OAuth2",
          user: oauth.user,
          clientId: oauth.clientId,
          clientSecret: oauth.clientSecret,
          refreshToken: oauth.refreshToken,
        },
        connectionTimeout: 6000,
        greetingTimeout: 6000,
        socketTimeout: 8000,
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
        family: 4,
        auth: { user, pass },
        connectionTimeout: 6000,
        greetingTimeout: 6000,
        socketTimeout: 8000,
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

  if (mode === "gmail-oauth2") {
    const oauth = getOAuth2Credentials();
    if (oauth.ready) {
      fetchGmailAccessToken(oauth)
        .then(() => {
          console.log("[EventCraft Mail] Gmail OAuth2 HTTPS token verified (port 443 ready)");
        })
        .catch((err) => {
          console.warn(`[EventCraft Mail] Gmail OAuth2 token warning: ${err.message}`);
        });
    }
  }

  transporter.verify((error) => {
    if (error) {
      console.warn(`[EventCraft Mail] SMTP transport note (${mode}/${host}): ${error.message}`);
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

  if (mode === "gmail-oauth2") {
    const oauth = getOAuth2Credentials();
    if (oauth.ready) {
      try {
        const restResult = await sendViaGmailHttpsApi(mailOptions, oauth);
        console.log(`[EventCraft Mail] Sent (gmail-rest) id=${restResult.messageId || "ok"}`);
        return restResult;
      } catch (restErr) {
        console.warn(`[EventCraft Mail] ${restErr?.message || "Gmail REST failed"}; trying SMTP fallback...`);
      }
    }
  }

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
  fetchGmailAccessToken,
  formatReadableSchedule,
  getConfirmationEmailHtml,
  getOAuth2Credentials,
  isPublicRoutableHttpUrl,
  normalizeSmtpPassword,
  resolveSenderAddress,
  sanitizeHttpHref,
  sendEmail,
  sendRegistrationConfirmationEmail,
  sendViaGmailHttpsApi,
  verifyEmailTransport,
};
