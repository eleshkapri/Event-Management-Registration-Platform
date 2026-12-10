const QRCode = require("qrcode");

/**
 * Generates both a Base64 PNG Data URL (for browser confirmation display/download)
 * and a raw PNG Buffer (for safe inline email CID embedding).
 */
async function generateTicketQrAssets({ registrationId, eventSlug }) {
  const qrPayload = JSON.stringify({
    platform: "EventCraft",
    registrationId,
    event: eventSlug,
  });

  const options = {
    type: "png",
    width: 240,
    margin: 2,
    color: {
      dark: "#221D19",
      light: "#FFFFFF",
    },
  };

  const [qrDataUrl, qrPngBuffer] = await Promise.all([
    QRCode.toDataURL(qrPayload, options),
    QRCode.toBuffer(qrPayload, options),
  ]);

  return { qrDataUrl, qrPngBuffer };
}

module.exports = { generateTicketQrAssets };
