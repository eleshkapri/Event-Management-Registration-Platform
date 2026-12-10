import { useState } from "react";
import { PlusIcon, TrashIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import "../style/tickets.scss";

export default function TicketsTab({ event }) {
  const { updateTicketSettings, showToast } = usePlatform();
  const [maxCapacity, setMaxCapacity] = useState(event.maxCapacity || 200);
  const [regStart, setRegStart] = useState(event.registrationStartDate || "");
  const [regEnd, setRegEnd] = useState(event.registrationEndDate || "");
  const [categories, setCategories] = useState(event.ticketCategories || []);

  const totalTierSeats = categories.reduce((s, c) => s + Number(c.quantity || 0), 0);
  const totalRegistered = categories.reduce((s, c) => s + Number(c.registeredCount || 0), 0);

  const addCategory = () => {
    setCategories((prev) => [
      ...prev,
      {
        id: `tkt_${Date.now()}`,
        name: "New Pass",
        description: "Complimentary admission pass",
        quantity: 50,
        registeredCount: 0,
      },
    ]);
  };

  const updateCategory = (id, patch) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const saveSettings = (e) => {
    e.preventDefault();
    updateTicketSettings(event.id, {
      ticketCategories: categories,
      maxCapacity,
      registrationStartDate: regStart,
      registrationEndDate: regEnd,
    });
    showToast("Ticket categories & capacity limits updated!");
  };

  return (
    <form className="tickets-grid" onSubmit={saveSettings}>
      <section className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div>
          <h2 style={{ fontSize: "1.08rem" }}>Capacity &amp; Window</h2>
          <p className="field-hint">
            All registrations are complimentary. Registration closes automatically when capacity reaches zero or the closing deadline passes.
          </p>
        </div>

        <div className="field-group">
          <label htmlFor="tkt-max-cap">Maximum Event Registration Limit</label>
          <input
            id="tkt-max-cap"
            type="number"
            min={totalRegistered}
            className="input"
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(Number(e.target.value))}
          />
          <span className="field-hint">
            Currently claimed: <strong>{totalRegistered}</strong> &bull; Tier allocation sum:{" "}
            <strong>{totalTierSeats}</strong>
          </span>
        </div>

        <div className="field-group">
          <label htmlFor="tkt-start">Registration Opens</label>
          <input
            id="tkt-start"
            type="datetime-local"
            className="input"
            value={regStart}
            onChange={(e) => setRegStart(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="tkt-end">Registration Closes</label>
          <input
            id="tkt-end"
            type="datetime-local"
            className="input"
            value={regEnd}
            onChange={(e) => setRegEnd(e.target.value)}
          />
        </div>

        <button type="submit" className="btn btn--primary btn--full">
          Save Capacity &amp; Categories
        </button>
      </section>

      <section className="card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.95rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
          <div>
            <h2 style={{ fontSize: "1.08rem" }}>Complimentary Ticket Categories ({categories.length})</h2>
            <p className="field-hint">Create distinct pass categories such as General Admission, Student Pass, or VIP Guest.</p>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={addCategory}>
            <PlusIcon />
            <span>Add Category</span>
          </button>
        </div>

        {categories.map((cat) => {
          const pct = cat.quantity ? Math.min(100, Math.round((cat.registeredCount / cat.quantity) * 100)) : 0;
          const remaining = Math.max(0, cat.quantity - cat.registeredCount);

          return (
            <article
              key={cat.id}
              className="ticket-tier-card spotlight-card"
              onMouseMove={trackPointerSpotlight}
            >
              <div className="ticket-tier-card__top">
                <div className="field-group">
                  <label>Category Name</label>
                  <input
                    className="input"
                    value={cat.name}
                    onChange={(e) => updateCategory(cat.id, { name: e.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label>Seat Limit</label>
                  <input
                    type="number"
                    min={cat.registeredCount || 1}
                    className="input"
                    value={cat.quantity}
                    onChange={(e) => updateCategory(cat.id, { quantity: Number(e.target.value) })}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  disabled={categories.length === 1 || cat.registeredCount > 0}
                  title={cat.registeredCount > 0 ? "Categories with confirmed registrations cannot be deleted" : "Delete category"}
                  onClick={() => setCategories((p) => p.filter((x) => x.id !== cat.id))}
                >
                  <TrashIcon />
                </button>
              </div>

              <div className="field-group">
                <label>Description</label>
                <input
                  className="input"
                  value={cat.description || ""}
                  onChange={(e) => updateCategory(cat.id, { description: e.target.value })}
                  placeholder="Who is this pass for?"
                />
              </div>

              <div className="ticket-tier-card__meter">
                <div className="labels">
                  <span>{cat.registeredCount} claimed</span>
                  <strong>{remaining} remaining</strong>
                </div>
                <div className="bar">
                  <span style={{ width: `${pct}%` }} />
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </form>
  );
}
