import { useState } from "react";
import { useNavigate } from "react-router";
import { CheckCircleIcon, PlusIcon, TrashIcon, UploadCloudIcon } from "../../../components/Icons";
import OrgShell from "../../../components/OrgShell";
import { usePlatform } from "../../../context/platformContext";
import { isSafeHttpUrl, safeMediaSrc, validateImageWithSignature } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import "../style/events.scss";

export default function CreateEventPage() {
  const { createEvent, showToast } = usePlatform();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    name: "",
    category: "Tech Conference",
    description: "",
    date: "2027-03-20",
    startTime: "10:00",
    endTime: "17:00",
    mode: "offline",
    venue: "",
    meetingLink: "",
    organizerDetails: "Northstar Engineering Forum",
    contactEmail: "hello@northstarforum.in",
    contactPhone: "+91 98114 52980",
    bannerUrl: "/images/hero-auditorium.jpg",
    logoUrl: "",
    promoVideoUrl: "",
    maxCapacity: 200,
    registrationStartDate: "2026-12-10T09:00",
    registrationEndDate: "2027-03-19T23:59",
  });

  const [tickets, setTickets] = useState([
    { id: "tkt_init_1", name: "General Admission", description: "Standard entry pass", quantity: 140, registeredCount: 0 },
    { id: "tkt_init_2", name: "Student Pass", description: "College ID pass", quantity: 60, registeredCount: 0 },
  ]);

  const setField = (key, val) => {
    setForm((p) => ({ ...p, [key]: val }));
    setErrors((p) => ({ ...p, [key]: "" }));
  };

  const validateStep1 = () => {
    const next = {};
    if (form.name.trim().length < 3) next.name = "Please enter an event name of at least 3 characters.";
    if (form.description.trim().length < 15) next.description = "Please provide an event summary of at least 15 characters.";
    if (!form.date) next.date = "Please choose an event date.";
    if (form.mode !== "online" && !form.venue.trim()) next.venue = "Venue address is required for in-person and hybrid events.";
    if (form.mode !== "offline" && !isSafeHttpUrl(form.meetingLink)) next.meetingLink = "Please enter a valid http:// or https:// meeting URL.";
    if (form.mode !== "offline" && !form.meetingLink.trim()) next.meetingLink = "Meeting link is required for online and hybrid events.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail)) next.contactEmail = "Please provide a valid contact email address.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    setStep((s) => Math.min(3, s + 1));
  };

  const handleCreate = (e) => {
    e.preventDefault();
    if (form.maxCapacity < 1) {
      showToast("Maximum capacity must be at least 1 seat.", "danger");
      return;
    }
    if (form.registrationStartDate && form.registrationEndDate && form.registrationEndDate < form.registrationStartDate) {
      showToast("Registration close date must be after the opening date.", "danger");
      return;
    }
    const created = createEvent({ ...form, ticketCategories: tickets });
    navigate(`/events/${created.id}/manage?tab=builder`);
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
                  className="input"
                  value={form.date}
                  onChange={(e) => setField("date", e.target.value)}
                />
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
                  className="input"
                  value={form.contactPhone}
                  onChange={(e) => setField("contactPhone", e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div key="step-2" className="wizard-grid anim-fade">
              <div className="field-group span-2">
                <span className="field-label">Event Banner Image</span>
                <label className="dropzone-box">
                  <img
                    src={safeMediaSrc(form.bannerUrl, "/images/hero-auditorium.jpg")}
                    alt="Banner preview"
                    className="dropzone-box__preview"
                  />
                  <span style={{ fontSize: "0.84rem", fontWeight: 600 }}>
                    <UploadCloudIcon style={{ width: 16, height: 16, verticalAlign: "middle" }} /> Upload custom banner (PNG, JPG, WebP up to 3MB)
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const check = await validateImageWithSignature(f, 3);
                      if (!check.valid) {
                        showToast(check.error, "danger");
                        e.target.value = "";
                        return;
                      }
                      if (form.bannerUrl.startsWith("blob:")) URL.revokeObjectURL(form.bannerUrl);
                      setField("bannerUrl", URL.createObjectURL(f));
                    }}
                  />
                </label>
              </div>

              <div className="field-group">
                <span className="field-label">Event Logo</span>
                <label className="dropzone-box">
                  {form.logoUrl ? (
                    <img src={safeMediaSrc(form.logoUrl, "")} alt="Event logo" className="dropzone-box__avatar" />
                  ) : (
                    <UploadCloudIcon />
                  )}
                  <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>Upload event emblem</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const check = await validateImageWithSignature(f, 3);
                      if (!check.valid) {
                        showToast(check.error, "danger");
                        e.target.value = "";
                        return;
                      }
                      if (form.logoUrl.startsWith("blob:")) URL.revokeObjectURL(form.logoUrl);
                      setField("logoUrl", URL.createObjectURL(f));
                    }}
                  />
                </label>
              </div>

              <div className="field-group">
                <label htmlFor="ev-video">Promotional Video Link</label>
                <input
                  id="ev-video"
                  className="input"
                  placeholder="https://youtube.com/watch?v=..."
                  value={form.promoVideoUrl}
                  onChange={(e) => setField("promoVideoUrl", e.target.value)}
                />
                <span className="field-hint">Optional teaser video URL featured on your published event page.</span>
              </div>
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
                    className="input"
                    value={form.maxCapacity}
                    onChange={(e) => setField("maxCapacity", Number(e.target.value))}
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
                  onClick={() =>
                    setTickets((p) => [
                      ...p,
                      { id: `tkt_${Date.now()}`, name: "VIP Pass", description: "Priority access", quantity: 30, registeredCount: 0 },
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
                    placeholder="Category name"
                    onChange={(e) =>
                      setTickets((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                    }
                  />
                  <input
                    className="input"
                    type="number"
                    value={t.quantity}
                    placeholder="Seats"
                    onChange={(e) =>
                      setTickets((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))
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
              <button key="wizard-submit-btn" type="submit" className="btn btn--primary">
                Create Event &amp; Open Builder
              </button>
            )}
          </div>
        </form>
      </div>
    </OrgShell>
  );
}
