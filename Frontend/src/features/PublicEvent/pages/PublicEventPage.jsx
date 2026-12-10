import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  CheckCircleIcon,
  DownloadIcon,
  TicketIcon,
} from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import Toast from "../../../components/Toast";
import { usePlatform } from "../../../context/platformContext";
import { useScrollProgress } from "../../../hooks/useMotion";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { useAuth } from "../../Auth/hooks/useAuth";
import DynamicFormRenderer from "../../FormBuilder/components/DynamicFormRenderer";
import { validateDynamicAnswers } from "../../FormBuilder/utils/validateForm";
import LandingPageRenderer from "../../LandingBuilder/components/LandingPageRenderer";
import "../style/publicEvent.scss";

function DeterministicQrSvg({ code }) {
  // SVG QR matrix preview for UI stage (replaced with backend-generated QR code in Module 8)
  const cells = useMemo(() => {
    const size = 13;
    const grid = [];
    let seed = 0;
    for (let i = 0; i < code.length; i += 1) seed += code.charCodeAt(i) * (i + 1);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const corner =
          (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);
        const bit = corner || ((seed + r * 17 + c * 31) % 3 === 0);
        if (bit) grid.push({ r, c });
      }
    }
    return grid;
  }, [code]);

  return (
    <svg viewBox="0 0 130 130" width="112" height="112" style={{ background: "#ffffff", padding: 6, borderRadius: 8 }}>
      {cells.map((cell, i) => (
        <rect
          key={i}
          x={cell.c * 10}
          y={cell.r * 10}
          width="8.5"
          height="8.5"
          rx="1.5"
          fill="#221D19"
        />
      ))}
    </svg>
  );
}

