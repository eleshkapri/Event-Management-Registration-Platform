import { LayoutIcon, TicketIcon, UsersIcon } from "../../../components/Icons";
import { useCountUp } from "../../../hooks/useMotion";
import { MOCK_DAILY_TREND } from "../../../services/mockData";
import { resetPointerSpotlight, trackPointerSpotlight } from "../../../utils/spotlight";

export default function AnalyticsOverviewTab({ event }) {
  const totalClaimed = event.ticketCategories.reduce((s, t) => s + t.registeredCount, 0);
  const seatsRemaining = Math.max(0, event.maxCapacity - totalClaimed);
  const fillPct = event.maxCapacity ? Math.round((totalClaimed / event.maxCapacity) * 100) : 0;

  const animClaimed = useCountUp(totalClaimed);
  const animRemaining = useCountUp(seatsRemaining);
  const animCategories = useCountUp(event.ticketCategories.length);

  const maxTrend = Math.max(...MOCK_DAILY_TREND.map((d) => d.count), 1);

  return (
    <div>
      <section className="analytics-grid">
        <article
          className="card card--interactive spotlight-card tilt-card kpi-card"
          onMouseMove={trackPointerSpotlight}
          onMouseLeave={resetPointerSpotlight}
        >
          <div>
            <p className="kpi-card__label">Total Registrations</p>
            <p className="kpi-card__value">{animClaimed}</p>
            <p className="kpi-card__sub">{fillPct}% of max capacity</p>
          </div>
          <span className="kpi-card__icon" aria-hidden="true">
            <UsersIcon />
          </span>
        </article>
        <article
          className="card card--interactive spotlight-card tilt-card kpi-card"
          onMouseMove={trackPointerSpotlight}
          onMouseLeave={resetPointerSpotlight}
        >
          <div>
            <p className="kpi-card__label">Seats Remaining</p>
            <p className="kpi-card__value">{animRemaining}</p>
            <p className="kpi-card__sub">Of {event.maxCapacity} total event capacity</p>
          </div>
          <span className="kpi-card__icon kpi-card__icon--teal" aria-hidden="true">
            <TicketIcon />
          </span>
        </article>
        <article
          className="card card--interactive spotlight-card tilt-card kpi-card"
          onMouseMove={trackPointerSpotlight}
          onMouseLeave={resetPointerSpotlight}
        >
          <div>
            <p className="kpi-card__label">Ticket Categories</p>
            <p className="kpi-card__value">{animCategories}</p>
            <p className="kpi-card__sub">Active free tiers</p>
          </div>
          <span className="kpi-card__icon kpi-card__icon--neutral" aria-hidden="true">
            <LayoutIcon />
          </span>
        </article>
      </section>

      <div className="analytics-panels">
        <section
          className="card spotlight-card"
          style={{ padding: "1.25rem" }}
          onMouseMove={trackPointerSpotlight}
        >
          <h3 style={{ fontSize: "1.02rem", marginBottom: "0.9rem" }}>Registrations per Ticket Category</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {event.ticketCategories.map((t) => {
              const pct = t.quantity ? Math.min(100, Math.round((t.registeredCount / t.quantity) * 100)) : 0;
              return (
                <div key={t.id}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem", marginBottom: "0.3rem" }}>
                    <strong>{t.name}</strong>
                    <span className="mono">
                      {t.registeredCount} / {t.quantity} ({Math.max(0, t.quantity - t.registeredCount)} left)
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: "var(--bg-subtle)", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: "100%",
                        background: "linear-gradient(90deg, var(--accent-primary), var(--accent-brand))",
                        borderRadius: 999,
                        transition: "width 0.45s cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section
          className="card spotlight-card"
          style={{ padding: "1.25rem" }}
          onMouseMove={trackPointerSpotlight}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
            <h3 style={{ fontSize: "1.02rem" }}>Registrations Over Time</h3>
            <span className="badge badge--teal">7-day trend</span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${MOCK_DAILY_TREND.length}, 1fr)`,
              gap: "0.55rem",
              alignItems: "end",
              height: 150,
              paddingTop: "1rem",
            }}
          >
            {MOCK_DAILY_TREND.map((item) => {
              const heightPct = Math.round((item.count / maxTrend) * 100);
              return (
                <div key={item.day} className="analytics-bar-col">
                  <span className="analytics-bar-count">{item.count}</span>
                  <div
                    className="analytics-bar-fill"
                    style={{ height: `${Math.max(heightPct, 12)}%` }}
                  />
                  <span style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>{item.day}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
