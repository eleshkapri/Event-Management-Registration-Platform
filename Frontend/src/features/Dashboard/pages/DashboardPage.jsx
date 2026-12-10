import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  CalendarIcon,
  CopyIcon,
  ExternalLinkIcon,
  PlusIcon,
  TicketIcon,
  UsersIcon,
} from "../../../components/Icons";
import OrgShell from "../../../components/OrgShell";
import { usePlatform } from "../../../context/platformContext";
import { useCountUp, useScrollReveal } from "../../../hooks/useMotion";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { resetPointerSpotlight, trackPointerSpotlight } from "../../../utils/spotlight";
import "../style/dashboard.scss";

export default function DashboardPage() {
  const { events, registrations, showToast } = usePlatform();
  const [filterTab, setFilterTab] = useState("upcoming");

  const todayStr = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const totalEvents = events.length;
    const activeEvents = events.filter((e) => e.status === "published").length;
    const totalRegs = events.reduce(
      (sum, ev) => sum + ev.ticketCategories.reduce((s, t) => s + t.registeredCount, 0),
      0
    );
    return { totalEvents, activeEvents, totalRegs };
  }, [events]);

  const animEvents = useCountUp(stats.totalEvents);
  const animActive = useCountUp(stats.activeEvents);
  const animRegs = useCountUp(stats.totalRegs);

  const filteredEvents = useMemo(() => {
    if (filterTab === "upcoming") {
      return events.filter((e) => e.date >= todayStr && e.status !== "closed");
    }
    if (filterTab === "past") {
      return events.filter((e) => e.date < todayStr || e.status === "closed");
    }
    return events;
  }, [events, filterTab, todayStr]);

  useScrollReveal(`${filterTab}-${filteredEvents.length}-${registrations.length}`);

  const copyPublicLink = async (slug) => {
    const url = `${window.location.origin}/event/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Event registration link copied to clipboard.");
    } catch {
      showToast("Ready to share event registration link.");
    }
  };

  return (
    <OrgShell
      title="Organization Dashboard"
      subtitle="Monitor your event portfolio, live landing pages, and attendee registrations."
      actions={
        <Link to="/events/new" className="btn btn--primary btn--sm">
          <PlusIcon />
          <span>Create New Event</span>
        </Link>
      }
    >
      {/* KPI Cards */}
      <section className="dash-kpis" aria-label="Organization metrics">
        <article
          className="card card--interactive spotlight-card tilt-card kpi-card anim-enter"
          style={{ "--stagger": "0ms" }}
          onMouseMove={trackPointerSpotlight}
          onMouseLeave={resetPointerSpotlight}
        >
          <div>
            <p className="kpi-card__label">Total Events Created</p>
            <p className="kpi-card__value">{animEvents}</p>
            <p className="kpi-card__sub">Across draft, live, and archived events</p>
          </div>
          <div className="kpi-card__icon kpi-card__icon--neutral">
            <CalendarIcon />
          </div>
        </article>

        <article
          className="card card--interactive spotlight-card tilt-card kpi-card anim-enter"
          style={{ "--stagger": "80ms" }}
          onMouseMove={trackPointerSpotlight}
          onMouseLeave={resetPointerSpotlight}
        >
          <div>
            <p className="kpi-card__label">Total Active Events</p>
            <p className="kpi-card__value">{animActive}</p>
            <p className="kpi-card__sub">Published and accepting registrations</p>
          </div>
          <div className="kpi-card__icon kpi-card__icon--teal">
            <TicketIcon />
          </div>
        </article>

        <article
          className="card card--interactive spotlight-card tilt-card kpi-card anim-enter"
          style={{ "--stagger": "160ms" }}
          onMouseMove={trackPointerSpotlight}
          onMouseLeave={resetPointerSpotlight}
        >
          <div>
            <p className="kpi-card__label">Total Registrations</p>
            <p className="kpi-card__value">{animRegs}</p>
            <p className="kpi-card__sub">Confirmed attendees across all tiers</p>
          </div>
          <div className="kpi-card__icon">
            <UsersIcon />
          </div>
        </article>
      </section>

      <div className="dash-grid">
        {/* Events List */}
        <section className="anim-enter" style={{ "--stagger": "180ms" }}>
          <div className="dash-section-head">
            <h2>Your Events</h2>
            <div className="dash-tabs" role="tablist">
              <button
                type="button"
                className={filterTab === "upcoming" ? "is-active" : ""}
                onClick={() => setFilterTab("upcoming")}
              >
                Upcoming
              </button>
              <button
                type="button"
                className={filterTab === "past" ? "is-active" : ""}
                onClick={() => setFilterTab("past")}
              >
                Past &amp; Closed
              </button>
              <button
                type="button"
                className={filterTab === "all" ? "is-active" : ""}
                onClick={() => setFilterTab("all")}
              >
                All ({events.length})
              </button>
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="card empty-state">
              <h3>No events in this view</h3>
              <p>Create a new event to design its landing page, dynamic form, and free ticket tiers.</p>
              <Link to="/events/new" className="btn btn--primary btn--sm">
                <PlusIcon />
                <span>Create New Event</span>
              </Link>
            </div>
          ) : (
            <div className="event-cards-list">
              {filteredEvents.map((ev, idx) => {
                const claimed = ev.ticketCategories.reduce((s, t) => s + t.registeredCount, 0);
                const pct = ev.maxCapacity ? Math.min(100, Math.round((claimed / ev.maxCapacity) * 100)) : 0;

                return (
                  <article
                    key={ev.id}
                    className="card card--interactive spotlight-card event-row-card"
                    data-reveal="true"
                    style={{ "--reveal-delay": `${Math.min(idx * 65, 220)}ms` }}
                    onMouseMove={trackPointerSpotlight}
                  >
                    <div className="event-row-card__media">
                      <img src={ev.bannerUrl || "/images/hero-auditorium.jpg"} alt={ev.name} />
                    </div>

                    <div className="event-row-card__body">
                      <div className="event-row-card__top">
                        <div>
                          <h3>{ev.name}</h3>
                          <div className="meta-line">
                            <span>
                              {formatEventDate(ev.date, { short: true })} &bull;{" "}
                              {formatTimeRange(ev.startTime, ev.endTime)}
                            </span>
                            <span>{ev.mode === "online" ? "Online Stream" : ev.venue}</span>
                            <span className="badge badge--neutral">{ev.category}</span>
                          </div>
                        </div>
                        <span className={`badge badge--${ev.status}`}>
                          {ev.status === "published" && <span className="live-pulse-dot" />}
                          {ev.status.charAt(0).toUpperCase() + ev.status.slice(1)}
                        </span>
                      </div>

                      <div className="event-row-card__progress">
                        <div className="progress-labels">
                          <span>
                            <strong>{claimed}</strong> / {ev.maxCapacity} seats claimed
                          </span>
                          <span>{pct}% filled</span>
                        </div>
                        <div className="progress-track">
                          <span style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <div className="event-row-card__actions">
                        <Link to={`/events/${ev.id}/manage`} className="btn btn--primary btn--sm">
                          Manage &amp; Builder
                        </Link>
                        <Link to={`/event/${ev.slug}`} className="btn btn--secondary btn--sm">
                          <ExternalLinkIcon />
                          <span>Public Page</span>
                        </Link>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => copyPublicLink(ev.slug)}
                        >
                          <CopyIcon />
                          <span>Copy URL</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Registrations */}
        <aside
          className="card spotlight-card recent-panel anim-enter"
          style={{ "--stagger": "240ms" }}
          onMouseMove={trackPointerSpotlight}
        >
          <div className="dash-section-head" style={{ marginBottom: 0 }}>
            <h2>Recent Registrations</h2>
            <span className="badge badge--teal">{registrations.length} latest</span>
          </div>

          <div className="recent-panel__list">
            {registrations.slice(0, 6).map((reg) => (
              <div key={reg.id} className="recent-reg-item">
                <div className="recent-reg-item__top">
                  <strong>{reg.participantName}</strong>
                  <span className="badge badge--brand">{reg.ticketCategoryName}</span>
                </div>
                <div className="recent-reg-item__meta">
                  <span>{reg.eventName}</span>
                  <span className="mono">{reg.registrationId}</span>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </OrgShell>
  );
}
