import { useEffect, useState } from "react";
import CountUpNumber from "../../../components/CountUpNumber";
import { LayoutIcon, RefreshIcon, TicketIcon, UsersIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { resetPointerSpotlight, trackPointerSpotlight } from "../../../utils/spotlight";
import { getEventAnalytics, syncEventTicketsApi } from "../event.api";

export default function AnalyticsOverviewTab({ event, onEventUpdated }) {
  const { showToast } = usePlatform();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncingSeats, setSyncingSeats] = useState(false);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadStats() {
      setLoading(true);
      setError("");
      try {
        const res = await getEventAnalytics(event.id);
        if (!cancelled) {
          setAnalytics(res.analytics);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || "Could not load live event analytics.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadStats();
    return () => {
      cancelled = true;
    };
  }, [event.id, reloadTick]);

  const handleSyncSeats = async () => {
    if (syncingSeats) return;
    setSyncingSeats(true);
    setError("");
    try {
      const res = await syncEventTicketsApi(event.id);
      if (res?.event) {
        onEventUpdated?.(res.event);
      }
      setReloadTick((n) => n + 1);
      showToast(res?.message || "Left seat counts synchronized with confirmed registrations.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not synchronize event seat counts.";
      setError(msg);
      showToast(msg, "danger");
    } finally {
      setSyncingSeats(false);
    }
  };

  const fallbackClaimed = (event.ticketCategories || []).reduce(
    (s, t) => s + (Number(t.registeredCount) || 0),
    0
  );
  const totalClaimed = analytics?.totalRegistrations ?? fallbackClaimed;
  const maxCapacity = analytics?.maxCapacity ?? (Number(event.maxCapacity) || 0);
  const seatsRemaining = analytics?.seatsRemaining ?? Math.max(0, maxCapacity - totalClaimed);
  const fillPct =
    analytics?.fillPercentage ??
    (maxCapacity ? Math.min(100, Math.round((totalClaimed / maxCapacity) * 100)) : 0);

  const categories = analytics?.categoryBreakdown || (event.ticketCategories || []);
  const trend = analytics?.registrationsOverTime || [];
  const maxTrend = Math.max(...trend.map((d) => d.count), 1);

  return (
    <div>
      {error && (
        <div
          className="auth-panel__alert auth-panel__alert--error"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1rem" }}
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setReloadTick((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}

      <section className="analytics-grid">
        {loading && !analytics ? (
          [0, 1, 2].map((idx) => (
            <article key={idx} className="card kpi-card kpi-card--skeleton" aria-hidden="true">
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                <div className="skeleton-line" style={{ width: "55%" }} />
                <div className="skeleton-line" style={{ width: "36%", height: "1.8rem" }} />
                <div className="skeleton-line" style={{ width: "78%" }} />
              </div>
              <div className="skeleton-line" style={{ width: 40, height: 40, borderRadius: "0.75rem" }} />
            </article>
          ))
        ) : (
          <>
            <article
              className="card card--interactive spotlight-card tilt-card kpi-card anim-enter"
              style={{ "--stagger": "0ms" }}
              onMouseMove={trackPointerSpotlight}
              onMouseLeave={resetPointerSpotlight}
            >
              <div>
                <p className="kpi-card__label">Total Registrations</p>
                <p className="kpi-card__value">
                  <CountUpNumber value={totalClaimed} />
                </p>
                <p className="kpi-card__sub">{fillPct}% of max capacity</p>
              </div>
              <div className="kpi-card__icon" aria-hidden="true">
                <UsersIcon />
              </div>
            </article>

            <article
              className="card card--interactive spotlight-card tilt-card kpi-card anim-enter"
              style={{ "--stagger": "70ms" }}
              onMouseMove={trackPointerSpotlight}
              onMouseLeave={resetPointerSpotlight}
            >
              <div>
                <p className="kpi-card__label">Seats Remaining</p>
                <p className="kpi-card__value">
                  <CountUpNumber value={seatsRemaining} />
                </p>
                <p className="kpi-card__sub">Of {maxCapacity} total event capacity</p>
              </div>
              <div className="kpi-card__icon kpi-card__icon--teal" aria-hidden="true">
                <TicketIcon />
              </div>
            </article>

            <article
              className="card card--interactive spotlight-card tilt-card kpi-card anim-enter"
              style={{ "--stagger": "140ms" }}
              onMouseMove={trackPointerSpotlight}
              onMouseLeave={resetPointerSpotlight}
            >
              <div>
                <p className="kpi-card__label">Ticket Categories</p>
                <p className="kpi-card__value">
                  <CountUpNumber value={categories.length} />
                </p>
                <p className="kpi-card__sub">Active free tiers</p>
              </div>
              <div className="kpi-card__icon kpi-card__icon--neutral" aria-hidden="true">
                <LayoutIcon />
              </div>
            </article>
          </>
        )}
      </section>

      <div className="analytics-panels">
        <section className="card" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem", gap: "0.5rem", flexWrap: "wrap" }}>
            <h3 style={{ fontSize: "1.02rem" }}>Registrations per Ticket Category</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={handleSyncSeats}
                disabled={syncingSeats || loading}
                title="Recalculate claimed & remaining seats directly from confirmed registrations"
              >
                <RefreshIcon size={13} />
                <span>{syncingSeats ? "Syncing Seats..." : "Sync Left Seats"}</span>
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setReloadTick((n) => n + 1)}
                disabled={loading || syncingSeats}
              >
                {loading ? "Refreshing..." : "Refresh Stats"}
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {categories.map((t) => {
              const claimed = Number(t.registeredCount) || 0;
              const qty = Number(t.quantity) || 0;
              const pct = t.fillPct ?? (qty ? Math.min(100, Math.round((claimed / qty) * 100)) : 0);
              const left = t.remaining ?? Math.max(0, qty - claimed);
              return (
                <div key={t.id}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "0.84rem",
                      marginBottom: "0.3rem",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <strong>{t.name}</strong>
                    <span className="mono">
                      {claimed} / {qty} ({left} left)
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: "var(--bg-subtle)", overflow: "hidden" }}>
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        background: "linear-gradient(90deg, var(--accent-primary), var(--accent-brand))",
                        borderRadius: 999,
                        transformOrigin: "left center",
                        transform: `scaleX(${pct / 100})`,
                        transition: "transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem", gap: "0.5rem", flexWrap: "wrap" }}>
            <h3 style={{ fontSize: "1.02rem" }}>Registrations Over Time</h3>
            <span className="badge badge--teal">{loading ? "Syncing..." : "Live Activity"}</span>
          </div>

          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem", paddingTop: "0.5rem" }}>
              <div className="skeleton-line" style={{ width: "90%", height: "1.2rem" }} />
              <div className="skeleton-line" style={{ width: "75%", height: "1.2rem" }} />
              <div className="skeleton-line" style={{ width: "60%", height: "1.2rem" }} />
            </div>
          ) : trend.length === 0 ? (
            <div className="empty-state" style={{ padding: "1.5rem 1rem" }}>
              <p>No time-series registrations recorded yet.</p>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))`,
                gap: "0.5rem",
                alignItems: "end",
                height: 155,
                paddingTop: "1rem",
              }}
            >
              {trend.map((item) => {
                const heightPct = item.count > 0 ? Math.max(Math.round((item.count / maxTrend) * 100), 14) : 6;
                return (
                  <div key={item.date} className="analytics-bar-col">
                    <span className="analytics-bar-count">{item.count}</span>
                    <div
                      className="analytics-bar-fill"
                      style={{
                        height: `${heightPct}%`,
                        opacity: item.count > 0 ? 1 : 0.28,
                      }}
                    />
                    <span style={{ fontSize: "0.68rem", color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                      {item.day}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
