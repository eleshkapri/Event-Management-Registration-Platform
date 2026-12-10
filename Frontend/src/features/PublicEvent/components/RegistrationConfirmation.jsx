import { CheckCircleIcon, DownloadIcon, ExternalLinkIcon } from "../../../components/Icons";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { isSafeHttpUrl, sanitizeSlug } from "../../../utils/security";

export default function RegistrationConfirmation({ confirmation, onBackToEvent }) {
  const {
    registrationId,
    participantName,
    participantEmail,
    ticketCategoryName,
    qrDataUrl,
    emailSent,
    emailPreviewUrl,
    event,
  } = confirmation;

  const hasSafePreview = emailPreviewUrl && isSafeHttpUrl(emailPreviewUrl);
  const safeQrSrc = typeof qrDataUrl === "string" && qrDataUrl.startsWith("data:image/png;base64,")
    ? qrDataUrl
    : "";

  return (
    <section className="card confirmation-card anim-scale">
      <div style={{ color: "var(--status-success-text)", width: 48, height: 48 }}>
        <CheckCircleIcon />
      </div>
      <h1>Registration Confirmed</h1>
      <p style={{ color: "var(--text-secondary)", maxWidth: 500 }}>
        {emailSent ? (
          <>
            A confirmation pass has been emailed to <strong>{participantEmail}</strong>.
          </>
        ) : (
          <>
            Your seat is confirmed for <strong>{participantEmail}</strong>.
          </>
        )}{" "}
        Present your Registration ID or QR pass at check-in.
      </p>

      <div className="confirmation-card__pass">
        <div style={{ display: "flex", flexDirection: "column", gap: "0.42rem" }}>
          <span className="badge badge--published" style={{ alignSelf: "flex-start" }}>
            Confirmed Free Pass
          </span>
          <strong style={{ fontSize: "1.08rem" }}>{event?.name}</strong>
          <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            {formatEventDate(event?.date, { short: true })} &bull;{" "}
            {formatTimeRange(event?.startTime, event?.endTime)}
          </span>
          <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
            {event?.mode === "online"
              ? `Online Link: ${event?.meetingLink || "Shared by host"}`
              : event?.venue || "Venue TBA"}
          </span>
          <div className="mono" style={{ fontSize: "0.92rem", marginTop: "0.3rem" }}>
            ID: <strong>{registrationId}</strong>
          </div>
          <span style={{ fontSize: "0.84rem" }}>
            Attendee: <strong>{participantName}</strong> ({ticketCategoryName})
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "center" }}>
          {safeQrSrc && (
            <img
              src={safeQrSrc}
              alt={`QR Pass for ${registrationId}`}
              className="confirmation-qr-img"
            />
          )}
        </div>
      </div>

      <div className="confirmation-actions">
        {safeQrSrc && (
          <a
            href={safeQrSrc}
            download={`${sanitizeSlug(event?.slug || "event", "ticket")}-${registrationId}.png`}
            className="btn btn--primary"
          >
            <DownloadIcon />
            <span>Download QR Ticket</span>
          </a>
        )}
        <button type="button" className="btn btn--secondary" onClick={() => window.print()}>
          <span>Print / Save PDF Pass</span>
        </button>
        {hasSafePreview && (
          <a
            href={emailPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--secondary"
          >
            <ExternalLinkIcon />
            <span>Open Email Preview</span>
          </a>
        )}
        <button type="button" className="btn btn--ghost" onClick={onBackToEvent}>
          Back to Event Page
        </button>
      </div>
    </section>
  );
}
