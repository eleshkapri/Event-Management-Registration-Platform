import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  BuildingIcon,
  CalendarIcon,
  ExternalLinkIcon,
  LogoutIcon,
  RefreshIcon,
  SearchIcon,
  ShieldIcon,
  UsersIcon,
} from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import Toast from "../../../components/Toast";
import { usePlatform } from "../../../context/platformContext";
import { useModalAccessibility } from "../../../hooks/useMotion";
import { formatEventDate, getPersonInitials } from "../../../utils/format";
import { useAuth } from "../../Auth/hooks/useAuth";
import {
  getAdminOverview,
  moderateEventStatusApi,
  updateOrganizationStatusApi,
} from "../admin.api";
import "../style/admin.scss";

const EVENT_STATUS_LABELS = {
  published: { label: "Published", badge: "badge--success" },
  draft: { label: "Draft", badge: "badge--warning" },
  closed: { label: "Closed", badge: "badge--neutral" },
  cancelled: { label: "Cancelled", badge: "badge--danger" },
  takedown: { label: "Taken Down", badge: "badge--danger" },
};

export default function AdminDashboardPage() {
  const { organization, handleLogout } = useAuth();
  const { showToast } = usePlatform();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({
    totalOrganizations: 0,
    activeOrganizations: 0,
    inactiveOrganizations: 0,
    totalEvents: 0,
    publishedEvents: 0,
    takenDownEvents: 0,
    totalRegistrations: 0,
    recordedRegistrations: 0,
  });
  const [organizations, setOrganizations] = useState([]);
  const [events, setEvents] = useState([]);

  const [activeTab, setActiveTab] = useState("organizations");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyKey, setBusyKey] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const confirmDialogRef = useRef(null);
  useModalAccessibility(Boolean(pendingConfirm), () => !busyKey && setPendingConfirm(null), confirmDialogRef);

  const applyOverviewData = useCallback((data) => {
    setStats(data.stats);
    setOrganizations(Array.isArray(data.organizations) ? data.organizations : []);
    setEvents(Array.isArray(data.events) ? data.events : []);
  }, []);

  const refreshOverview = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const data = await getAdminOverview();
      applyOverviewData(data);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load platform overview.");
    } finally {
      setRefreshing(false);
    }
  }, [applyOverviewData]);

  useEffect(() => {
    let active = true;

    async function loadInitialOverview() {
      try {
        const data = await getAdminOverview();
        if (!active) return;
        applyOverviewData(data);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.message || "Failed to load platform overview.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInitialOverview();
    return () => {
      active = false;
    };
  }, [applyOverviewData]);

  const handleTabSwitch = (nextTab) => {
    setActiveTab(nextTab);
    setSearchTerm("");
    setStatusFilter("all");
  };

  const executeOrgToggle = async (orgId, nextActive) => {
    setBusyKey(`org:${orgId}`);
    try {
      const res = await updateOrganizationStatusApi(orgId, nextActive);
      showToast(res.message || "Organization status updated.");
      setPendingConfirm(null);
      await refreshOverview();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not update organization status.", "danger");
    } finally {
      setBusyKey("");
    }
  };

  const executeEventModeration = async (eventId, nextStatus) => {
    setBusyKey(`event:${eventId}`);
    try {
      const res = await moderateEventStatusApi(eventId, nextStatus);
      showToast(res.message || "Event moderation status updated.");
      setPendingConfirm(null);
      await refreshOverview();
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not update event moderation status.", "danger");
    } finally {
      setBusyKey("");
    }
  };

  const filteredOrgs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return organizations.filter((org) => {
      if (statusFilter === "active" && !org.isActive) return false;
      if (statusFilter === "inactive" && org.isActive) return false;
      if (!q) return true;
      return (
        String(org.name || "").toLowerCase().includes(q) ||
        String(org.email || "").toLowerCase().includes(q)
      );
    });
  }, [organizations, searchTerm, statusFilter]);

  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== "all" && ev.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(ev.name || "").toLowerCase().includes(q) ||
        String(ev.slug || "").toLowerCase().includes(q) ||
        String(ev.organizationName || "").toLowerCase().includes(q)
      );
    });
  }, [events, searchTerm, statusFilter]);

  const onSignOut = async () => {
    await handleLogout();
    navigate("/admin/login");
  };

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div className="admin-header__inner">
          <div className="admin-brand">
            <div className="admin-brand__badge">
              <ShieldIcon />
            </div>
            <div>
              <div className="admin-brand__title">EventCraft Platform Admin</div>
              <div className="admin-brand__sub">
                Governance & Moderation &bull; {organization?.email || "admin"}
              </div>
            </div>
          </div>

          <div className="admin-header__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => refreshOverview()}
              disabled={refreshing || loading}
            >
              <RefreshIcon />
              <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
            </button>
            <ThemeToggle />
            <button type="button" className="btn btn--ghost btn--sm" onClick={onSignOut}>
              <LogoutIcon />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {error && (
          <div className="admin-alert admin-alert--error">
            {error}
          </div>
        )}

        <section className="admin-kpis" aria-label="Platform metrics summary">
          <article className="card card--interactive admin-kpi-card">
            <div>
              <div className="admin-kpi-card__label">Total Organizations</div>
              <div className="admin-kpi-card__value">{stats.totalOrganizations}</div>
              <div className="admin-kpi-card__sub">
                {stats.activeOrganizations} active &bull; {stats.inactiveOrganizations} suspended
              </div>
            </div>
            <div className="admin-kpi-card__icon">
              <BuildingIcon />
            </div>
          </article>

          <article className="card card--interactive admin-kpi-card">
            <div>
              <div className="admin-kpi-card__label">Platform Events</div>
              <div className="admin-kpi-card__value">{stats.totalEvents}</div>
              <div className="admin-kpi-card__sub">
                {stats.publishedEvents} live &bull; {stats.takenDownEvents} taken down
              </div>
            </div>
            <div className="admin-kpi-card__icon admin-kpi-card__icon--teal">
              <CalendarIcon />
            </div>
          </article>

          <article className="card card--interactive admin-kpi-card">
            <div>
              <div className="admin-kpi-card__label">Total Registrations</div>
              <div className="admin-kpi-card__value">{stats.totalRegistrations}</div>
              <div className="admin-kpi-card__sub">
                {stats.recordedRegistrations} ticket records persisted
              </div>
            </div>
            <div className="admin-kpi-card__icon">
              <UsersIcon />
            </div>
          </article>

          <article className="card card--interactive admin-kpi-card">
            <div>
              <div className="admin-kpi-card__label">Safety & Takedowns</div>
              <div className="admin-kpi-card__value">
                {stats.takenDownEvents + stats.inactiveOrganizations}
              </div>
              <div className="admin-kpi-card__sub">
                {stats.takenDownEvents} event takedowns &bull; {stats.inactiveOrganizations} org blocks
              </div>
            </div>
            <div className="admin-kpi-card__icon admin-kpi-card__icon--neutral">
              <ShieldIcon />
            </div>
          </article>
        </section>

        <section className="card admin-controls" aria-label="View switch and filters">
          <div className="admin-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "organizations"}
              className={activeTab === "organizations" ? "is-active" : ""}
              onClick={() => handleTabSwitch("organizations")}
            >
              Organizations ({organizations.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "events"}
              className={activeTab === "events" ? "is-active" : ""}
              onClick={() => handleTabSwitch("events")}
            >
              All Platform Events ({events.length})
            </button>
          </div>

          <div className="admin-filters">
            <div className="admin-search">
              <SearchIcon size={16} />
              <input
                type="search"
                className="input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  activeTab === "organizations"
                    ? "Search organizations or email..."
                    : "Search events, slugs, or organizer..."
                }
                aria-label="Search platform records"
              />
            </div>

            <select
              className="input admin-status-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              {activeTab === "organizations" ? (
                <>
                  <option value="all">All Account Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="inactive">Deactivated Only</option>
                </>
              ) : (
                <>
                  <option value="all">All Event Statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="closed">Closed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="takedown">Taken Down</option>
                </>
              )}
            </select>
          </div>
        </section>

        <section className="card admin-surface">
          {loading ? (
            <div className="admin-empty">
              <div className="spinner" style={{ width: 26, height: 26, margin: "0 auto 0.85rem" }} />
              <p>Loading platform governance records...</p>
            </div>
          ) : activeTab === "organizations" ? (
            filteredOrgs.length === 0 ? (
              <div className="admin-empty">
                <h3>No matching organizations found</h3>
                <p>Adjust your search query or status filter to inspect other tenants.</p>
              </div>
            ) : (
              <>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Organization</th>
                        <th>Contact</th>
                        <th>Events</th>
                        <th>Registrations</th>
                        <th>Status</th>
                        <th>Governance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrgs.map((org) => {
                        const isBusy = busyKey === `org:${org.id}`;
                        return (
                          <tr key={org.id}>
                            <td>
                              <div className="admin-entity">
                                <div className="admin-entity__avatar">
                                  {getPersonInitials(org.name, "OR")}
                                </div>
                                <div>
                                  <div className="admin-entity__title">{org.name}</div>
                                  <div className="admin-entity__sub">
                                    Joined {formatEventDate(String(org.createdAt || "").slice(0, 10), { short: true })}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="admin-entity__title">{org.email}</div>
                              <div className="admin-entity__sub">{org.phone || "No phone"}</div>
                            </td>
                            <td>
                              <strong>{org.eventCount}</strong>
                            </td>
                            <td>
                              <strong>{org.registrationCount}</strong>
                            </td>
                            <td>
                              <span className={`badge ${org.isActive ? "badge--success" : "badge--danger"}`}>
                                {org.isActive ? "Active" : "Deactivated"}
                              </span>
                            </td>
                            <td>
                              {org.isActive ? (
                                <button
                                  type="button"
                                  className="btn btn--danger btn--sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setPendingConfirm({
                                      kind: "deactivate-org",
                                      id: org.id,
                                      title: `Deactivate "${org.name}"?`,
                                      body: "Suspending this organization immediately revokes dashboard sign-in and hides all of its public event pages until reactivated.",
                                      confirmLabel: "Confirm Deactivate",
                                    })
                                  }
                                >
                                  {isBusy ? "Updating..." : "Deactivate"}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn--teal btn--sm"
                                  disabled={isBusy}
                                  onClick={() => executeOrgToggle(org.id, true)}
                                >
                                  {isBusy ? "Restoring..." : "Activate"}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="admin-mobile-list">
                  {filteredOrgs.map((org) => {
                    const isBusy = busyKey === `org:${org.id}`;
                    return (
                      <article key={org.id} className="admin-mobile-card">
                        <div className="admin-mobile-card__head">
                          <div className="admin-entity">
                            <div className="admin-entity__avatar">
                              {getPersonInitials(org.name, "OR")}
                            </div>
                            <div>
                              <div className="admin-entity__title">{org.name}</div>
                              <div className="admin-entity__sub">{org.email}</div>
                            </div>
                          </div>
                          <span className={`badge ${org.isActive ? "badge--success" : "badge--danger"}`}>
                            {org.isActive ? "Active" : "Deactivated"}
                          </span>
                        </div>
                        <div className="admin-mobile-card__grid">
                          <div>
                            <span>Events</span>
                            <strong>{org.eventCount}</strong>
                          </div>
                          <div>
                            <span>Registrations</span>
                            <strong>{org.registrationCount}</strong>
                          </div>
                        </div>
                        <div className="admin-action-group">
                          {org.isActive ? (
                            <button
                              type="button"
                              className="btn btn--danger btn--sm btn--full"
                              disabled={isBusy}
                              onClick={() =>
                                setPendingConfirm({
                                  kind: "deactivate-org",
                                  id: org.id,
                                  title: `Deactivate "${org.name}"?`,
                                  body: "Suspending this organization immediately revokes dashboard sign-in and hides all of its public event pages until reactivated.",
                                  confirmLabel: "Confirm Deactivate",
                                })
                              }
                            >
                              Deactivate Organization
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--teal btn--sm btn--full"
                              disabled={isBusy}
                              onClick={() => executeOrgToggle(org.id, true)}
                            >
                              Activate Organization
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )
          ) : filteredEvents.length === 0 ? (
            <div className="admin-empty">
              <h3>No matching events found</h3>
              <p>Try another keyword or clear the event status filter.</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Organizer</th>
                      <th>Date & Mode</th>
                      <th>Seats</th>
                      <th>Status</th>
                      <th>Moderation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEvents.map((ev) => {
                      const statusMeta = EVENT_STATUS_LABELS[ev.status] || {
                        label: ev.status,
                        badge: "badge--neutral",
                      };
                      const isBusy = busyKey === `event:${ev.id}`;
                      return (
                        <tr key={ev.id}>
                          <td>
                            <div className="admin-entity__title">{ev.name}</div>
                            <div className="admin-entity__sub">
                              <Link
                                to={`/event/${ev.slug}`}
                                target="_blank"
                                rel="noreferrer"
                                style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}
                              >
                                <span>/event/{ev.slug}</span>
                                <ExternalLinkIcon size={12} />
                              </Link>
                            </div>
                          </td>
                          <td>
                            <div className="admin-entity__title">{ev.organizationName}</div>
                            <div className="admin-entity__sub">
                              {ev.organizationEmail}
                              {!ev.organizationActive && " (Org Suspended)"}
                            </div>
                          </td>
                          <td>
                            <div className="admin-entity__title">
                              {formatEventDate(ev.date, { short: true })}
                            </div>
                            <div className="admin-entity__sub" style={{ textTransform: "capitalize" }}>
                              {ev.mode} {ev.venue ? `• ${ev.venue}` : ""}
                            </div>
                          </td>
                          <td>
                            <strong>
                              {ev.claimedSeats} / {ev.maxCapacity}
                            </strong>
                          </td>
                          <td>
                            <span className={`badge ${statusMeta.badge}`}>{statusMeta.label}</span>
                          </td>
                          <td>
                            <div className="admin-action-group">
                              {ev.status !== "takedown" ? (
                                <button
                                  type="button"
                                  className="btn btn--danger btn--sm"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setPendingConfirm({
                                      kind: "takedown-event",
                                      id: ev.id,
                                      title: `Take down "${ev.name}"?`,
                                      body: "Taken-down events are immediately removed from public registration and QR ticket links, and the organizer cannot re-publish without admin restoration.",
                                      confirmLabel: "Confirm Take Down",
                                    })
                                  }
                                >
                                  {isBusy ? "Updating..." : "Take Down"}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn--teal btn--sm"
                                    disabled={isBusy}
                                    onClick={() => executeEventModeration(ev.id, "published")}
                                  >
                                    Restore Live
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn--secondary btn--sm"
                                    disabled={isBusy}
                                    onClick={() => executeEventModeration(ev.id, "draft")}
                                  >
                                    Restore Draft
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="admin-mobile-list">
                {filteredEvents.map((ev) => {
                  const statusMeta = EVENT_STATUS_LABELS[ev.status] || {
                    label: ev.status,
                    badge: "badge--neutral",
                  };
                  const isBusy = busyKey === `event:${ev.id}`;
                  return (
                    <article key={ev.id} className="admin-mobile-card">
                      <div className="admin-mobile-card__head">
                        <div>
                          <div className="admin-entity__title">{ev.name}</div>
                          <div className="admin-entity__sub">{ev.organizationName}</div>
                        </div>
                        <span className={`badge ${statusMeta.badge}`}>{statusMeta.label}</span>
                      </div>
                      <div className="admin-mobile-card__grid">
                        <div>
                          <span>Date</span>
                          <strong>{formatEventDate(ev.date, { short: true })}</strong>
                        </div>
                        <div>
                          <span>Seats Claimed</span>
                          <strong>
                            {ev.claimedSeats} / {ev.maxCapacity}
                          </strong>
                        </div>
                      </div>
                      <div className="admin-action-group">
                        {ev.status !== "takedown" ? (
                          <button
                            type="button"
                            className="btn btn--danger btn--sm btn--full"
                            disabled={isBusy}
                            onClick={() =>
                              setPendingConfirm({
                                kind: "takedown-event",
                                id: ev.id,
                                title: `Take down "${ev.name}"?`,
                                body: "Taken-down events are immediately removed from public registration and QR ticket links.",
                                confirmLabel: "Confirm Take Down",
                              })
                            }
                          >
                            Take Down Event
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn--teal btn--sm"
                              disabled={isBusy}
                              onClick={() => executeEventModeration(ev.id, "published")}
                            >
                              Restore Live
                            </button>
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              disabled={isBusy}
                              onClick={() => executeEventModeration(ev.id, "draft")}
                            >
                              Restore Draft
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </main>

      {pendingConfirm && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-title"
          onClick={() => !busyKey && setPendingConfirm(null)}
        >
          <div
            ref={confirmDialogRef}
            tabIndex={-1}
            className="admin-modal anim-scale"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="admin-confirm-title">{pendingConfirm.title}</h3>
            <p>{pendingConfirm.body}</p>
            <div className="admin-modal__actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setPendingConfirm(null)}
                disabled={Boolean(busyKey)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn--danger"
                disabled={Boolean(busyKey)}
                onClick={() => {
                  if (pendingConfirm.kind === "deactivate-org") {
                    executeOrgToggle(pendingConfirm.id, false);
                  } else if (pendingConfirm.kind === "takedown-event") {
                    executeEventModeration(pendingConfirm.id, "takedown");
                  }
                }}
              >
                {busyKey ? "Applying..." : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast />
    </div>
  );
}
