import { useEffect, useRef, useState } from "react";

function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const syncVisibility = () => {
      rafId = 0;
      const shouldShow = window.scrollY > 420;
      setVisible((prev) => (prev === shouldShow ? prev : shouldShow));
    };
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(syncVisibility);
    };
    syncVisibility();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      className="btn btn--secondary btn--sm public-back-top anim-scale"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll back to top"
    >
      <ArrowUpIcon />
      <span>Top</span>
    </button>
  );
}
import { Link, useParams } from "react-router";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  TicketIcon,
} from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import Toast from "../../../components/Toast";
import { usePlatform } from "../../../context/platformContext";
import { useScrollProgress } from "../../../hooks/useMotion";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { useAuth } from "../../Auth/hooks/useAuth";
import DynamicFormRenderer from "../../FormBuilder/components/DynamicFormRenderer";
import { validateDynamicAnswers } from "../../FormBuilder/utils/validateForm";
import LandingPageRenderer from "../../LandingBuilder/components/LandingPageRenderer";
import RegistrationConfirmation from "../components/RegistrationConfirmation";
import { getPublicEventBySlug, registerForPublicEvent } from "../publicEvent.api";
import "../style/publicEvent.scss";

export default function PublicEventPage() {
  const { slug } = useParams();
  const { organization } = useAuth();
  const { showToast } = usePlatform();

  const [event, setEvent] = useState(null);
  const [loadedSlug, setLoadedSlug] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState("");
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitIsWarning, setSubmitIsWarning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const formAlertRef = useRef(null);

  const loading = loadedSlug !== slug;

  useScrollProgress();

  useEffect(() => {
    let cancelled = false;
    async function loadPublicPage() {
      try {
        const res = await getPublicEventBySlug(slug);
        if (cancelled) return;
        setEvent(res.event);
        setLoadError("");
      } catch (err) {
        if (cancelled) return;
        setEvent(null);
        setLoadError(
          err?.response?.data?.message ||
            "This event link may be invalid, unpublished, or removed."
        );
      } finally {
        if (!cancelled) setLoadedSlug(slug);
      }
    }
    loadPublicPage();
    return () => {
      cancelled = true;
    };
  }, [slug, refreshTick]);

  if (loading) {
    return (
      <div className="public-page-shell">
        <header className="public-topbar">
          <Link to="/" className="public-topbar__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="public-main">
          <div className="card event-row-card--skeleton" style={{ height: 340, marginBottom: "1.25rem" }} />
          <div className="card event-row-card--skeleton" style={{ height: 220 }} />
        </main>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="public-page-shell">
        <header className="public-topbar">
          <Link to="/" className="public-topbar__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="public-main">
          <div className="card empty-state public-not-found" role="status">
            <h2>Event Not Found</h2>
            <p>{loadError || "This event link may be invalid or unpublished."}</p>
            <Link to={organization ? "/" : "/login"} className="btn btn--primary btn--sm">
              {organization ? "Back to Organization Dashboard" : "Organizer Sign In"}
            </Link>
          </div>
        </main>
        <Toast />
      </div>
    );
  }

  const tiers = Array.isArray(event.ticketCategories) ? event.ticketCategories : [];
  const activeTicketId = tiers.some((t) => t.id === selectedTicketId && !t.isSoldOut)
    ? selectedTicketId
    : tiers.find((t) => !t.isSoldOut)?.id || tiers[0]?.id || "";

  const eventRemaining = Number(event.remainingSeats ?? 0);
  const isClosed = !event.isRegistrationOpen;

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (isClosed || submitting) return;
    setSubmitError("");
    setSubmitIsWarning(false);

    const errs = validateDynamicAnswers(event.formFields || [], answers);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    if (!activeTicketId) {
      setSubmitError("Please choose an available ticket category.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerForPublicEvent(event.slug, {
        ticketCategoryId: activeTicketId,
        submittedData: answers,
      });
      setConfirmation(res.confirmation);
      setAnswers({});
      setErrors({});
      setSubmitIsWarning(false);
      setRefreshTick((n) => n + 1);
      showToast(res.message || "Registration confirmed!");
    } catch (err) {
      const data = err?.response?.data || {};
      const isDuplicate = data.code === "DUPLICATE_REGISTRATION";
      const msg = data.message || "Could not complete registration. Please check your entries.";
      setSubmitError(msg);
      setSubmitIsWarning(isDuplicate);
      if (data.fieldErrors) {
        const mapped = {};
        for (const fld of event.formFields || []) {
          if (data.fieldErrors[fld.label]) {
            mapped[fld.id] = data.fieldErrors[fld.label];
          }
        }
        setErrors(mapped);
      }
      if (err?.response?.status === 409) {
        setRefreshTick((n) => n + 1);
      }
      showToast(msg, isDuplicate ? "warning" : "danger");
      requestAnimationFrame(() => {
        formAlertRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="public-page-shell">
      <header className="public-topbar">
        <Link to={organization ? "/" : `/event/${event.slug}`} className="public-topbar__brand">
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
          <RegistrationConfirmation
            confirmation={confirmation}
            onBackToEvent={() => {
              setConfirmation(null);
              setSubmitError("");
              setRefreshTick((n) => n + 1);
            }}
          />
        ) : (
          <>
            {event.isOwnerDraftPreview && (
              <div className="public-lifecycle-banner public-lifecycle-banner--draft" role="status">
                <div>
                  <strong>Draft Preview Mode</strong>
                  <span>This event is currently unpublished and hidden from anonymous visitors.</span>
                </div>
                <Link to={`/events/${event.id}/manage`} className="btn btn--secondary btn--sm">
                  Publish in Workspace
                </Link>
              </div>
            )}

            {event.status === "cancelled" && (
              <div className="public-lifecycle-banner public-lifecycle-banner--cancelled" role="alert">
                <div>
                  <strong>Event Cancelled</strong>
                  <span>{event.closedMessage || "This event has been cancelled by the organizer."}</span>
                </div>
              </div>
            )}

            {event.status !== "cancelled" && !event.isOwnerDraftPreview && isClosed && (
              <div className="public-lifecycle-banner public-lifecycle-banner--closed" role="status">
                <div>
                  <strong>Registrations Unavailable</strong>
                  <span>{event.closedMessage || "Registrations are currently closed."}</span>
                </div>
              </div>
            )}

            <LandingPageRenderer event={event}>
              <section id="public-registration-section" className="public-reg-box">
                <div className="public-reg-box__head" data-reveal="true">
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
                      {isClosed
                        ? event.status === "cancelled"
                          ? "Event Cancelled"
                          : eventRemaining <= 0
                            ? "Sold Out"
                            : "Registrations Closed"
                        : `${eventRemaining} total seats left`}
                    </span>
                  </div>
                </div>

                {isClosed ? (
                  <div className="empty-state" style={{ padding: "1.5rem" }}>
                    <h3>
                      {event.status === "cancelled"
                        ? "This event has been cancelled"
                        : event.isOwnerDraftPreview
                          ? "Publish this event to open public registrations"
                          : "Registration is currently closed"}
                    </h3>
                    <p>
                      {event.closedMessage ||
                        (eventRemaining <= 0
                          ? "All available seats for this event have been claimed."
                          : "Registrations have been closed by the organizer, or the closing deadline has passed.")}
                    </p>
                  </div>
                ) : (
                  <div className="public-reg-box__grid">
                    <div className="public-reg-tiers">
                      <div className="public-reg-step-label">
                        <span className="step-num">1</span>
                        <strong>Choose Ticket Category (Free)</strong>
                      </div>
                      {tiers.map((tkt, idx) => {
                        const left = Number(
                          tkt.remaining ?? Math.max(0, tkt.quantity - tkt.registeredCount)
                        );
                        const soldOut = left <= 0;
                        const isSelected = activeTicketId === tkt.id;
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
                            data-reveal="true"
                            style={{ "--reveal-delay": `${Math.min(idx * 45, 160)}ms` }}
                            onMouseMove={soldOut ? undefined : trackPointerSpotlight}
                            onClick={() => {
                              setSelectedTicketId(tkt.id);
                              setSubmitError("");
                            }}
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

                    <form
                      className="public-reg-form"
                      data-reveal="true"
                      style={{ "--reveal-delay": "60ms" }}
                      onSubmit={handleRegisterSubmit}
                      noValidate
                    >
                      <div className="public-reg-step-label">
                        <span className="step-num">2</span>
                        <strong>Attendee Information</strong>
                      </div>
                      <p className="public-reg-policy-note">
                        Limit: 1 ticket per unique full name, email address, and phone number.
                      </p>
                      {submitError && (
                        <div
                          ref={formAlertRef}
                          className={`reg-submit-error ${
                            submitIsWarning ? "reg-submit-error--warning" : ""
                          }`}
                          role="alert"
                        >
                          {submitIsWarning && <strong>Only 1 Ticket Per Attendee Detail</strong>}
                          <span>{submitError}</span>
                        </div>
                      )}
                      <DynamicFormRenderer
                        fields={event.formFields || []}
                        values={answers}
                        errors={errors}
                        disabled={submitting}
                        onChange={(label, val) => {
                          setAnswers((p) => ({ ...p, [label]: val }));
                          const matchField = (event.formFields || []).find((f) => f.label === label);
                          if (matchField) {
                            setErrors((p) => ({ ...p, [matchField.id]: "" }));
                          }
                          setSubmitError("");
                          setSubmitIsWarning(false);
                        }}
                      />
                      <button
                        type="submit"
                        className="btn btn--primary btn--lg btn--full"
                        disabled={submitting}
                        style={{ marginTop: "1.25rem" }}
                      >
                        <span>{submitting ? "Securing Free Pass..." : "Complete Free Registration"}</span>
                        <ArrowRightIcon />
                      </button>
                    </form>
                  </div>
                )}
              </section>
            </LandingPageRenderer>
          </>
        )}
      </main>

      {!confirmation && <BackToTopButton />}

      <Toast />
    </div>
  );
}
