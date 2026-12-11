import { useState } from "react";
import { usePlatform } from "../../../context/platformContext";
import { isSafeHttpUrl } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { updateEventDetails } from "../event.api";
import GalleryMediaUploader from "./GalleryMediaUploader";

const PHONE_RE = /^[+\d\s()-]{7,20}$/;

export default function EventDetailsTab({ event, onEventUpdated, onDirtyChange }) {
  const { showToast } = usePlatform();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: event.name || "",
    category: event.category || "",
    description: event.description || "",
    date: event.date || "",
    startTime: event.startTime || "09:00",
    endTime: event.endTime || "17:00",
    mode: event.mode || "offline",
    venue: event.venue || "",
    meetingLink: event.meetingLink || "",
    organizerDetails: event.organizerDetails || "",
    contactEmail: event.contactEmail || "",
    contactPhone: event.contactPhone || "",
    bannerUrl: event.bannerUrl || "/images/hero-auditorium.jpg",
    logoUrl: event.logoUrl || "",
    galleryImages: Array.isArray(event.galleryImages) ? event.galleryImages : [],
    promoVideoUrl: event.promoVideoUrl || "",
  });

  const setField = (key, value) => {
    setForm((p) => {
      const next = { ...p, [key]: value };
      if (key === "mode" && value === "online") next.venue = "";
      if (key === "mode" && value === "offline") next.meetingLink = "";
      return next;
    });
    onDirtyChange?.(true);
    setError("");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");

    if (form.name.trim().length < 3) {
      setError("Event name must be at least 3 characters.");
      return;
    }
    if (form.category.trim().length < 2) {
      setError("Event category must be at least 2 characters.");
      return;
    }
    if (form.description.trim().length < 15) {
      setError("Event description must be at least 15 characters.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date.trim())) {
      setError("Please select a valid event date.");
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(form.startTime.trim()) || !/^\d{2}:\d{2}$/.test(form.endTime.trim())) {
      setError("Start and end times must use HH:MM format.");
      return;
    }
    if (form.mode !== "online" && !form.venue.trim()) {
      setError("Venue address is required for in-person and hybrid events.");
      return;
    }
    if (form.mode !== "offline" && (!form.meetingLink.trim() || !isSafeHttpUrl(form.meetingLink))) {
      setError("A valid http:// or https:// meeting URL is required for online and hybrid events.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())) {
      setError("Please enter a valid contact email address.");
      return;
    }
    const cleanPhone = form.contactPhone.trim();
    if (cleanPhone && (!PHONE_RE.test(cleanPhone) || cleanPhone.replace(/\D/g, "").length < 6)) {
      setError("Please enter a valid contact phone number.");
      return;
    }
    if (!isSafeHttpUrl(form.promoVideoUrl)) {
      setError("Promotional video URL must start with http:// or https://.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        venue: form.mode === "online" ? "" : form.venue.trim(),
        meetingLink: form.mode === "offline" ? "" : form.meetingLink.trim(),
      };
      const res = await updateEventDetails(event.id, payload);
      onDirtyChange?.(false);
      onEventUpdated?.(res.event);
      showToast("Event details & media saved.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not update event details.";
      setError(msg);
      showToast(msg, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="card spotlight-card wizard-card"
      onSubmit={handleSave}
      onMouseMove={trackPointerSpotlight}
      noValidate
    >
      {error && (
        <div className="details-error-banner" role="alert" style={{ marginBottom: "1rem" }}>
          {error}
        </div>
      )}

      <div className="wizard-grid">
        <div className="field-group span-2">
          <label htmlFor="det-name">Event Name</label>
          <input
            id="det-name"
            className="input"
            value={form.name}
            onChange={(e) => setField("name", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="det-cat">Category</label>
          <input
            id="det-cat"
            className="input"
            value={form.category}
            onChange={(e) => setField("category", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="det-mode">Format</label>
          <select
            id="det-mode"
            className="select"
            value={form.mode}
            onChange={(e) => setField("mode", e.target.value)}
          >
            <option value="offline">Offline</option>
            <option value="online">Online</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>

        <div className="field-group span-2">
          <label htmlFor="det-desc">Description</label>
          <textarea
            id="det-desc"
            className="textarea"
            value={form.description}
            onChange={(e) => setField("description", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="det-date">Date</label>
          <input
            id="det-date"
            type="date"
            className="input"
            value={form.date}
            onChange={(e) => setField("date", e.target.value)}
          />
        </div>

        <div className="wizard-time-pair">
          <div className="field-group">
            <label htmlFor="det-start">Start Time</label>
            <input
              id="det-start"
              type="time"
              className="input"
              value={form.startTime}
              onChange={(e) => setField("startTime", e.target.value)}
            />
          </div>
          <div className="field-group">
            <label htmlFor="det-end">End Time</label>
            <input
              id="det-end"
              type="time"
              className="input"
              value={form.endTime}
              onChange={(e) => setField("endTime", e.target.value)}
            />
          </div>
        </div>

        {form.mode !== "online" && (
          <div className="field-group span-2">
            <label htmlFor="det-venue">Venue / Location</label>
            <input
              id="det-venue"
              className="input"
              value={form.venue}
              onChange={(e) => setField("venue", e.target.value)}
            />
          </div>
        )}

        {form.mode !== "offline" && (
          <div className="field-group span-2">
            <label htmlFor="det-link">Meeting Link</label>
            <input
              id="det-link"
              className="input"
              value={form.meetingLink}
              onChange={(e) => setField("meetingLink", e.target.value)}
            />
          </div>
        )}

        <div className="field-group">
          <label htmlFor="det-org">Organizer Details</label>
          <input
            id="det-org"
            className="input"
            value={form.organizerDetails}
            onChange={(e) => setField("organizerDetails", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="det-email">Contact Email</label>
          <input
            id="det-email"
            type="email"
            className="input"
            value={form.contactEmail}
            onChange={(e) => setField("contactEmail", e.target.value)}
          />
        </div>

        <div className="field-group span-2">
          <label htmlFor="det-phone">Contact Phone</label>
          <input
            id="det-phone"
            className="input"
            value={form.contactPhone}
            onChange={(e) => setField("contactPhone", e.target.value)}
          />
        </div>

        <GalleryMediaUploader
          bannerUrl={form.bannerUrl}
          logoUrl={form.logoUrl}
          galleryImages={form.galleryImages}
          promoVideoUrl={form.promoVideoUrl}
          onFieldChange={setField}
          onToast={showToast}
        />
      </div>

      <div style={{ marginTop: "1.25rem", display: "flex", justifyContent: "flex-end" }}>
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? "Saving Details..." : "Save Event Details"}
        </button>
      </div>
    </form>
  );
}
