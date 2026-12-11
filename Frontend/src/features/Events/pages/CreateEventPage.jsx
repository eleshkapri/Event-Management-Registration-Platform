import { useState } from "react";
import { useNavigate } from "react-router";
import { CheckCircleIcon, PlusIcon, TrashIcon } from "../../../components/Icons";
import OrgShell from "../../../components/OrgShell";
import { usePlatform } from "../../../context/platformContext";
import { isSafeHttpUrl } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { useAuth } from "../../Auth/hooks/useAuth";
import GalleryMediaUploader from "../components/GalleryMediaUploader";
import { createEventRequest } from "../event.api";
import "../style/events.scss";

const PHONE_RE = /^[+\d\s()-]{7,20}$/;

function toLocalDateTimeInput(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}T${pad(
    dateObj.getHours()
  )}:${pad(dateObj.getMinutes())}`;
}

export default function CreateEventPage() {
  const { organization } = useAuth();
  const { showToast } = usePlatform();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState(() => ({
    name: "",
    category: "Tech Conference",
    description: "",
    date: "2027-04-18",
    startTime: "10:00",
    endTime: "17:00",
    mode: "offline",
    venue: "",
    meetingLink: "",
    organizerDetails: organization?.name || "",
    contactEmail: organization?.email || "",
    contactPhone: organization?.phone || "",
    bannerUrl: "/images/hero-auditorium.jpg",
    logoUrl: "",
    galleryImages: [],
    promoVideoUrl: "",
    maxCapacity: "200",
    registrationStartDate: toLocalDateTimeInput(),
    registrationEndDate: "2027-04-18T23:59",
  }));

  const [tickets, setTickets] = useState([
    { id: "tkt_init_1", name: "General Admission", description: "Standard entry pass", quantity: "140" },
    { id: "tkt_init_2", name: "Student Pass", description: "College ID pass", quantity: "60" },
  ]);

  const setField = (key, val) => {
    setForm((p) => {
      const next = { ...p, [key]: val };
      if (key === "date" && val && p.registrationEndDate === `${p.date}T23:59`) {
        next.registrationEndDate = `${val}T23:59`;
      }
      if (key === "mode" && val === "online") {
        next.venue = "";
      }
      if (key === "mode" && val === "offline") {
        next.meetingLink = "";
      }
      return next;
    });
    setErrors((p) => ({ ...p, [key]: "" }));
    setSubmitError("");
  };

  const validateStep1 = () => {
    const next = {};
    if (form.name.trim().length < 3) next.name = "Please enter an event name of at least 3 characters.";
    if (form.description.trim().length < 15) next.description = "Please provide an event summary of at least 15 characters.";
    if (!form.date) next.date = "Please choose an event date.";
    if (form.mode !== "online" && !form.venue.trim()) next.venue = "Venue address is required for in-person and hybrid events.";
    if (form.mode !== "offline" && !form.meetingLink.trim()) {
      next.meetingLink = "Meeting link is required for online and hybrid events.";
    } else if (form.mode !== "offline" && !isSafeHttpUrl(form.meetingLink)) {
      next.meetingLink = "Please enter a valid http:// or https:// meeting URL.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) {
      next.contactEmail = "Please provide a valid contact email address.";
    }
    const cleanPhone = form.contactPhone.trim();
    if (cleanPhone && (!PHONE_RE.test(cleanPhone) || cleanPhone.replace(/\D/g, "").length < 6)) {
      next.contactPhone = "Please enter a valid contact phone number.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateStep2 = () => {
    const next = {};
    if (form.promoVideoUrl.trim() && !isSafeHttpUrl(form.promoVideoUrl)) {
      next.promoVideoUrl = "Promotional video URL must start with http:// or https://.";
    }
    setErrors((p) => ({ ...p, ...next }));
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    setStep((s) => Math.min(3, s + 1));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitError("");

    if (!validateStep1() || !validateStep2()) {
      setStep(1);
      return;
    }

    const cap = Number(form.maxCapacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 50000) {
      setSubmitError("Maximum capacity must be a whole number between 1 and 50,000 seats.");
      return;
    }
    if (
      form.registrationStartDate &&
      form.registrationEndDate &&
      new Date(form.registrationEndDate) <= new Date(form.registrationStartDate)
    ) {
      setSubmitError("Registration close date must be after the opening date.");
      return;
    }
    if (tickets.length === 0 || tickets.length > 10) {
      setSubmitError("Include between 1 and 10 complimentary ticket categories.");
      return;
    }
    const seenNames = new Set();
    for (const t of tickets) {
      const cleanName = t.name.trim();
      const qty = Number(t.quantity);
      if (cleanName.length < 2 || !Number.isInteger(qty) || qty < 1 || qty > 50000) {
        setSubmitError("Every ticket category needs a valid name (2+ chars) and between 1 and 50,000 seats.");
        return;
      }
      if (seenNames.has(cleanName.toLowerCase())) {
        setSubmitError(`Duplicate ticket category name "${cleanName}".`);
        return;
      }
      seenNames.add(cleanName.toLowerCase());
    }

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        venue: form.mode === "online" ? "" : form.venue.trim(),
        meetingLink: form.mode === "offline" ? "" : form.meetingLink.trim(),
        maxCapacity: cap,
        registrationStartDate: form.registrationStartDate
          ? new Date(form.registrationStartDate).toISOString()
          : "",
        registrationEndDate: form.registrationEndDate
          ? new Date(form.registrationEndDate).toISOString()
          : "",
        ticketCategories: tickets.map((t) => ({
          name: t.name.trim(),
          description: t.description?.trim() || "",
          quantity: Number(t.quantity),
        })),
      };
      const res = await createEventRequest(payload);
      showToast(`Created "${res.event.name}" draft.`);
      navigate(`/events/${res.event.id}/manage?tab=details`);
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not create event. Please review your details and retry.";
      setSubmitError(msg);
      showToast(msg, "danger");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <OrgShell
      title="Create New Event"
      subtitle="Configure event details, visual media, and complimentary ticket capacities in three guided steps."
    >
      <div className="wizard-wrap anim-enter">
        <div className="wizard-steps">
          {[
            { num: 1, label: "Basic Details" },
            { num: 2, label: "Event Media" },
            { num: 3, label: "Ticket Tiers & Limits" },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              className={`wizard-step ${step === item.num ? "is-active" : step > item.num ? "is-done" : ""}`}
              onClick={() => {
                if (item.num < step) setStep(item.num);
              }}
            >
              <span className="num">
                {step > item.num ? <CheckCircleIcon size={13} /> : item.num}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <form
          className="card spotlight-card wizard-card"
          onSubmit={handleCreate}
          onMouseMove={trackPointerSpotlight}
          noValidate
        >
          {submitError && (
            <div className="details-error-banner" role="alert" style={{ marginBottom: "1rem" }}>
              {submitError}
            </div>
          )}

          {step === 1 && (
            <div key="step-1" className="wizard-grid anim-fade">
              <div className="field-group span-2">
                <label htmlFor="ev-name">Event Name <span className="req-star">*</span></label>
                <input
                  id="ev-name"
                  className={`input ${errors.name ? "is-invalid" : ""}`}
                  placeholder="e.g. TechFest 2027 — Full-Stack Summit"
                  value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>

              <div className="field-group">
                <label htmlFor="ev-cat">Category</label>
                <select
                  id="ev-cat"
                  className="select"
                  value={form.category}
                  onChange={(e) => setField("category", e.target.value)}
                >
                  <option>Tech Conference</option>
                  <option>Workshop</option>
                  <option>Hackathon</option>
                  <option>Meetup</option>
                  <option>Bootcamp</option>
                  <option>Cultural / Fest</option>
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="ev-mode">Event Format</label>
                <select
                  id="ev-mode"
                  className="select"
                  value={form.mode}
                  onChange={(e) => setField("mode", e.target.value)}
                >
                  <option value="offline">Offline (In-Person)</option>
                  <option value="online">Online (Virtual)</option>
                  <option value="hybrid">Hybrid</option>
                </select>
              </div>

              <div className="field-group span-2">
                <label htmlFor="ev-desc">Description <span className="req-star">*</span></label>
                <textarea
                  id="ev-desc"
                  className={`textarea ${errors.description ? "is-invalid" : ""}`}
                  placeholder="Describe what attendees will learn or experience..."
                  value={form.description}
                  onChange={(e) => setField("description", e.target.value)}
                />
                {errors.description && <span className="field-error">{errors.description}</span>}
              </div>

              <div className="field-group">
                <label htmlFor="ev-date">Event Date <span className="req-star">*</span></label>
                <input
                  id="ev-date"
                  type="date"
                  className={`input ${errors.date ? "is-invalid" : ""}`}
                  value={form.date}
                  onChange={(e) => setField("date", e.target.value)}
                />
                {errors.date && <span className="field-error">{errors.date}</span>}
              </div>

              <div className="wizard-time-pair">
                <div className="field-group">
                  <label htmlFor="ev-start">Start Time</label>
                  <input
                    id="ev-start"
                    type="time"
                    className="input"
                    value={form.startTime}
                    onChange={(e) => setField("startTime", e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="ev-end">End Time</label>
                  <input
                    id="ev-end"
                    type="time"
                    className="input"
                    value={form.endTime}
                    onChange={(e) => setField("endTime", e.target.value)}
                  />
                </div>
              </div>

              {form.mode !== "online" && (
                <div className="field-group span-2">
                  <label htmlFor="ev-venue">Venue / Location <span className="req-star">*</span></label>
                  <input
                    id="ev-venue"
                    className={`input ${errors.venue ? "is-invalid" : ""}`}
                    placeholder="Auditorium name, street address, city"
                    value={form.venue}
                    onChange={(e) => setField("venue", e.target.value)}
                  />
                  {errors.venue && <span className="field-error">{errors.venue}</span>}
                </div>
              )}

              {form.mode !== "offline" && (
                <div className="field-group span-2">
                  <label htmlFor="ev-link">Online Meeting / Stream Link <span className="req-star">*</span></label>
                  <input
                    id="ev-link"
                    className={`input ${errors.meetingLink ? "is-invalid" : ""}`}
                    placeholder="https://meet.google.com/..."
                    value={form.meetingLink}
                    onChange={(e) => setField("meetingLink", e.target.value)}
                  />
                  {errors.meetingLink && <span className="field-error">{errors.meetingLink}</span>}
                </div>
              )}

              <div className="field-group">
                <label htmlFor="ev-org">Organizer Details</label>
                <input
                  id="ev-org"
                  className="input"
                  value={form.organizerDetails}
                  onChange={(e) => setField("organizerDetails", e.target.value)}
                />
              </div>

              <div className="field-group">
                <label htmlFor="ev-email">Contact Email <span className="req-star">*</span></label>
                <input
                  id="ev-email"
                  type="email"
                  className={`input ${errors.contactEmail ? "is-invalid" : ""}`}
                  value={form.contactEmail}
                  onChange={(e) => setField("contactEmail", e.target.value)}
                />
                {errors.contactEmail && <span className="field-error">{errors.contactEmail}</span>}
              </div>

              <div className="field-group span-2">
                <label htmlFor="ev-phone">Contact Phone</label>
                <input
                  id="ev-phone"
                  className={`input ${errors.contactPhone ? "is-invalid" : ""}`}
                  value={form.contactPhone}
                  onChange={(e) => setField("contactPhone", e.target.value)}
                />
                {errors.contactPhone && <span className="field-error">{errors.contactPhone}</span>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div key="step-2" className="wizard-grid anim-fade">
              <GalleryMediaUploader
                bannerUrl={form.bannerUrl}
                logoUrl={form.logoUrl}
                galleryImages={form.galleryImages}
                promoVideoUrl={form.promoVideoUrl}
                videoError={errors.promoVideoUrl}
                onFieldChange={setField}
                onToast={showToast}
              />
            </div>
          )}

          {step === 3 && (
            <div key="step-3" className="anim-fade" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div className="wizard-grid">
                <div className="field-group">
                  <label htmlFor="ev-cap">Event Max Registration Limit</label>
                  <input
                    id="ev-cap"
                    type="number"
                    min={1}
                    max={50000}
                    className="input"
                    value={form.maxCapacity}
                    onChange={(e) => setField("maxCapacity", e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="ev-reg-end">Registration Closes On</label>
                  <input
                    id="ev-reg-end"
                    type="datetime-local"
                    className="input"
                    value={form.registrationEndDate}
                    onChange={(e) => setField("registrationEndDate", e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>Free Ticket Categories</strong>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={tickets.length >= 10}
                  onClick={() =>
                    setTickets((p) => [
                      ...p,
                      { id: `tkt_${Date.now()}_${p.length}`, name: `VIP Pass ${p.length + 1}`, description: "Priority access", quantity: "30" },
                    ])
                  }
                >
                  <PlusIcon /> Add Category
                </button>
              </div>

              {tickets.map((t, idx) => (
                <div key={t.id} className="ticket-inline-row">
                  <input
                    className="input"
                    value={t.name}
                    maxLength={80}
                    aria-label={`Ticket category ${idx + 1} name`}
                    placeholder="Category name"
                    onChange={(e) =>
                      setTickets((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={50000}
                    aria-label={`Ticket category ${idx + 1} seat limit`}
                    value={t.quantity}
                    placeholder="Seats"
                    onChange={(e) =>
                      setTickets((p) => p.map((x, i) => (i === idx ? { ...x, quantity: e.target.value } : x)))
                    }
                  />
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    disabled={tickets.length === 1}
                    onClick={() => setTickets((p) => p.filter((_, i) => i !== idx))}
                    aria-label="Delete category"
                  >
                    <TrashIcon />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="wizard-actions">
            {step > 1 ? (
              <button type="button" className="btn btn--secondary" onClick={() => setStep((s) => s - 1)}>
                Back
              </button>
            ) : (
              <span />
            )}

            {step < 3 ? (
              <button key="wizard-next-btn" type="button" className="btn btn--primary" onClick={handleNext}>
                Continue
              </button>
            ) : (
              <button
                key="wizard-submit-btn"
                type="submit"
                className="btn btn--primary"
                disabled={submitting}
              >
                {submitting ? "Creating Event..." : "Create Event & Open Workspace"}
              </button>
            )}
          </div>
        </form>
      </div>
    </OrgShell>
  );
}
