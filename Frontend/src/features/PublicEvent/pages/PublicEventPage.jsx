import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowUpIcon } from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import Toast from "../../../components/Toast";
import { usePlatform } from "../../../context/platformContext";
import { useScrollProgress } from "../../../hooks/useMotion";
import { useAuth } from "../../Auth/hooks/useAuth";
import LandingPageRenderer from "../../LandingBuilder/components/LandingPageRenderer";
import PublicRegistrationFormCard from "../components/PublicRegistrationFormCard";
import RegistrationConfirmation from "../components/RegistrationConfirmation";
import { getPublicEventBySlug } from "../publicEvent.api";
import "../style/publicEvent.scss";

function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const syncVisibility = () => {
      rafId = 0;
      const shouldShow = window.scrollY > 420;
      setVisible((prev) => (prev === shouldShow ? prev : shouldShow));
    };
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(syncVisibility);
    };
    syncVisibility();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      className="btn btn--secondary btn--sm public-back-top anim-scale"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll back to top"
    >
      <ArrowUpIcon />
      <span>Top</span>
    </button>
  );
}

export default function PublicEventPage() {
  const { slug } = useParams();
  const { organization } = useAuth();
  const { showToast } = usePlatform();

  const [event, setEvent] = useState(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [errorStatus, setErrorStatus] = useState(0);
  const [confirmation, setConfirmation] = useState(null);

  const requestKey = `${slug}:${refreshTick}`;
  const loading = loadedKey !== requestKey;

  useScrollProgress();

  useEffect(() => {
    let cancelled = false;
    async function loadPublicPage() {
      try {
        const res = await getPublicEventBySlug(slug);
        if (cancelled) return;
        setEvent(res.event);
        setLoadError("");
        setErrorStatus(0);
      } catch (err) {
        if (cancelled) return;
        setEvent(null);
        setErrorStatus(err?.response?.status || 500);
        setLoadError(
          err?.response?.data?.message ||
            "This event link may be invalid, unpublished, or removed."
        );
      } finally {
        if (!cancelled) setLoadedKey(requestKey);
      }
    }
    loadPublicPage();
    return () => {
      cancelled = true;
    };
  }, [slug, requestKey]);

  const handleRegistered = useCallback(
    (nextConfirmation, message) => {
      setConfirmation(nextConfirmation);
      setRefreshTick((n) => n + 1);
      showToast(message || "Registration confirmed!");
    },
    [showToast]
  );

  const handleNeedRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  const registrationCard = useMemo(
    () =>
      event ? (
        <PublicRegistrationFormCard
          key={event.id}
          event={event}
          onRegistered={handleRegistered}
          onNeedRefresh={handleNeedRefresh}
          onToast={showToast}
        />
      ) : null,
    [event, handleRegistered, handleNeedRefresh, showToast]
  );

  const topBrandLink = organization
    ? organization.role === "admin"
      ? "/admin"
      : "/"
    : `/event/${slug || ""}`;

  if (loading && !event) {
    return (
      <div className="public-page-shell">
        <header className="public-topbar">
          <Link to={topBrandLink} className="public-topbar__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="public-main">
          <div className="card event-row-card--skeleton" style={{ height: 340, marginBottom: "1.25rem" }} />
          <div className="card event-row-card--skeleton" style={{ height: 220 }} />
        </main>
        <Toast />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="public-page-shell">
        <header className="public-topbar">
          <Link to={organization?.role === "admin" ? "/admin" : organization ? "/" : "/login"} className="public-topbar__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>
          <ThemeToggle />
        </header>
        <main className="public-main">
          <div className="card empty-state public-not-found" role="status">
            <h2>Event Not Found</h2>
            <p>{loadError || "This event link may be invalid or unpublished."}</p>
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", justifyContent: "center" }}>
              {errorStatus >= 500 && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => setRefreshTick((n) => n + 1)}
                >
                  Retry Loading
                </button>
              )}
              <Link
                to={organization?.role === "admin" ? "/admin" : organization ? "/" : "/login"}
                className="btn btn--secondary btn--sm"
              >
                {organization?.role === "admin"
                  ? "Back to Admin Console"
                  : organization
                    ? "Back to Organization Dashboard"
                    : "Organizer Sign In"}
              </Link>
            </div>
          </div>
        </main>
        <Toast />
      </div>
    );
  }

  const isClosed = !event.isRegistrationOpen;
  const canManage = Boolean(organization && organization.role !== "admin" && event.isOwner);

  return (
    <div className="public-page-shell">
      <header className="public-topbar">
        <Link to={topBrandLink} className="public-topbar__brand">
          <img src="/favicon.svg" alt="EventCraft" />
          <span>EventCraft</span>
        </Link>

        <div className="public-topbar__actions">
          <Link to="/events" className="btn btn--ghost btn--sm">
            Browse Events
          </Link>
          {canManage ? (
            <Link to={`/events/${event.id}/manage`} className="btn btn--secondary btn--sm">
              Manage Event
            </Link>
          ) : organization ? (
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
        {confirmation ? (
          <RegistrationConfirmation
            confirmation={confirmation}
            onBackToEvent={() => {
              setConfirmation(null);
              setRefreshTick((n) => n + 1);
            }}
          />
        ) : (
          <>
            {event.isOwnerDraftPreview && (
              <div className="public-lifecycle-banner public-lifecycle-banner--draft" role="status">
                <div>
                  <strong>Draft Preview Mode</strong>
                  <span>This event is currently unpublished and hidden from anonymous visitors.</span>
                </div>
                <Link to={`/events/${event.id}/manage`} className="btn btn--secondary btn--sm">
                  Publish in Workspace
                </Link>
              </div>
            )}

            {event.status === "cancelled" && (
              <div className="public-lifecycle-banner public-lifecycle-banner--cancelled" role="alert">
                <div>
                  <strong>Event Cancelled</strong>
                  <span>{event.closedMessage || "This event has been cancelled by the organizer."}</span>
                </div>
              </div>
            )}

            {event.status !== "cancelled" && !event.isOwnerDraftPreview && isClosed && (
              <div
                className={`public-lifecycle-banner ${
                  event.closedReason === "before_start"
                    ? "public-lifecycle-banner--draft"
                    : "public-lifecycle-banner--closed"
                }`}
                role="status"
              >
                <div>
                  <strong>
                    {event.closedReason === "before_start"
                      ? "Registrations Coming Soon"
                      : "Registrations Unavailable"}
                  </strong>
                  <span>{event.closedMessage || "Registrations are currently closed."}</span>
                </div>
              </div>
            )}

            <LandingPageRenderer event={event}>
              {registrationCard}
            </LandingPageRenderer>
          </>
        )}
      </main>

      {!confirmation && <BackToTopButton />}

      <Toast />
    </div>
  );
}
