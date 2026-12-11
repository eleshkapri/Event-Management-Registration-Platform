import { useRef, useState } from "react";
import { Link } from "react-router";
import {
  CheckCircleIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
} from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { useModalAccessibility } from "../../../hooks/useMotion";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { isSafeHttpUrl, sanitizeSlug } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";

export default function RegistrationConfirmation({
  confirmation,
  onBackToEvent,
  standaloneTicketView = false,
}) {
  const { showToast } = usePlatform();
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const modalRef = useRef(null);
  useModalAccessibility(downloadModalOpen, () => setDownloadModalOpen(false), modalRef);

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
  const safeBaseName = `${sanitizeSlug(event?.slug || "event", "ticket")}-${registrationId}`;

  const safeTicketQr =
    typeof qrDataUrl === "string" && qrDataUrl.startsWith("data:image/png;base64,") ? qrDataUrl : "";
  const safeEventQr =
    typeof eventQrDataUrl === "string" && eventQrDataUrl.startsWith("data:image/png;base64,")
      ? eventQrDataUrl
      : safeTicketQr;
  const safeNotepadQr =
    typeof notepadQrDataUrl === "string" && notepadQrDataUrl.startsWith("data:image/png;base64,")
      ? notepadQrDataUrl
      : safeTicketQr;

  const triggerPngDownload = (dataUrl, suffix, label) => {
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${safeBaseName}-${suffix}.png`;
    link.click();
    showToast(`Downloaded ${label} QR.`);
    setDownloadModalOpen(false);
  };

  const downloadNotepadTxt = () => {
    const content =
      notepadSummary ||
      [
        "EventCraft Digital Ticket",
        `Registration ID: ${registrationId}`,
        `Event: ${event?.name || ""}`,
        `Ticket: ${ticketCategoryName}`,
        `Attendee: ${participantName}`,
        `Date: ${event?.date || ""} (${event?.startTime || ""} - ${event?.endTime || ""})`,
        `Venue / Link: ${
          event?.mode === "online"
            ? event?.meetingLink || "Online Event"
            : event?.mode === "hybrid"
              ? [event?.venue, event?.meetingLink].filter(Boolean).join(" | ") || "Hybrid Event"
              : event?.venue || "Venue TBA"
        }`,
      ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeBaseName}-details.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Saved ticket details for Notepad (.txt).");
    setDownloadModalOpen(false);
  };

  const copyTicketLink = async () => {
    const target = ticketUrl || `${window.location.origin}/ticket/${registrationId}`;
    try {
      await navigator.clipboard.writeText(target);
      showToast("Ticket pass URL copied.");
      setDownloadModalOpen(false);
    } catch {
      showToast("Could not access clipboard.", "danger");
    }
  };

  return (
    <>
      <section className="card confirmation-card anim-scale">
        <div style={{ color: "var(--status-success-text)", width: 46, height: 46 }}>
          <CheckCircleIcon />
        </div>

        <h1>{standaloneTicketView ? "Verified Entry Pass" : "Registration Confirmed"}</h1>

        <p style={{ color: "var(--text-secondary)", maxWidth: 500 }}>
          {standaloneTicketView ? (
            <>
              Confirmed pass{contactDisplay ? ` (${contactDisplay})` : ""}. Present this QR or
              Registration ID at event check-in.
            </>
          ) : emailSent && hasSafePreview ? (
            <>
              Your pass for <strong>{contactDisplay}</strong> was captured in the sandbox preview
              inbox (test mode).{" "}
              <a
                href={emailPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="confirmation-inline-link"
              >
                Open email preview &rarr;
              </a>
            </>
          ) : emailSent ? (
            <>
              A confirmation pass has been emailed to <strong>{contactDisplay}</strong>.
            </>
          ) : (
            <>
              Your seat is confirmed{contactDisplay ? <> for <strong>{contactDisplay}</strong></> : ""}.
            </>
          )}
        </p>

        <div
          className="confirmation-card__pass spotlight-card"
          onMouseMove={trackPointerSpotlight}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "0.42rem" }}>
            <span className="badge badge--published" style={{ alignSelf: "flex-start" }}>
              Confirmed Free Pass
            </span>
            <strong style={{ fontSize: "1.1rem" }}>{event?.name}</strong>
            <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              {formatEventDate(event?.date, { short: true })} &bull;{" "}
              {formatTimeRange(event?.startTime, event?.endTime)}
            </span>
            <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
              {event?.mode === "online"
                ? `Online Link: ${event?.meetingLink || "Shared by host"}`
                : event?.mode === "hybrid"
                  ? `${event?.venue || "Venue TBA"}${event?.meetingLink ? ` • Stream: ${event.meetingLink}` : " • Hybrid Stream"}`
                  : event?.venue || "Venue TBA"}
            </span>
            <div className="mono" style={{ fontSize: "0.92rem", marginTop: "0.3rem" }}>
              ID: <strong>{registrationId}</strong>
            </div>
            <span style={{ fontSize: "0.84rem" }}>
              Attendee: <strong>{participantName}</strong> ({ticketCategoryName})
            </span>
          </div>

          <div className="confirmation-qr-wrap">
            {safeTicketQr && (
              <img
                src={safeTicketQr}
                alt={`Digital Ticket QR for ${registrationId}`}
                className="confirmation-qr-img"
              />
            )}
            <span className="confirmation-qr-note">Scan for live pass</span>
          </div>
        </div>

        <div className="confirmation-actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setDownloadModalOpen(true)}
          >
            <DownloadIcon />
            <span>Download Ticket</span>
          </button>

          {onBackToEvent ? (
            <button type="button" className="btn btn--secondary" onClick={onBackToEvent}>
              Back to Event Page
            </button>
          ) : (
            <Link
              to={event?.slug ? `/event/${event.slug}` : eventUrl || "/"}
              className="btn btn--secondary"
            >
              <ExternalLinkIcon />
              <span>Visit Event Website</span>
            </Link>
          )}
        </div>
      </section>

      {downloadModalOpen && (
        <div
          className="download-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Choose how to save your ticket"
          onClick={() => setDownloadModalOpen(false)}
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            className="card download-modal anim-scale"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="download-modal__head">
              <div>
                <h2>Save or Share Your Ticket</h2>
                <p>Select how you would like to store or scan pass <strong>{registrationId}</strong>.</p>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setDownloadModalOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="download-options-list">
              <div className="download-option-row spotlight-card" onMouseMove={trackPointerSpotlight}>
                <div className="download-option-row__copy">
                  <strong>Digital Ticket Pass QR (PNG)</strong>
                  <span>
                    Best for check-in. Scanning this QR opens your verified live pass page (
                    <code>{ticketUrl || `/ticket/${registrationId}`}</code>) in any browser on your
                    network.
                  </span>
                </div>
                <div className="download-option-row__btns">
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => triggerPngDownload(safeTicketQr, "ticket-qr", "Digital Ticket")}
                  >
                    Download PNG
                  </button>
                  {!standaloneTicketView && (
                    <Link
                      to={`/ticket/${registrationId}`}
                      className="btn btn--secondary btn--sm"
                      onClick={() => setDownloadModalOpen(false)}
                    >
                      Open Pass
                    </Link>
                  )}
                </div>
              </div>

              <div className="download-option-row spotlight-card" onMouseMove={trackPointerSpotlight}>
                <div className="download-option-row__copy">
                  <strong>Event Website QR (PNG)</strong>
                  <span>
                    Redirects anyone scanning the QR directly to the official public event website (
                    <code>/event/{event?.slug}</code>) for venue and schedule updates.
                  </span>
                </div>
                <div className="download-option-row__btns">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => triggerPngDownload(safeEventQr, "website-qr", "Event Website")}
                  >
                    Download PNG
                  </button>
                  <Link
                    to={event?.slug ? `/event/${event.slug}` : "/"}
                    className="btn btn--ghost btn--sm"
                    onClick={() => setDownloadModalOpen(false)}
                  >
                    Open Site
                  </Link>
                </div>
              </div>

              <div className="download-option-row spotlight-card" onMouseMove={trackPointerSpotlight}>
                <div className="download-option-row__copy">
                  <strong>Save Ticket Details for Notepad (.txt &amp; Text QR)</strong>
                  <span>
                    Downloads a clean plain-text file (ID, date, venue, attendee, and direct links)
                    that opens neatly in Notepad, or saves an offline plain-text QR.
                  </span>
                </div>
                <div className="download-option-row__btns">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={downloadNotepadTxt}
                  >
                    Save .txt File
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => triggerPngDownload(safeNotepadQr, "notepad-qr", "Offline Notepad")}
                  >
                    Text QR
                  </button>
                </div>
              </div>

              <div className="download-option-row spotlight-card" onMouseMove={trackPointerSpotlight}>
                <div className="download-option-row__copy">
                  <strong>Printable Voucher or Ticket URL</strong>
                  <span>
                    Save a clean single-page PDF voucher via print dialog, or copy the direct pass URL
                    to share quickly.
                  </span>
                </div>
                <div className="download-option-row__btns">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setDownloadModalOpen(false);
                      setTimeout(() => window.print(), 80);
                    }}
                  >
                    Print / PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={copyTicketLink}
                  >
                    <CopyIcon size={14} /> Copy URL
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
