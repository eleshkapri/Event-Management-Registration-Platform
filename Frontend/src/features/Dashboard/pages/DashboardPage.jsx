import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import CountUpNumber from "../../../components/CountUpNumber";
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
import { useScrollReveal } from "../../../hooks/useMotion";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { safeMediaSrc } from "../../../utils/security";
import { resetPointerSpotlight, trackPointerSpotlight } from "../../../utils/spotlight";
import { getDashboardSummary } from "../dashboard.api";
import "../style/dashboard.scss";

export default function DashboardPage() {
  const { showToast } = usePlatform();
  const [filterTab, setFilterTab] = useState("live");
  const [archiveSubTab, setArchiveSubTab] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [summary, setSummary] = useState({
    stats: { totalEvents: 0, activeEvents: 0, totalRegistrations: 0 },
    events: [],
    recentRegistrations: [],
  });

  useEffect(() => {
    let active = true;

    async function fetchSummary() {
      try {
        const data = await getDashboardSummary();
        if (!active) return;
        setSummary({
          stats: data?.stats || { totalEvents: 0, activeEvents: 0, totalRegistrations: 0 },
          events: Array.isArray(data?.events) ? data.events : [],
          recentRegistrations: Array.isArray(data?.recentRegistrations) ? data.recentRegistrations : [],
        });
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.message || "Failed to load organization dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchSummary();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const handleRetry = () => {
    setError("");
    setLoading(true);
    setRefreshKey((k) => k + 1);
  };

  const { liveCount, filteredEvents } = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const now = new Date();
    const checkPast = (e) => {
      if (typeof e.isPast === "boolean") return e.isPast;
      return (
        e.date < todayStr ||
        e.status === "closed" ||
        e.status === "cancelled" ||
        e.status === "takedown"
      );
    };
    const checkLive = (e) => {
      if (typeof e.isLive === "boolean") return e.isLive;
      const startDt = e.registrationStartDate ? new Date(e.registrationStartDate) : null;
      const notYetOpen = Boolean(startDt && !Number.isNaN(startDt.getTime()) && now < startDt);
      return e.status === "published" && !checkPast(e) && !notYetOpen;
    };
    const checkUpcoming = (e) => {
      if (typeof e.isUpcoming === "boolean") return e.isUpcoming;
      return !checkPast(e) && !checkLive(e);
    };

    const liveItems = summary.events.filter(checkLive);
    let nextFiltered = summary.events;
    if (filterTab === "live") {
      nextFiltered = liveItems;
    } else if (filterTab === "past_upcoming") {
      if (archiveSubTab === "upcoming") {
        nextFiltered = summary.events.filter(checkUpcoming);
      } else if (archiveSubTab === "past") {
        nextFiltered = summary.events.filter(checkPast);
      } else {
        nextFiltered = summary.events.filter((e) => !checkLive(e));
      }
    }
    return { liveCount: liveItems.length, filteredEvents: nextFiltered };
  }, [summary.events, filterTab, archiveSubTab]);

  useScrollReveal(`${loading}-${filterTab}-${archiveSubTab}-${filteredEvents.length}-${summary.recentRegistrations.length}`);

  const copyPublicLink = async (slug) => {
    const url = `${window.location.origin}/event/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Event registration link copied to clipboard.");
    } catch {
      showToast("Could not copy automatically. Open Public Page to copy from browser.", "warning");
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
        {loading ? (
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
                <p className="kpi-card__label">Total Events Created</p>
                <p className="kpi-card__value">
                  <CountUpNumber value={summary.stats.totalEvents} />
                </p>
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
                <p className="kpi-card__value">
                  <CountUpNumber value={summary.stats.activeEvents} />
                </p>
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
                <p className="kpi-card__value">
                  <CountUpNumber value={summary.stats.totalRegistrations} />
                </p>
                <p className="kpi-card__sub">Confirmed attendees across all tiers</p>
              </div>
              <div className="kpi-card__icon">
                <UsersIcon />
              </div>
            </article>
          </>
        )}
      </section>

      {error && !loading && (
        <div className="card dash-error-banner" role="alert">
          <div>
            <strong>Could not load dashboard metrics</strong>
            <p>{error}</p>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleRetry}>
            Retry
          </button>
        </div>
      )}

      <div className="dash-grid">
        {/* Events List */}
        <section className="anim-enter" style={{ "--stagger": "180ms" }}>
          <div className="dash-section-head">
            <h2>Your Events</h2>
            <div className="dash-tabs" role="tablist" aria-label="Filter events">
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === "live"}
                className={filterTab === "live" ? "is-active" : ""}
                onClick={() => setFilterTab("live")}
              >
                Live Events ({liveCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === "past_upcoming"}
                className={filterTab === "past_upcoming" ? "is-active" : ""}
                onClick={() => setFilterTab("past_upcoming")}
              >
                Past &amp; Upcoming
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === "all"}
                className={filterTab === "all" ? "is-active" : ""}
                onClick={() => setFilterTab("all")}
              >
                All ({summary.events.length})
              </button>
            </div>
          </div>

          {filterTab === "past_upcoming" && (
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.9rem" }} role="group" aria-label="Upcoming or past filter">
              <button
                type="button"
                className={`btn btn--xs ${archiveSubTab === "all" ? "btn--primary" : "btn--ghost"}`}
                onClick={() => setArchiveSubTab("all")}
              >
                Draft &amp; Past
              </button>
              <button
                type="button"
                className={`btn btn--xs ${archiveSubTab === "upcoming" ? "btn--primary" : "btn--ghost"}`}
                onClick={() => setArchiveSubTab("upcoming")}
              >
                All Upcoming
              </button>
              <button
                type="button"
                className={`btn btn--xs ${archiveSubTab === "past" ? "btn--primary" : "btn--ghost"}`}
                onClick={() => setArchiveSubTab("past")}
              >
                Past &amp; Closed
              </button>
            </div>
          )}

          {loading ? (
            <div className="event-cards-list" aria-hidden="true">
              {[0, 1].map((idx) => (
                <article key={idx} className="card event-row-card event-row-card--skeleton">
                  <div className="event-row-card__media skeleton-line" style={{ height: "100%", borderRadius: 0 }} />
                  <div className="event-row-card__body">
                    <div className="skeleton-line" style={{ width: "68%", height: "1.1rem" }} />
                    <div className="skeleton-line" style={{ width: "84%" }} />
                    <div className="skeleton-line" style={{ width: "45%" }} />
                  </div>
                </article>
              ))}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="card empty-state">
              <h3>
                {summary.events.length === 0 ? "No events created yet" : "No events in this view"}
              </h3>
              <p>
                {summary.events.length === 0
                  ? "Launch your first event to customize its landing page, dynamic form, and complimentary ticket categories."
                  : "Switch to Past & Upcoming or All Events, or launch a new event."}
              </p>
              <Link to="/events/new" className="btn btn--primary btn--sm">
                <PlusIcon />
                <span>Create New Event</span>
              </Link>
            </div>
          ) : (
            <div className="event-cards-list">
              {filteredEvents.map((ev, idx) => {
                const claimed =
                  ev.claimedSeats ??
                  (ev.ticketCategories || []).reduce((s, t) => s + (t.registeredCount || 0), 0);
                const pct = ev.maxCapacity
                  ? Math.min(100, Math.round((claimed / ev.maxCapacity) * 100))
                  : 0;

                return (
                  <article
                    key={ev.id}
                    className="card card--interactive spotlight-card event-row-card"
                    data-reveal="true"
                    style={{ "--reveal-delay": `${Math.min(idx * 65, 220)}ms` }}
                    onMouseMove={trackPointerSpotlight}
                  >
                    <div className="event-row-card__media">
                      <img
                        src={safeMediaSrc(ev.bannerUrl, "/images/hero-auditorium.jpg")}
                        alt={ev.name}
                        loading="lazy"
                        decoding="async"
                      />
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
                            <span>
                              {ev.mode === "online"
                                ? "Online Stream"
                                : ev.mode === "hybrid"
                                  ? `${ev.venue || "Venue TBA"} (Hybrid)`
                                  : ev.venue || "Venue TBA"}
                            </span>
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
                          <span style={{ transform: `scaleX(${pct / 100})` }} />
                        </div>
                      </div>

                      <div className="event-row-card__actions">
                        <Link
                          to={`/events/${ev.id}/manage`}
                          state={{ fallbackSlug: ev.slug }}
                          className="btn btn--primary btn--sm"
                        >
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
            <span className="badge badge--teal">{summary.recentRegistrations.length} latest</span>
          </div>

          {loading ? (
            <div className="recent-panel__list" aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="recent-reg-item">
                  <div className="skeleton-line" style={{ width: "65%" }} />
                  <div className="skeleton-line" style={{ width: "85%" }} />
                </div>
              ))}
            </div>
          ) : summary.recentRegistrations.length === 0 ? (
            <div className="recent-empty">
              <p>No attendee registrations yet.</p>
              <span>Publish an event and share its public link to see incoming passes here.</span>
            </div>
          ) : (
            <div className="recent-panel__list">
              {summary.recentRegistrations.slice(0, 6).map((reg) => (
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
          )}
        </aside>
      </div>
    </OrgShell>
  );
}
