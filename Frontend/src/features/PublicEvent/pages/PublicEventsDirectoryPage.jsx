import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowRightIcon, CalendarIcon, MapPinIcon, TicketIcon } from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import Toast from "../../../components/Toast";
import { useScrollReveal } from "../../../hooks/useMotion";
import { formatEventDate, formatTimeRange } from "../../../utils/format";
import { safeMediaSrc } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { useAuth } from "../../Auth/hooks/useAuth";
import { listPublicEvents } from "../publicEvent.api";
import "../style/publicEvent.scss";

function formatRegistrationOpens(raw) {
  if (!raw) return "";
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(dt);
}

function DirectoryEventCard({ ev, idx }) {
  const remaining = Number(ev.remainingSeats ?? 0);
  const maxCap = Number(ev.maxCapacity ?? 0);
  const claimed = Number(ev.claimedSeats ?? 0);
  const fillPct = maxCap > 0 ? Math.min(100, Math.round((claimed / maxCap) * 100)) : 0;
  const opensText = ev.isUpcoming ? formatRegistrationOpens(ev.registrationStartDate) : "";

  let statusLabel = "Live Now";
  let statusBadgeClass = "badge--published";
  if (ev.isPast) {
    statusLabel = ev.status === "closed" ? "Closed / Past" : "Ended";
    statusBadgeClass = "badge--neutral";
  } else if (ev.isUpcoming || !ev.isLive) {
    statusLabel = "Coming Soon";
    statusBadgeClass = "badge--draft";
  }

  return (
    <article
      className="card card--interactive spotlight-card public-dir-card"
      data-reveal="true"
      style={{ "--reveal-delay": `${Math.min(idx * 65, 220)}ms` }}
      onMouseMove={trackPointerSpotlight}
    >
      <div className="public-dir-card__media">
        <img
          src={safeMediaSrc(ev.bannerUrl, "/images/hero-auditorium.jpg")}
          alt={ev.name}
          loading="lazy"
          decoding="async"
        />
        <span className={`badge ${statusBadgeClass} public-dir-card__status`}>
          {ev.isLive && !ev.isPast && <span className="live-pulse-dot" />}
          {statusLabel}
        </span>
      </div>

      <div className="public-dir-card__body">
        <div className="public-dir-card__head">
          <span className="badge badge--brand">{ev.category}</span>
          <span className="public-dir-card__org">{ev.organization?.name || "Event Organizer"}</span>
        </div>

        <h3>{ev.name}</h3>
        <p className="public-dir-card__desc">{ev.description}</p>

        <div className="public-dir-card__meta">
          <span>
            <CalendarIcon size={14} aria-hidden="true" />
            <span>
              {formatEventDate(ev.date, { short: true })} &bull;{" "}
              {formatTimeRange(ev.startTime, ev.endTime)}
            </span>
          </span>
          <span>
            <MapPinIcon size={14} aria-hidden="true" />
            <span>
              {ev.mode === "online"
                ? "Online Event"
                : ev.mode === "hybrid"
                  ? `${ev.venue || "Venue TBA"} (Hybrid)`
                  : ev.venue || "Venue TBA"}
            </span>
          </span>
        </div>

        <div className="public-dir-card__meter">
          <div className="public-dir-card__meter-labels">
            <span>
              <TicketIcon size={13} aria-hidden="true" />
              {ev.isPast
                ? `${claimed} / ${maxCap} attended`
                : ev.isUpcoming
                  ? opensText
                    ? `Opens ${opensText}`
                    : `${maxCap} seats • Opens soon`
                  : `${remaining} of ${maxCap} seats left`}
            </span>
            <span className="mono">{ev.isUpcoming ? `${maxCap} seats` : `${fillPct}%`}</span>
          </div>
          <div className="public-dir-card__track">
            <span style={{ transform: `scaleX(${fillPct / 100})` }} />
          </div>
        </div>

        <Link
          to={`/event/${ev.slug}`}
          className={`btn btn--sm btn--full ${ev.isRegistrationOpen ? "btn--primary" : "btn--secondary"}`}
        >
          <span>
            {ev.isRegistrationOpen
              ? `View & Reserve Seat (${remaining} left)`
              : ev.isUpcoming
                ? "Registrations Coming Soon • View"
                : "View Event Details"}
          </span>
          <ArrowRightIcon size={14} />
        </Link>
      </div>
    </article>
  );
}

