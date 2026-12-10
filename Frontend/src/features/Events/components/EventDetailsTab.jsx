import { useState } from "react";
import { UploadCloudIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { isSafeHttpUrl, safeMediaSrc, validateImageUpload } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";

export default function EventDetailsTab({ event }) {
  const { updateEvent, showToast } = usePlatform();
  const [form, setForm] = useState({
    name: event.name,
    category: event.category,
    description: event.description,
    date: event.date,
    startTime: event.startTime,
    endTime: event.endTime,
    mode: event.mode,
    venue: event.venue || "",
    meetingLink: event.meetingLink || "",
    organizerDetails: event.organizerDetails || "",
    contactEmail: event.contactEmail || "",
    contactPhone: event.contactPhone || "",
    promoVideoUrl: event.promoVideoUrl || "",
  });

  const handleSave = (e) => {
    e.preventDefault();
    if (!isSafeHttpUrl(form.meetingLink) || !isSafeHttpUrl(form.promoVideoUrl)) {
      showToast("URLs must start with http:// or https://", "danger");
      return;
    }
    updateEvent(event.id, form);
    showToast("Event details updated.");
  };

  return (
    <form
      className="card spotlight-card wizard-card"
      onSubmit={handleSave}
      onMouseMove={trackPointerSpotlight}
    >
      <div className="wizard-grid">
        <div className="field-group span-2">
          <label>Event Name</label>
          <input
            className="input"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          />
        </div>

        <div className="field-group">
          <label>Category</label>
          <input
            className="input"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
          />
        </div>

        <div className="field-group">
          <label>Format</label>
          <select
            className="select"
            value={form.mode}
            onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value }))}
          >
            <option value="offline">Offline</option>
            <option value="online">Online</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>

        <div className="field-group span-2">
          <label>Description</label>
          <textarea
            className="textarea"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />
        </div>

        <div className="field-group">
          <label>Date</label>
          <input
            type="date"
            className="input"
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
          />
        </div>

        <div className="wizard-time-pair">
          <div className="field-group">
            <label>Start Time</label>
            <input
              type="time"
              className="input"
              value={form.startTime}
              onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
            />
          </div>
          <div className="field-group">
            <label>End Time</label>
            <input
              type="time"
              className="input"
              value={form.endTime}
              onChange={(e) => setForm((p) => ({ ...p, endTime: e.target.value }))}
            />
          </div>
        </div>

        <div className="field-group span-2">
          <label>{form.mode === "online" ? "Meeting Link" : "Venue / Location"}</label>
          <input
            className="input"
            value={form.mode === "online" ? form.meetingLink : form.venue}
            onChange={(e) =>
              setForm((p) =>
                form.mode === "online"
                  ? { ...p, meetingLink: e.target.value }
                  : { ...p, venue: e.target.value }
              )
            }
          />
        </div>

        <div className="field-group">
          <label>Organizer Details</label>
          <input
            className="input"
            value={form.organizerDetails}
            onChange={(e) => setForm((p) => ({ ...p, organizerDetails: e.target.value }))}
          />
        </div>

        <div className="field-group">
          <label>Contact Email</label>
          <input
            className="input"
            value={form.contactEmail}
            onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))}
          />
        </div>

        <div className="field-group">
          <label>Contact Phone</label>
          <input
            className="input"
            value={form.contactPhone}
            onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
          />
        </div>

        <div className="field-group">
          <label>Promotional Video URL</label>
          <input
            className="input"
            value={form.promoVideoUrl}
            onChange={(e) => setForm((p) => ({ ...p, promoVideoUrl: e.target.value }))}
          />
        </div>

        <div className="field-group span-2">
          <span className="field-label">Event Banner</span>
          <label className="dropzone-box">
            <img
              src={safeMediaSrc(event.bannerUrl, "/images/hero-auditorium.jpg")}
              alt=""
              className="dropzone-box__preview"
            />
            <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>
              <UploadCloudIcon style={{ width: 15, height: 15, verticalAlign: "middle" }} /> Replace banner image (PNG, JPG, WebP up to 3MB)
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const check = validateImageUpload(f, 3);
                if (!check.valid) {
                  showToast(check.error, "danger");
                  return;
                }
                updateEvent(event.id, { bannerUrl: URL.createObjectURL(f) });
                showToast("Banner image updated.");
              }}
            />
          </label>
        </div>
      </div>

      <div style={{ marginTop: "1.25rem", display: "flex", justifyContent: "flex-end" }}>
        <button type="submit" className="btn btn--primary">
          Save Event Details
        </button>
      </div>
    </form>
  );
}
