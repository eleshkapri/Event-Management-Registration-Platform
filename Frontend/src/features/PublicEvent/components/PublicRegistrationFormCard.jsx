import { memo, useRef, useState } from "react";
import { ArrowRightIcon, TicketIcon } from "../../../components/Icons";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import DynamicFormRenderer from "../../FormBuilder/components/DynamicFormRenderer";
import { validateDynamicAnswers } from "../../FormBuilder/utils/validateForm";
import { registerForPublicEvent } from "../publicEvent.api";

const PublicRegistrationFormCard = memo(function PublicRegistrationFormCard({
  event,
  onRegistered,
  onNeedRefresh,
  onToast,
}) {
  const [selectedTicketId, setSelectedTicketId] = useState("");
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [honeypot, setHoneypot] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitIsWarning, setSubmitIsWarning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const formAlertRef = useRef(null);

  const tiers = Array.isArray(event?.ticketCategories) ? event.ticketCategories : [];
  const activeTicketId = tiers.some((t) => t.id === selectedTicketId && !t.isSoldOut)
    ? selectedTicketId
    : tiers.find((t) => !t.isSoldOut)?.id || tiers[0]?.id || "";

  const eventRemaining = Number(event?.remainingSeats ?? 0);
  const isClosed = !event?.isRegistrationOpen;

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
        ...(honeypot ? { _hp_website: honeypot } : {}),
      });
      setAnswers({});
      setErrors({});
      setHoneypot("");
      setSubmitIsWarning(false);
      onRegistered(res.confirmation, res.message || "Registration confirmed!");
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
        onNeedRefresh?.();
      }
      onToast?.(msg, isDuplicate ? "warning" : "danger");
      requestAnimationFrame(() => {
        formAlertRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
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
                    setSubmitIsWarning(false);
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
                        style={{ transform: `scaleX(${availPct / 100})` }}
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
              Limit: 1 ticket per unique email address and phone number.
            </p>
            <input
              type="text"
              name="_hp_website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="sr-only"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
            {submitError && (
              <div
                ref={formAlertRef}
                className={`reg-submit-error ${
                  submitIsWarning ? "reg-submit-error--warning" : ""
                }`}
                role="alert"
              >
                {submitIsWarning && <strong>Only 1 Ticket Per Email &amp; Phone</strong>}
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
  );
});

export default PublicRegistrationFormCard;
