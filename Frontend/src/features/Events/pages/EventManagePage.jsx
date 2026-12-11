import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import {
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  LayoutIcon,
  MapPinIcon,
  PlusIcon,
  TicketIcon,
  TrashIcon,
  UsersIcon,
} from "../../../components/Icons";
import OrgShell from "../../../components/OrgShell";
import { usePlatform } from "../../../context/platformContext";
import { formatEventDate, formatTimeRange, getCalendarParts } from "../../../utils/format";
import { trackPointerSpotlight } from "../../../utils/spotlight";
const FormBuilderTab = lazy(() => import("../../FormBuilder/components/FormBuilderTab"));
const LandingBuilderTab = lazy(() => import("../../LandingBuilder/components/LandingBuilderTab"));
const TicketsTab = lazy(() => import("../../Tickets/components/TicketsTab"));
const AnalyticsOverviewTab = lazy(() => import("../components/AnalyticsOverviewTab"));
const EventDetailsTab = lazy(() => import("../components/EventDetailsTab"));
const ParticipantsTab = lazy(() => import("../components/ParticipantsTab"));
import {
  deleteEventById,
  getEventDetails,
  listOrgEvents,
  updateEventStatusApi,
} from "../event.api";
import "../style/events.scss";

const TABS = [
  { id: "overview", label: "Overview & Stats", Icon: EyeIcon },
  { id: "builder", label: "Page Builder", Icon: LayoutIcon },
  { id: "form", label: "Registration Form", Icon: PlusIcon },
  { id: "tickets", label: "Tickets & Tiers", Icon: TicketIcon },
  { id: "participants", label: "Participants", Icon: UsersIcon },
  { id: "details", label: "Event Details", Icon: BuildingIcon },
];

