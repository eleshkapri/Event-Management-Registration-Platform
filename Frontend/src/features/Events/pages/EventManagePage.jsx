import { useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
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
import FormBuilderTab from "../../FormBuilder/components/FormBuilderTab";
import LandingBuilderTab from "../../LandingBuilder/components/LandingBuilderTab";
import TicketsTab from "../../Tickets/components/TicketsTab";
import AnalyticsOverviewTab from "../components/AnalyticsOverviewTab";
import EventDetailsTab from "../components/EventDetailsTab";
import ParticipantsTab from "../components/ParticipantsTab";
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
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { getEventById, registrations, updateEventStatus, deleteEvent, showToast } = usePlatform();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const event = getEventById(eventId) || getEventById(location.state?.fallbackSlug);
  const activeTab = searchParams.get("tab") || "builder";

  if (!event) {
    return (
      <OrgShell title="Event Not Found">
        <div className="card empty-state">
          <h3>This event could not be found</h3>
          <Link to="/" className="btn btn--primary btn--sm">
            Return to Dashboard
          </Link>
        </div>
      </OrgShell>
    );
  }

  const cal = getCalendarParts(event.date);
  const totalClaimed = (event.ticketCategories || []).reduce(
    (sum, t) => sum + (t.registeredCount || 0),
    0
  );
  const participantCount = registrations.filter((r) => r.eventId === event.id).length || totalClaimed;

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
              onClick={() => updateEventStatus(event.id, "published")}
            >
              Publish Event
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => updateEventStatus(event.id, "closed")}
              >
                Close Registrations
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => updateEventStatus(event.id, "draft")}
              >
                Unpublish
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn--danger btn--sm"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <TrashIcon />
            <span>Delete</span>
          </button>
        </div>
      </section>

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
        {activeTab === "overview" && <AnalyticsOverviewTab event={event} />}
        {activeTab === "builder" && <LandingBuilderTab event={event} />}
        {activeTab === "form" && <FormBuilderTab event={event} />}
        {activeTab === "tickets" && <TicketsTab event={event} />}
        {activeTab === "participants" && <ParticipantsTab event={event} />}
        {activeTab === "details" && <EventDetailsTab event={event} />}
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
                >
                  Keep Event
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={() => {
                    deleteEvent(event.id);
                    navigate("/");
                  }}
                >
                  Yes, Delete Event
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </OrgShell>
  );
}