export default function PublicEventPage() {
  const { slug } = useParams();
  const { organization } = useAuth();
  const { getEventById, registerParticipant, showToast } = usePlatform();
  const event = getEventById(slug);

  const [selectedTicketId, setSelectedTicketId] = useState(
    () => event?.ticketCategories?.find((t) => t.registeredCount < t.quantity)?.id || event?.ticketCategories?.[0]?.id || ""
  );
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [confirmation, setConfirmation] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showBackTop, setShowBackTop] = useState(false);

  useScrollProgress();

  useEffect(() => {
    const onScroll = () => setShowBackTop(window.scrollY > 420);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!event) {
    return (
      <div className="public-page-shell">
        <div className="public-main">
          <div className="card empty-state">
            <h2>Event Not Found</h2>
            <p>This event link may be invalid or unpublished.</p>
            <Link to="/" className="btn btn--primary btn--sm">
              Back to Workspace
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalClaimed = event.ticketCategories.reduce((s, t) => s + t.registeredCount, 0);
  const eventRemaining = Math.max(0, event.maxCapacity - totalClaimed);
  const endPassed = event.registrationEndDate && new Date(event.registrationEndDate) < new Date();
  const isClosed =
    event.status === "closed" ||
    event.status === "cancelled" ||
    eventRemaining === 0 ||
    endPassed;

  const handleRegisterSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;
    const errs = validateDynamicAnswers(event.formFields, answers);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const result = registerParticipant({
        slug: event.slug,
        ticketCategoryId: selectedTicketId,
        answers,
      });
      setConfirmation(result);
      showToast("Registration confirmed! Confirmation email queued.");
    } catch (err) {
      showToast(err.message, "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="public-page-shell">
      <header className="public-topbar">
        <Link to="/" className="public-topbar__brand">
          <img src="/favicon.svg" alt="EventCraft" />
          <span>EventCraft</span>
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          {organization ? (
            <Link to={`/events/${event.id}/manage`} className="btn btn--secondary btn--sm">
              Manage Event
            </Link>
          ) : (
            <Link to="/login" className="btn btn--secondary btn--sm">
              Organizer Sign In
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="public-main">
        {confirmation ? (
          <section className="card confirmation-card anim-scale">
            <div style={{ color: "var(--status-success-text)", width: 48, height: 48 }}>
              <CheckCircleIcon />
            </div>
            <h1>Registration Confirmed</h1>
            <p style={{ color: "var(--text-secondary)", maxWidth: 480 }}>
              A confirmation email has been dispatched to{" "}
              <strong>{confirmation.record.participantEmail}</strong>. Present your Registration
              ID or QR pass at check-in.
            </p>

            <div className="confirmation-card__pass">
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <span className="badge badge--published" style={{ alignSelf: "flex-start" }}>
                  Confirmed Pass
                </span>
                <strong style={{ fontSize: "1.08rem" }}>{confirmation.event.name}</strong>
                <span style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  {formatEventDate(confirmation.event.date, { short: true })} &bull;{" "}
                  {formatTimeRange(confirmation.event.startTime, confirmation.event.endTime)}
                </span>
                <div className="mono" style={{ fontSize: "0.92rem", marginTop: "0.35rem" }}>
                  ID: <strong>{confirmation.record.registrationId}</strong>
                </div>
                <span style={{ fontSize: "0.84rem" }}>
                  Attendee: <strong>{confirmation.record.participantName}</strong> ({confirmation.ticket.name})
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <DeterministicQrSvg code={confirmation.record.registrationId} />
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" className="btn btn--primary" onClick={() => window.print()}>
                <DownloadIcon />
                <span>Print / Save QR Ticket</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  setConfirmation(null);
                  setAnswers({});
                }}
              >
                Back to Event Page
              </button>
            </div>
          </section>
        ) : (
          <LandingPageRenderer event={event}>
            <section id="public-registration-section" className="public-reg-box">
              <div className="public-reg-box__head">
                <div className="public-reg-box__title-group">
                  <span className="public-reg-box__icon" aria-hidden="true">
                    <TicketIcon />
                  </span>
                  <div>
                    <h2>Complimentary Registration</h2>
                    <p>
                      Choose your preferred ticket category and complete the attendee details below.
                    </p>
                  </div>
                </div>
                <div className={`public-reg-seats-pill ${isClosed ? "is-closed" : ""}`}>
                  {!isClosed && <span className="live-pulse-dot" aria-hidden="true" />}
                  <span>
                    {isClosed ? "Registrations Closed" : `${eventRemaining} total seats left`}
                  </span>
                </div>
              </div>

              {isClosed ? (
                <div className="empty-state" style={{ padding: "1.5rem" }}>
                  <h3>Registration is currently closed</h3>
                  <p>
                    {eventRemaining === 0
                      ? "All available seats for this event have been claimed."
                      : "Registrations have been closed by the organizer, or the closing deadline has passed."}
                  </p>
                </div>
              ) : (
                <div className="public-reg-box__grid">
                  <div className="public-reg-tiers">
                    <div className="public-reg-step-label">
                      <span className="step-num">1</span>
                      <strong>Choose Ticket Category (Free)</strong>
                    </div>
                    {event.ticketCategories.map((tkt) => {
                      const left = Math.max(0, tkt.quantity - tkt.registeredCount);
                      const soldOut = left === 0;
                      const isSelected = selectedTicketId === tkt.id;
                      const availPct = tkt.quantity
                        ? Math.min(100, Math.round((left / tkt.quantity) * 100))
                        : 0;
                      const isLow = !soldOut && left < 15;

                      return (
                        <button
                          key={tkt.id}
                          type="button"
                          disabled={soldOut}
                          aria-pressed={isSelected}
                          className={`ticket-tier-option spotlight-card ${isSelected ? "is-selected" : ""}`}
                          onMouseMove={soldOut ? undefined : trackPointerSpotlight}
                          onClick={() => setSelectedTicketId(tkt.id)}
                        >
                          <div className="ticket-tier-option__top">
                            <div className="ticket-tier-option__title-wrap">
                              <span
                                className="ticket-tier-option__radio"
                                aria-hidden="true"
                              />
                              <strong>{tkt.name}</strong>
                              <span className="ticket-tier-option__free">FREE</span>
                            </div>
                            <span
                              className={`ticket-tier-option__stock badge ${
                                soldOut
                                  ? "badge--closed"
                                  : isLow
                                    ? "badge--warning"
                                    : "badge--teal"
                              }`}
                            >
                              {soldOut ? "Sold Out" : `${left} left`}
                            </span>
                          </div>

                          <p className="ticket-tier-option__desc">{tkt.description}</p>

                          <div className="ticket-tier-option__meter">
                            <div className="ticket-tier-option__bar">
                              <span
                                className={isLow ? "is-low" : ""}
                                style={{ width: `${availPct}%` }}
                              />
                            </div>
                            <span className="ticket-tier-option__meta">
                              {soldOut ? "Capacity full" : `${left} of ${tkt.quantity} remaining`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <form className="public-reg-form" onSubmit={handleRegisterSubmit} noValidate>
                    <div className="public-reg-step-label">
                      <span className="step-num">2</span>
                      <strong>Attendee Information</strong>
                    </div>
                    <DynamicFormRenderer
                      fields={event.formFields}
                      values={answers}
                      errors={errors}
                      onChange={(label, val) => {
                        setAnswers((p) => ({ ...p, [label]: val }));
                        setErrors((p) => ({ ...p, [label]: "" }));
                      }}
                    />
                    <button
                      type="submit"
                      className="btn btn--primary btn--lg btn--full"
                      disabled={submitting}
                      style={{ marginTop: "1.25rem" }}
                    >
                      <span>{submitting ? "Securing Pass..." : "Complete Free Registration"}</span>
                      <ArrowRightIcon />
                    </button>
                  </form>
                </div>
              )}
            </section>
          </LandingPageRenderer>
        )}
      </main>

      {showBackTop && (
        <button
          type="button"
          className="btn btn--secondary btn--sm public-back-top anim-scale"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll back to top"
        >
          <ArrowUpIcon />
          <span>Top</span>
        </button>
      )}

      <Toast />
    </div>
  );
}