export default function PublicEventsDirectoryPage() {
  const { organization } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState("live");
  const [archiveFilter, setArchiveFilter] = useState("all");
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadDirectory() {
      setLoading(true);
      setError("");
      try {
        const res = await listPublicEvents();
        if (!cancelled) {
          setEvents(Array.isArray(res?.events) ? res.events : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || "Could not load public events.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadDirectory();
    return () => {
      cancelled = true;
    };
  }, [retryTick]);

  const liveEvents = useMemo(() => events.filter((ev) => ev.isLive && !ev.isPast), [events]);
  const upcomingEvents = useMemo(() => events.filter((ev) => ev.isUpcoming && !ev.isPast), [events]);
  const pastEvents = useMemo(() => events.filter((ev) => ev.isPast), [events]);

  const displayedEvents = useMemo(() => {
    if (viewMode === "live") {
      return liveEvents.map((ev) => ({ ev, mode: "live" }));
    }
    const items = [];
    if (archiveFilter === "all" || archiveFilter === "upcoming") {
      for (const ev of upcomingEvents) items.push({ ev, mode: "upcoming" });
    }
    if (archiveFilter === "all" || archiveFilter === "past") {
      for (const ev of pastEvents) items.push({ ev, mode: "past" });
    }
    return items;
  }, [viewMode, archiveFilter, liveEvents, upcomingEvents, pastEvents]);

  useScrollReveal(`${loading}-${viewMode}-${archiveFilter}-${displayedEvents.length}`);

  const topBrandLink = organization
    ? organization.role === "admin"
      ? "/admin"
      : "/"
    : "/events";

  return (
    <div className="public-page-shell">
      <header className="public-topbar">
        <Link to={topBrandLink} className="public-topbar__brand">
          <img src="/favicon.svg" alt="EventCraft" />
          <span>EventCraft</span>
        </Link>

        <div className="public-topbar__actions">
          {organization ? (
            <Link
              to={organization.role === "admin" ? "/admin" : "/"}
              className="btn btn--secondary btn--sm"
            >
              {organization.role === "admin" ? "Admin Console" : "Dashboard"}
            </Link>
          ) : (
            <Link to="/login" className="btn btn--secondary btn--sm">
              Organizer Sign In
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="public-main">
        <section className="card public-dir-hero anim-enter">
          <div className="public-dir-hero__copy">
            <span className="badge badge--published">
              <span className="live-pulse-dot" />
              {liveEvents.length} Live {liveEvents.length === 1 ? "Event" : "Events"} Active
            </span>
            <h1>Explore Events on EventCraft</h1>
            <p>
              Browse live events open for instant registration, or switch options to inspect upcoming ticket releases and past sessions.
            </p>
          </div>

          <div className="public-dir-controls">
            <div className="dash-tabs" role="tablist" aria-label="Public event views">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "live"}
                className={viewMode === "live" ? "is-active" : ""}
                onClick={() => setViewMode("live")}
              >
                Live Events ({liveEvents.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "past_upcoming"}
                className={viewMode === "past_upcoming" ? "is-active" : ""}
                onClick={() => setViewMode("past_upcoming")}
              >
                Past &amp; Upcoming Events
              </button>
            </div>

            {viewMode === "past_upcoming" && (
              <div className="public-dir-subtabs" role="group" aria-label="Filter upcoming or past events">
                <button
                  type="button"
                  className={`btn btn--xs ${archiveFilter === "all" ? "btn--primary" : "btn--ghost"}`}
                  onClick={() => setArchiveFilter("all")}
                >
                  All ({upcomingEvents.length + pastEvents.length})
                </button>
                <button
                  type="button"
                  className={`btn btn--xs ${archiveFilter === "upcoming" ? "btn--primary" : "btn--ghost"}`}
                  onClick={() => setArchiveFilter("upcoming")}
                >
                  Upcoming ({upcomingEvents.length})
                </button>
                <button
                  type="button"
                  className={`btn btn--xs ${archiveFilter === "past" ? "btn--primary" : "btn--ghost"}`}
                  onClick={() => setArchiveFilter("past")}
                >
                  Past Events ({pastEvents.length})
                </button>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div className="card dash-error-banner" role="alert">
            <span>{error}</span>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setRetryTick((n) => n + 1)}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="public-dir-grid" aria-hidden="true">
            {[0, 1].map((idx) => (
              <div key={idx} className="card event-row-card--skeleton" style={{ height: 360 }} />
            ))}
          </div>
        ) : displayedEvents.length === 0 ? (
          <div className="card empty-state">
            <h3>No events in this view</h3>
            <p>
              {viewMode === "live"
                ? "No events are actively open right now. Check Upcoming Events to see tickets opening soon."
                : "No upcoming registration openings or past events match this filter yet."}
            </p>
            {viewMode !== "live" && (
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setViewMode("live")}>
                Show Live Events
              </button>
            )}
          </div>
        ) : (
          <section className="public-dir-grid" aria-label="Events listing">
            {displayedEvents.map(({ ev, mode }, idx) => (
              <DirectoryEventCard key={`${ev.id}-${mode}`} ev={ev} idx={idx} badgeMode={mode} />
            ))}
          </section>
        )}
      </main>

      <Toast />
    </div>
  );
}