export default function EventManagePage() {
  const { eventId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = usePlatform();

  const [event, setEvent] = useState(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadError, setLoadError] = useState("");
  const [errorStatus, setErrorStatus] = useState(0);
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [liveParticipantCount, setLiveParticipantCount] = useState(null);

  const loading = loadedKey !== eventId;

  useEffect(() => {
    let cancelled = false;

    async function loadWorkspace() {
      try {
        if (eventId === "latest") {
          const listRes = await listOrgEvents();
          if (cancelled) return;
          const preferred =
            listRes.events?.find((e) => e.status === "published") || listRes.events?.[0] || null;
          if (!preferred) {
            setEvent(null);
            setErrorStatus(404);
            setLoadError("No events created yet in your organization.");
          } else {
            setEvent(preferred);
            setErrorStatus(0);
            setLoadError("");
          }
          return;
        }

        const res = await getEventDetails(eventId);
        if (cancelled) return;
        setEvent(res.event);
        setErrorStatus(0);
        setLoadError("");
      } catch (err) {
        if (cancelled) return;
        const status = err?.response?.status || 500;
        setErrorStatus(status);
        setLoadError(
          err?.response?.data?.message ||
            (status === 403
              ? "You do not have permission to access this event."
              : "This event could not be found.")
        );
        setEvent(null);
      } finally {
        if (!cancelled) setLoadedKey(eventId);
      }
    }

    loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const activeTab = searchParams.get("tab") || "builder";

  if (loading) {
    return (
      <OrgShell title="Loading Event Workspace..." subtitle="Fetching your event configuration securely.">
        <div className="card event-row-card--skeleton" style={{ height: 140, marginBottom: "1rem" }} />
        <div className="card event-row-card--skeleton" style={{ height: 320 }} />
      </OrgShell>
    );
  }

  if (!event) {
    return (
      <OrgShell title={errorStatus === 403 ? "Access Denied" : "Event Not Found"}>
        <div className="card empty-state" style={{ padding: "2.5rem", textAlign: "center" }}>
          <h3>{loadError || "This event could not be found"}</h3>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", marginTop: "1rem" }}>
            <Link to="/" className="btn btn--secondary btn--sm">
              Return to Dashboard
            </Link>
            <Link to="/events/new" className="btn btn--primary btn--sm">
              + Create Event
            </Link>
          </div>
        </div>
      </OrgShell>
    );
  }

  const cal = getCalendarParts(event.date);
  const totalClaimed = (event.ticketCategories || []).reduce(
    (sum, t) => sum + (Number(t.registeredCount) || 0),
    0
  );
  const participantCount =
    liveParticipantCount !== null ? liveParticipantCount : (event.claimedSeats ?? totalClaimed);

  const copyUrl = async () => {
    const full = `${window.location.origin}/event/${event.slug}`;
    try {
      await navigator.clipboard.writeText(full);
    } catch {
      // clipboard blocked fallback
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
    showToast("Public registration link copied to clipboard.");
  };

  const handleStatusChange = async (nextStatus) => {
    setStatusSaving(true);
    try {
      const res = await updateEventStatusApi(event.id, nextStatus);
      setEvent(res.event);
      showToast(res.message || "Event status updated.");
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not update event status.", "danger");
    } finally {
      setStatusSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteEventById(event.id);
      showToast(`Deleted "${event.name}".`);
      navigate("/");
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not delete event.", "danger");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <OrgShell
      title={event.name}
      subtitle="Customize your landing page, registration form, ticket capacities, and attendee records."
    >
      <section
        className="card spotlight-card manage-header-card anim-enter"
        onMouseMove={trackPointerSpotlight}
      >
        <div className="manage-header-card__main">
          <div className="manage-header-card__date-leaf" aria-hidden="true">
            <span className="month">{cal.month}</span>
            <span className="day">{cal.day}</span>
          </div>

          <div className="manage-header-card__info">
            <div className="title-row">
              <h2>{event.name}</h2>
              <span className={`badge badge--${event.status}`}>
                {event.status === "published" && <span className="live-pulse-dot" />}
                {event.status.toUpperCase()}
              </span>
              <span className="manage-cap-chip">
                {totalClaimed} / {event.maxCapacity} seats filled
              </span>
            </div>
            <div className="slug-row">
              <span className="manage-meta-pill">{event.category}</span>
              <span className="manage-meta-item">
                <MapPinIcon size={13} aria-hidden="true" />
                <span>{event.mode === "online" ? "Online Event" : event.venue || "Venue TBA"}</span>
              </span>
              <span className="manage-meta-item">
                <ClockIcon size={13} aria-hidden="true" />
                <span>
                  {formatEventDate(event.date, { short: true })} &bull;{" "}
                  {formatTimeRange(event.startTime, event.endTime)}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="manage-header-card__actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={copyUrl}>
            {copiedLink ? <CheckCircleIcon /> : <CopyIcon />}
            <span>{copiedLink ? "Link Copied" : "Copy Public Link"}</span>
          </button>
          <Link to={`/event/${event.slug}`} className="btn btn--secondary btn--sm">
            <ExternalLinkIcon />
            <span>Open Public Page</span>
          </Link>

          {event.status !== "published" ? (
            <button
              type="button"
              className="btn btn--teal btn--sm"
              disabled={statusSaving}
              onClick={() => handleStatusChange("published")}
            >
              {statusSaving ? "Updating..." : event.status === "draft" ? "Publish Event" : "Reopen Registrations"}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={statusSaving}
                onClick={() => handleStatusChange("closed")}
              >
                Close Registrations
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={statusSaving}
                onClick={() => handleStatusChange("draft")}
              >
                Unpublish
              </button>
            </>
          )}

          {event.status !== "cancelled" && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={statusSaving}
              onClick={() => handleStatusChange("cancelled")}
            >
              Cancel Event
            </button>
          )}

          <button
            type="button"
            className="btn btn--danger btn--sm"
            disabled={statusSaving}
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <TrashIcon />
            <span>Delete</span>
          </button>
        </div>
      </section>

      {(() => {
        const hasDetails = Boolean(
          event.name &&
            event.date &&
            event.contactEmail &&
            (event.mode === "online" || event.venue) &&
            (event.mode === "offline" || event.meetingLink)
        );
        const hasBuilder = Boolean(event.landingPageConfig?.heroHeadline);
        const hasTickets = (event.ticketCategories || []).length > 0 && Number(event.maxCapacity) >= 1;
        return (
          <section className="card publish-strip anim-enter" aria-label="Publish readiness checklist">
            <div className="publish-strip__url">
              <span className="publish-strip__label">Public Link</span>
              <code className="mono">/event/{event.slug}</code>
            </div>
            <div className="publish-strip__checks">
              <span className={`publish-check-pill ${hasDetails ? "is-ready" : ""}`}>
                <CheckCircleIcon size={13} /> Basic Details
              </span>
              <span className={`publish-check-pill ${hasBuilder ? "is-ready" : ""}`}>
                <CheckCircleIcon size={13} /> Landing Page
              </span>
              <span className={`publish-check-pill ${hasTickets ? "is-ready" : ""}`}>
                <CheckCircleIcon size={13} /> Ticket Tiers ({(event.ticketCategories || []).length})
              </span>
            </div>
          </section>
        );
      })()}

      <nav className="manage-tabs-bar" aria-label="Event management sections">
        {TABS.map((t) => {
          const TabIcon = t.Icon;
          return (
            <button
              key={t.id}
              type="button"
              className={`manage-tab-btn ${activeTab === t.id ? "is-active" : ""}`}
              onClick={() => setSearchParams({ tab: t.id })}
            >
              <TabIcon size={14} aria-hidden="true" />
              <span>{t.label}</span>
              {t.id === "participants" && (
                <span className="manage-tab-count">{participantCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div key={activeTab} className="anim-fade">
        <Suspense
          fallback={
            <div className="card event-row-card--skeleton" style={{ height: 280 }} aria-hidden="true" />
          }
        >
          {activeTab === "overview" && <AnalyticsOverviewTab event={event} />}
          {activeTab === "builder" && (
            <LandingBuilderTab key={event.id} event={event} onEventUpdated={setEvent} />
          )}
          {activeTab === "form" && (
            <FormBuilderTab key={event.id} event={event} onEventUpdated={setEvent} />
          )}
          {activeTab === "tickets" && (
            <TicketsTab key={event.id} event={event} onEventUpdated={setEvent} />
          )}
          {activeTab === "participants" && (
            <ParticipantsTab
              event={event}
              onTotalCountChange={(total) => setLiveParticipantCount(total)}
            />
          )}
          {activeTab === "details" && (
            <EventDetailsTab key={event.id} event={event} onEventUpdated={setEvent} />
          )}
        </Suspense>
      </div>

      {confirmDeleteOpen && (
        <div className="preview-modal-backdrop" role="dialog" aria-modal="true" aria-label="Confirm event deletion">
          <div className="preview-modal-backdrop__inner anim-scale" style={{ maxWidth: 460 }}>
            <div className="preview-modal-backdrop__bar">
              <strong>Delete Event?</strong>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deleting}
              >
                Cancel
              </button>
            </div>
            <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
              <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                Are you sure you want to permanently remove <strong>{event.name}</strong> and its
                registration records from your workspace?
              </p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setConfirmDeleteOpen(false)}
                  disabled={deleting}
                >
                  Keep Event
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? "Deleting..." : "Yes, Delete Event"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </OrgShell>
  );
}
