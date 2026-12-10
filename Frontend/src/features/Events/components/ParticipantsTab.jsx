import { useMemo, useState } from "react";
import { DownloadIcon, SearchIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { sanitizeSlug } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";

function csvCell(val) {
  const str = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function ParticipantsTab({ event }) {
  const { registrations, showToast } = usePlatform();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [selected, setSelected] = useState(null);

  const eventRegs = useMemo(
    () => registrations.filter((r) => r.eventId === event.id),
    [registrations, event.id]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eventRegs.filter((r) => {
      const matchesQuery =
        !q ||
        r.participantName.toLowerCase().includes(q) ||
        r.participantEmail.toLowerCase().includes(q) ||
        r.participantPhone.toLowerCase().includes(q) ||
        r.registrationId.toLowerCase().includes(q);
      const matchesCat = categoryFilter === "all" || r.ticketCategoryId === categoryFilter;
      const matchesDate = !dateFilter || r.createdAt.slice(0, 10) === dateFilter;
      return matchesQuery && matchesCat && matchesDate;
    });
  }, [eventRegs, search, categoryFilter, dateFilter]);

  const exportCsv = () => {
    const dynamicCols = (event.formFields || []).map((f) => f.label);
    const headers = ["Registration ID", "Ticket Category", "Registered At", ...dynamicCols];
    const rows = filtered.map((r) => [
      csvCell(r.registrationId),
      csvCell(r.ticketCategoryName),
      csvCell(new Date(r.createdAt).toLocaleString()),
      ...dynamicCols.map((col) => csvCell(r.answers?.[col] ?? "")),
    ]);
    const csvContent = [headers.map(csvCell).join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitizeSlug(event.slug, "event")}-participants.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} participants to CSV.`);
  };

  return (
    <section
      className="card spotlight-card"
      style={{ padding: "1.25rem" }}
      onMouseMove={trackPointerSpotlight}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem", flexWrap: "wrap", gap: "0.5rem" }}>
        <div>
          <h3 style={{ fontSize: "1.02rem" }}>Registered Participants</h3>
          <p className="field-hint">
            Showing {filtered.length} matching record{filtered.length === 1 ? "" : "s"}. Click any attendee row to view all submitted answers.
          </p>
        </div>
      </div>

      <div className="participants-toolbar">
        <div className="participants-toolbar__filters">
          <div style={{ position: "relative", minWidth: "min(240px, 100%)", flex: "1 1 220px" }}>
            <SearchIcon
              style={{
                width: 16,
                height: 16,
                position: "absolute",
                left: "0.75rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: "2.2rem" }}
              placeholder="Search name, email, phone, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select"
            style={{ width: "auto", minWidth: "min(170px, 100%)", flex: "1 1 160px" }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by ticket category"
          >
            <option value="all">All Categories</option>
            {event.ticketCategories.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="input"
            style={{ width: "auto" }}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by registration date"
          />
        </div>

        <button type="button" className="btn btn--teal btn--sm" onClick={exportCsv}>
          <DownloadIcon />
          <span>Export CSV ({filtered.length})</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No matching participants</h3>
          <p>Try clearing search filters or share your public registration URL.</p>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Registration ID</th>
                <th>Participant</th>
                <th>Phone</th>
                <th>Ticket Category</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((reg) => (
                <tr key={reg.id} onClick={() => setSelected(reg)}>
                  <td className="mono">{reg.registrationId}</td>
                  <td>
                    <strong>{reg.participantName}</strong>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {reg.participantEmail}
                    </div>
                  </td>
                  <td>{reg.participantPhone}</td>
                  <td>
                    <span className="badge badge--brand">{reg.ticketCategoryName}</span>
                  </td>
                  <td>{new Date(reg.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="preview-modal-backdrop" role="dialog" aria-modal="true" aria-label="Participant details">
          <div className="preview-modal-backdrop__inner anim-scale" style={{ maxWidth: 560 }}>
            <div className="preview-modal-backdrop__bar">
              <div>
                <strong>{selected.participantName}</strong>
                <div className="mono" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                  {selected.registrationId} &bull; {selected.ticketCategoryName}
                </div>
              </div>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {Object.entries(selected.answers || {}).map(([k, v]) => (
                <div
                  key={k}
                  style={{
                    padding: "0.7rem 0.85rem",
                    borderRadius: "8px",
                    background: "var(--bg-elevated)",
                    border: "1px solid var(--border-default)",
                  }}
                >
                  <small style={{ display: "block", fontSize: "0.72rem", color: "var(--text-muted)", fontWeight: 700 }}>
                    {k}
                  </small>
                  <strong style={{ fontSize: "0.88rem" }}>
                    {Array.isArray(v) ? v.join(", ") : String(v)}
                  </strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
