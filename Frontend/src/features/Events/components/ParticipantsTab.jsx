import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { DownloadIcon, ExternalLinkIcon, SearchIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { useModalAccessibility } from "../../../hooks/useMotion";
import { sanitizeSlug } from "../../../utils/security";
import { exportEventParticipantsCsv, listEventParticipants } from "../event.api";

export default function ParticipantsTab({ event, onTotalCountChange }) {
  const { showToast } = usePlatform();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");

  const [participants, setParticipants] = useState([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [totalEventCount, setTotalEventCount] = useState(event?.claimedSeats ?? 0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [selected, setSelected] = useState(null);
  const detailDialogRef = useRef(null);
  useModalAccessibility(Boolean(selected), () => setSelected(null), detailDialogRef);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 220);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    async function fetchParticipants() {
      setLoading(true);
      setError("");
      try {
        const res = await listEventParticipants(event.id, {
          search: debouncedSearch,
          categoryId: categoryFilter,
          date: dateFilter,
        });
        if (cancelled) return;
        setParticipants(Array.isArray(res.participants) ? res.participants : []);
        setTotalMatches(Number(res.totalMatches ?? (res.participants?.length || 0)));
        const total = Number(res.totalEventParticipants ?? 0);
        setTotalEventCount(total);
        if (onTotalCountChange) onTotalCountChange(total);
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || "Could not load registered participants.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchParticipants();
    return () => {
      cancelled = true;
    };
  }, [event.id, debouncedSearch, categoryFilter, dateFilter, reloadTick, onTotalCountChange]);

  const hasActiveFilters = Boolean(search.trim() || categoryFilter !== "all" || dateFilter);

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCategoryFilter("all");
    setDateFilter("");
  };

  const handleExportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportEventParticipantsCsv(event.id, {
        search: debouncedSearch,
        categoryId: categoryFilter,
        date: dateFilter,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${sanitizeSlug(event.slug, "event")}-participants.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${participants.length} participant record${participants.length === 1 ? "" : "s"} to CSV.`);
    } catch (err) {
      let msg = "Could not export participants to CSV.";
      try {
        if (err?.response?.data instanceof Blob) {
          const parsed = JSON.parse(await err.response.data.text());
          if (parsed?.message) msg = parsed.message;
        } else if (err?.response?.data?.message) {
          msg = err.response.data.message;
        }
      } catch {
        // fallback message
      }
      showToast(msg, "danger");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="card" style={{ padding: "1.25rem" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "0.95rem",
          flexWrap: "wrap",
          gap: "0.65rem",
        }}
      >
        <div>
          <h3 style={{ fontSize: "1.02rem" }}>Registered Participants ({totalEventCount})</h3>
          <p className="field-hint">
            {loading
              ? "Loading attendee records..."
              : `Showing ${participants.length}${totalMatches > participants.length ? ` of ${totalMatches}` : ""} matching record${participants.length === 1 ? "" : "s"}. Select any attendee to inspect all submitted answers.`}
          </p>
        </div>

        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => setReloadTick((n) => n + 1)}
          disabled={loading}
        >
          {loading ? "Syncing..." : "Refresh Roster"}
        </button>
      </div>

      <div className="participants-toolbar">
        <div className="participants-toolbar__filters">
          <div style={{ position: "relative", minWidth: "min(220px, 100%)", flex: "1 1 220px" }}>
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
              aria-label="Search participants"
            />
          </div>

          <select
            className="select"
            style={{ width: "auto", minWidth: "min(165px, 100%)", flex: "1 1 160px" }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by ticket category"
          >
            <option value="all">All Categories</option>
            {(event.ticketCategories || []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="input"
            style={{ width: "auto", minWidth: "min(155px, 100%)" }}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by registration date"
          />

          {hasActiveFilters && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={clearFilters}>
              Clear Filters
            </button>
          )}
        </div>

        <button
          type="button"
          className="btn btn--teal btn--sm"
          onClick={handleExportCsv}
          disabled={loading || exporting}
        >
          <DownloadIcon />
          <span>{exporting ? "Exporting..." : `Export CSV (${participants.length})`}</span>
        </button>
      </div>

      {error && (
        <div className="auth-panel__alert auth-panel__alert--error" role="alert" style={{ marginBottom: "1rem" }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }} aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="skeleton-line" style={{ width: "100%", height: "2.25rem", borderRadius: "8px" }} />
          ))}
        </div>
      ) : participants.length === 0 ? (
        <div className="empty-state">
          <h3>{hasActiveFilters ? "No matching participants" : "No registrations yet"}</h3>
          <p>
            {hasActiveFilters
              ? "Try clearing search filters or picking another ticket category/date."
              : "Publish your event page and share its public link to collect attendee registrations."}
          </p>
          {hasActiveFilters && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={clearFilters}>
              Reset All Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="table-scroll participants-desktop-table">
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
                {participants.map((reg) => (
                  <tr
                    key={reg.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Inspect registration ${reg.registrationId} for ${reg.participantName}`}
                    onClick={() => setSelected(reg)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(reg);
                      }
                    }}
                  >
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

          <div className="participants-mobile-list">
            {participants.map((reg) => (
              <button
                key={reg.id}
                type="button"
                className="participant-mobile-card"
                onClick={() => setSelected(reg)}
              >
                <div className="participant-mobile-card__top">
                  <strong className="mono">{reg.registrationId}</strong>
                  <span className="badge badge--brand">{reg.ticketCategoryName}</span>
                </div>
                <div className="participant-mobile-card__name">{reg.participantName}</div>
                <div className="participant-mobile-card__meta">
                  <span>{reg.participantEmail}</span>
                  <span>{reg.participantPhone}</span>
                </div>
                <div className="participant-mobile-card__foot">
                  <span>Registered {new Date(reg.createdAt).toLocaleDateString()}</span>
                  <span className="link-hint">View Details &rarr;</span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {selected && (
        <div
          className="preview-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Participant details"
          onClick={() => setSelected(null)}
        >
          <div
            ref={detailDialogRef}
            tabIndex={-1}
            className="preview-modal-backdrop__inner anim-scale"
            style={{ maxWidth: 580 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="preview-modal-backdrop__bar">
              <div>
                <strong>{selected.participantName}</strong>
                <div className="mono" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                  {selected.registrationId} &bull; {selected.ticketCategoryName}
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <Link
                  to={`/ticket/${selected.registrationId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--ghost btn--sm"
                >
                  <ExternalLinkIcon size={14} />
                  <span>Pass</span>
                </Link>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setSelected(null)}>
                  Close
                </button>
              </div>
            </div>

            <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div className="participant-detail-core">
                <div>
                  <small>Email</small>
                  <strong>{selected.participantEmail}</strong>
                </div>
                <div>
                  <small>Phone</small>
                  <strong>{selected.participantPhone}</strong>
                </div>
                <div>
                  <small>Registered At</small>
                  <strong>{new Date(selected.createdAt).toLocaleString()}</strong>
                </div>
              </div>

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
                  <strong style={{ fontSize: "0.88rem", overflowWrap: "break-word" }}>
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
