import { useState } from "react";
import { Link } from "react-router";
import {
  CheckCircleIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
} from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { isSafeHttpUrl, sanitizeSlug } from "../../../utils/security";

const QR_MODES = [
  { id: "ticket", label: "Digital Ticket", hint: "Redirects scanner directly to this live pass" },
  { id: "website", label: "Event Website", hint: "Redirects scanner to the public event page" },
  { id: "notepad", label: "Notepad Details", hint: "Stores formatted ticket details cleanly for Notepad" },
];

export default function RegistrationConfirmation({
  confirmation,
  onBackToEvent,
  standaloneTicketView = false,
}) {
  const { showToast } = usePlatform();
  const [qrMode, setQrMode] = useState("ticket");

  const {
    registrationId,
    participantName,
    participantEmail,
    participantEmailHint,
    ticketCategoryName,
    ticketUrl,
    eventUrl,
    notepadSummary,
    qrDataUrl,
    eventQrDataUrl,
    notepadQrDataUrl,
    emailSent,
    emailPreviewUrl,
    event,
  } = confirmation;

  const hasSafePreview = emailPreviewUrl && isSafeHttpUrl(emailPreviewUrl);
  const contactDisplay = participantEmail || participantEmailHint || "";

  const activeQrRaw =
    qrMode === "website"
      ? eventQrDataUrl || qrDataUrl
      : qrMode === "notepad"
        ? notepadQrDataUrl || qrDataUrl
        : qrDataUrl;

  const safeQrSrc =
    typeof activeQrRaw === "string" && activeQrRaw.startsWith("data:image/png;base64,")
      ? activeQrRaw
      : "";

  const activeModeInfo = QR_MODES.find((m) => m.id === qrMode) || QR_MODES[0];

  const downloadNotepadTxt = () => {
    const content =
      notepadSummary ||
      [
        `EventCraft Digital Ticket`,
        `Registration ID: ${registrationId}`,
        `Event: ${event?.name || ""}`,
        `Ticket: ${ticketCategoryName}`,
        `Attendee: ${participantName}`,
        `Date: ${event?.date || ""} (${event?.startTime || ""} - ${event?.endTime || ""})`,
        `Venue / Link: ${event?.mode === "online" ? event?.meetingLink : event?.venue}`,
      ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sanitizeSlug(event?.slug || "event", "ticket")}-${registrationId}-details.txt`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Saved ticket details as a Notepad (.txt) file.");
  };

  const copyTicketLink = async () => {
    const target = ticketUrl || `${window.location.origin}/ticket/${registrationId}`;
    try {
      await navigator.clipboard.writeText(target);
      showToast("Ticket verification link copied.");
    } catch {
      showToast("Could not access clipboard.", "danger");
    }
  };

  return (
    <section className="card confirmation-card anim-scale">
      <div style={{ color: "var(--status-success-text)", width: 48, height: 48 }}>
        <CheckCircleIcon />
      </div>
      <h1>{standaloneTicketView ? "Verified Entry Pass" : "Registration Confirmed"}</h1>
      <p style={{ color: "var(--text-secondary)", maxWidth: 520 }}>
        {standaloneTicketView ? (
          <>
            Confirmed free pass{contactDisplay ? ` for ${contactDisplay}` : ""}. Show this QR or
            Registration ID at check-in.
          </>
        ) : emailSent ? (
          <>
            A confirmation pass has been emailed to <strong>{contactDisplay}</strong>.
          </>
        ) : (
          <>
            Your seat is confirmed{contactDisplay ? <> for <strong>{contactDisplay}</strong></> : ""}.
          </>
        )}{" "}
        Choose below whether your QR opens the live ticket, the event website, or Notepad text.
      </p>

      {/* QR Scan Action Switcher */}
      <div className="qr-mode-switcher" role="group" aria-label="Choose QR scan action">
        {QR_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className={`qr-mode-btn ${qrMode === mode.id ? "is-active" : ""}`}
            onClick={() => setQrMode(mode.id)}
          >
            {mode.label}
          </button>
        ))}
      </div>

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
          <span className="qr-mode-caption">{activeModeInfo.hint}</span>
        </div>

        <div className="confirmation-qr-wrap">
          {safeQrSrc && (
            <img
              src={safeQrSrc}
              alt={`QR Code (${activeModeInfo.label}) for ${registrationId}`}
              className="confirmation-qr-img"
            />
          )}
          <span className="qr-mode-tag">{activeModeInfo.label} QR</span>
        </div>
      </div>

      <div className="confirmation-actions">
        {!standaloneTicketView && (
          <Link to={`/ticket/${registrationId}`} className="btn btn--teal">
            <ExternalLinkIcon />
            <span>Open Digital Ticket</span>
          </Link>
        )}
        <Link
          to={event?.slug ? `/event/${event.slug}` : eventUrl || "/"}
          className="btn btn--secondary"
        >
          <ExternalLinkIcon />
          <span>Visit Event Website</span>
        </Link>
        <button type="button" className="btn btn--secondary" onClick={downloadNotepadTxt}>
          <DownloadIcon />
          <span>Save Details (.txt Notepad)</span>
        </button>
        {safeQrSrc && (
          <a
            href={safeQrSrc}
            download={`${sanitizeSlug(event?.slug || "event", "ticket")}-${registrationId}-${qrMode}.png`}
            className="btn btn--primary"
          >
            <DownloadIcon />
            <span>Download QR (PNG)</span>
          </a>
        )}
        <button type="button" className="btn btn--secondary" onClick={copyTicketLink}>
          <CopyIcon />
          <span>Copy Ticket URL</span>
        </button>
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
        {onBackToEvent && (
          <button type="button" className="btn btn--ghost" onClick={onBackToEvent}>
            Back to Event Page
          </button>
        )}
      </div>
    </section>
  );
}
