import { useMemo, useState } from "react";
import { PlusIcon, RefreshIcon, TrashIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { saveEventTickets, syncEventTicketsApi } from "../../Events/event.api";
import "../style/tickets.scss";

function getWindowBadge(eventStatus, regStart, regEnd, remainingEventSeats) {
  const now = new Date();
  const start = regStart ? new Date(regStart) : null;
  const end = regEnd ? new Date(regEnd) : null;

  if (eventStatus !== "published") {
    return { tone: "neutral", label: `Event is ${eventStatus || "draft"}` };
  }
  if (start && !Number.isNaN(start.getTime()) && now < start) {
    return { tone: "amber", label: "Scheduled (not yet open)" };
  }
  if (end && !Number.isNaN(end.getTime()) && now > end) {
    return { tone: "danger", label: "Registration window ended" };
  }
  if (remainingEventSeats <= 0) {
    return { tone: "danger", label: "Event capacity full (0 left)" };
  }
  return { tone: "teal", label: `Registration open • ${remainingEventSeats} seats left` };
}

export default function TicketsTab({ event, onEventUpdated, onDirtyChange }) {
  const { showToast } = usePlatform();
  const [maxCapacity, setMaxCapacity] = useState(String(event.maxCapacity || 200));
  const [regStart, setRegStart] = useState(event.registrationStartDate || "");
  const [regEnd, setRegEnd] = useState(event.registrationEndDate || "");
  const [categories, setCategories] = useState(() =>
    Array.isArray(event.ticketCategories) ? event.ticketCategories : []
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingSeats, setSyncingSeats] = useState(false);
  const [error, setError] = useState("");

  const markDirty = (dirty) => {
    setHasUnsavedChanges(dirty);
    onDirtyChange?.(dirty);
  };

  const totalTierSeats = categories.reduce((s, c) => s + Number(c.quantity || 0), 0);
  const totalRegistered = categories.reduce((s, c) => s + Number(c.registeredCount || 0), 0);
  const remainingEventSeats = Math.max(0, Number(maxCapacity || 0) - totalRegistered);

  const statusPill = useMemo(
    () => getWindowBadge(event.status, regStart, regEnd, remainingEventSeats),
    [event.status, regStart, regEnd, remainingEventSeats]
  );

  const addCategory = () => {
    if (categories.length >= 12) {
      setError("Up to 12 ticket categories are allowed per event.");
      return;
    }
    setCategories((prev) => [
      ...prev,
      {
        id: `tkt_${Date.now()}_${prev.length}`,
        name: `Pass Tier ${prev.length + 1}`,
        description: "Complimentary admission pass",
        quantity: 50,
        registeredCount: 0,
      },
    ]);
    markDirty(true);
    setError("");
  };

  const updateCategory = (id, patch) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    markDirty(true);
    setError("");
  };

  const removeCategory = (id) => {
    setCategories((prev) => prev.filter((x) => x.id !== id));
    markDirty(true);
    setError("");
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    setError("");

    const cap = Number(maxCapacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 50000) {
      setError("Maximum event capacity must be a whole number between 1 and 50,000 seats.");
      return;
    }
    if (cap < totalRegistered) {
      setError(`Maximum event capacity (${cap}) cannot be lower than the ${totalRegistered} seats already claimed.`);
      return;
    }
    if (categories.length < 1 || categories.length > 12) {
      setError("Events must have between 1 and 12 ticket categories.");
      return;
    }
    if (regStart && regEnd && new Date(regEnd) <= new Date(regStart)) {
      setError("Registration closing date/time must be after the opening date/time.");
      return;
    }

    const seenNames = new Set();
    for (const cat of categories) {
      const cleanName = String(cat.name || "").trim();
      if (cleanName.length < 2) {
        setError("Every ticket category name must be at least 2 characters.");
        return;
      }
      if (seenNames.has(cleanName.toLowerCase())) {
        setError(`Duplicate category name "${cleanName}". Each tier name must be unique.`);
        return;
      }
      seenNames.add(cleanName.toLowerCase());

      const qty = Number(cat.quantity);
      const claimed = Number(cat.registeredCount || 0);
      if (!Number.isInteger(qty) || qty < 1 || qty > 50000) {
        setError(`"${cleanName}" limit must be a whole number between 1 and 50,000 seats.`);
        return;
      }
      if (qty < claimed) {
        setError(`"${cleanName}" limit cannot be lower than ${claimed} claimed registrations.`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await saveEventTickets(event.id, {
        maxCapacity: cap,
        registrationStartDate: regStart,
        registrationEndDate: regEnd,
        ticketCategories: categories.map((cat) => ({
          id: String(cat.id || ""),
          name: String(cat.name || "").trim(),
          description: String(cat.description || "").trim(),
          quantity: Number(cat.quantity),
        })),
      });

      setMaxCapacity(String(res.event.maxCapacity));
      setRegStart(res.event.registrationStartDate || "");
      setRegEnd(res.event.registrationEndDate || "");
      setCategories(res.event.ticketCategories || []);
      markDirty(false);
      onEventUpdated?.(res.event);
      showToast("Ticket categories & capacity limits saved.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not save ticket settings.";
      setError(msg);
      showToast(msg, "danger");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncLeftSeats = async () => {
    if (syncingSeats || saving) return;
    if (
      hasUnsavedChanges &&
      !window.confirm("Discard unsaved category edits and sync seat counts from confirmed registrations?")
    ) {
      return;
    }
    setError("");
    setSyncingSeats(true);
    try {
      const res = await syncEventTicketsApi(event.id);
      setMaxCapacity(String(res.event.maxCapacity));
      setRegStart(res.event.registrationStartDate || "");
      setRegEnd(res.event.registrationEndDate || "");
      setCategories(res.event.ticketCategories || []);
      markDirty(false);
      onEventUpdated?.(res.event);
      showToast(res.message || "Left seat counts synchronized with confirmed registrations.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not synchronize event seat counts.";
      setError(msg);
      showToast(msg, "danger");
    } finally {
      setSyncingSeats(false);
    }
  };

  return (
    <form className="tickets-grid" onSubmit={saveSettings} noValidate>
      <section className="card tickets-panel">
        <div className="tickets-panel__head">
          <h2>Capacity &amp; Registration Window</h2>
          <span className={`tickets-window-pill tickets-window-pill--${statusPill.tone}`}>
            {statusPill.label}
          </span>
        </div>

        <p className="field-hint">
          All registrations are complimentary. Submissions stop automatically when tier or event capacity reaches zero or the end date passes.
        </p>

        {error && (
          <div className="details-error-banner" role="alert">
            {error}
          </div>
        )}

        <div className="field-group">
          <label htmlFor="tkt-max-cap">Maximum Event Registration Limit</label>
          <input
            id="tkt-max-cap"
            type="number"
            min={Math.max(1, totalRegistered)}
            max={50000}
            className="input"
            value={maxCapacity}
            onChange={(e) => {
              setMaxCapacity(e.target.value);
              markDirty(true);
              setError("");
            }}
          />
          <span className="field-hint">
            Claimed: <strong>{totalRegistered}</strong> &bull; Tier allocation sum:{" "}
            <strong>{totalTierSeats}</strong> &bull; Remaining event seats:{" "}
            <strong>{remainingEventSeats}</strong>
          </span>
        </div>

        <div className="field-group">
          <label htmlFor="tkt-start">Registration Opens</label>
          <input
            id="tkt-start"
            type="datetime-local"
            className="input"
            value={regStart}
            onChange={(e) => {
              setRegStart(e.target.value);
              markDirty(true);
              setError("");
            }}
          />
        </div>

        <div className="field-group">
          <label htmlFor="tkt-end">Registration Closes</label>
          <input
            id="tkt-end"
            type="datetime-local"
            className="input"
            value={regEnd}
            onChange={(e) => {
              setRegEnd(e.target.value);
              markDirty(true);
              setError("");
            }}
          />
        </div>

        <div className="builder-save-bar">
          <div className="builder-save-meta">
            <span className={`builder-save-badge ${hasUnsavedChanges ? "is-dirty" : ""}`}>
              {hasUnsavedChanges ? "Unsaved changes" : "Saved in database"}
            </span>
          </div>
          <button type="submit" className="btn btn--primary btn--full" disabled={saving}>
            {saving ? "Saving Settings..." : "Save Capacity & Categories"}
          </button>
        </div>
      </section>

      <section className="card tickets-panel">
        <div className="tickets-categories-head">
          <div>
            <h2>Complimentary Ticket Categories ({categories.length})</h2>
            <p className="field-hint">Create distinct pass categories such as General Admission, Student Pass, or VIP Guest.</p>
          </div>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={handleSyncLeftSeats}
              disabled={syncingSeats || saving}
              title="Recalculate claimed & remaining seats from confirmed registrations"
            >
              <RefreshIcon size={14} />
              <span>{syncingSeats ? "Syncing..." : "Sync Left Seats"}</span>
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={addCategory}>
              <PlusIcon />
              <span>Add Category</span>
            </button>
          </div>
        </div>

        {categories.map((cat) => {
          const claimed = Number(cat.registeredCount || 0);
          const qty = Number(cat.quantity || 0);
          const pct = qty ? Math.min(100, Math.round((claimed / qty) * 100)) : 0;
          const tierRemaining = Math.max(0, qty - claimed);
          const effectiveRemaining = Math.min(remainingEventSeats, tierRemaining);

          return (
            <article
              key={cat.id}
              className="ticket-tier-card spotlight-card"
              onMouseMove={trackPointerSpotlight}
            >
              <div className="ticket-tier-card__top">
                <div className="field-group">
                  <label htmlFor={`tkt-name-${cat.id}`}>Category Name</label>
                  <input
                    id={`tkt-name-${cat.id}`}
                    className="input"
                    value={cat.name}
                    maxLength={80}
                    onChange={(e) => updateCategory(cat.id, { name: e.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor={`tkt-qty-${cat.id}`}>Seat Limit</label>
                  <input
                    id={`tkt-qty-${cat.id}`}
                    type="number"
                    min={Math.max(1, claimed)}
                    max={50000}
                    className="input"
                    value={cat.quantity}
                    onChange={(e) => updateCategory(cat.id, { quantity: e.target.value })}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  disabled={categories.length === 1 || claimed > 0}
                  title={claimed > 0 ? "Categories with confirmed registrations cannot be deleted" : "Delete category"}
                  aria-label={`Delete ${cat.name}`}
                  onClick={() => removeCategory(cat.id)}
                >
                  <TrashIcon />
                </button>
              </div>

              <div className="field-group">
                <label htmlFor={`tkt-desc-${cat.id}`}>Description</label>
                <input
                  id={`tkt-desc-${cat.id}`}
                  className="input"
                  value={cat.description || ""}
                  maxLength={260}
                  onChange={(e) => updateCategory(cat.id, { description: e.target.value })}
                  placeholder="Who is this pass for?"
                />
              </div>

              <div className="ticket-tier-card__meter">
                <div className="labels">
                  <span>{claimed} claimed</span>
                  <strong>{effectiveRemaining} remaining</strong>
                </div>
                <div className="bar">
                  <span style={{ transform: `scaleX(${pct / 100})` }} />
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </form>
  );
}
