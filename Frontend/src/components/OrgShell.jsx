import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { useAuth } from "../features/Auth/hooks/useAuth";
import { getPersonInitials } from "../utils/format";
import { safeMediaSrc } from "../utils/security";
import {
  CalendarIcon,
  ExternalLinkIcon,
  LayoutIcon,
  LogoutIcon,
  MenuIcon,
  PlusIcon,
} from "./Icons";
import ThemeToggle from "./ThemeToggle";
import Toast from "./Toast";
import "./OrgShell.scss";

export default function OrgShell({ title, subtitle, actions, children }) {
  const { organization, handleLogout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const onLogout = async () => {
    await handleLogout();
    navigate("/login");
  };

  return (
    <div className="org-shell">
      {mobileOpen && (
        <div
          className="org-shell__backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`org-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <div className="org-sidebar__top">
          <Link to="/" className="org-brand" onClick={() => setMobileOpen(false)}>
            <img src="/favicon.svg" alt="EventCraft" className="org-brand__logo" />
            <div>
              <span className="org-brand__name">EventCraft</span>
              <span className="org-brand__tag">Organizer Studio</span>
            </div>
          </Link>

          <nav className="org-nav" aria-label="Primary navigation">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `org-nav__item ${isActive ? "is-active" : ""}`}
              onClick={() => setMobileOpen(false)}
            >
              <LayoutIcon />
              <span>Dashboard</span>
            </NavLink>
            <NavLink
              to="/events/new"
              className={({ isActive }) => `org-nav__item ${isActive ? "is-active" : ""}`}
              onClick={() => setMobileOpen(false)}
            >
              <PlusIcon />
              <span>Create Event</span>
            </NavLink>
            <NavLink
              to="/events/evt_techfest_2027/manage"
              className={({ isActive }) => `org-nav__item ${isActive ? "is-active" : ""}`}
              onClick={() => setMobileOpen(false)}
            >
              <CalendarIcon />
              <span>Event Workspace</span>
            </NavLink>
            <Link
              to="/event/techfest-2027"
              className="org-nav__item"
              onClick={() => setMobileOpen(false)}
            >
              <ExternalLinkIcon />
              <span>Featured Event Page</span>
            </Link>
          </nav>
        </div>

        <div className="org-sidebar__footer">
          <div className="org-profile-card">
            {organization?.logoUrl ? (
              <img
                src={safeMediaSrc(organization.logoUrl, "")}
                alt={organization.name}
                className="org-profile-card__avatar"
              />
            ) : (
              <div className="org-profile-card__initials" aria-hidden="true">
                {getPersonInitials(organization?.name, "NF")}
              </div>
            )}
            <div className="org-profile-card__meta">
              <strong>{organization?.name || "Organization"}</strong>
              <span>{organization?.email || ""}</span>
            </div>
          </div>

          <button type="button" className="btn btn--ghost btn--sm btn--full org-logout-btn" onClick={onLogout}>
            <LogoutIcon />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="org-main">
        <header className="org-topbar">
          <div className="org-topbar__left">
            <button
              type="button"
              className="btn btn--secondary btn--icon org-menu-btn"
              onClick={() => setMobileOpen((p) => !p)}
              aria-label="Toggle navigation menu"
            >
              <MenuIcon />
            </button>
            <div className="org-topbar__titles">
              {title && <h1>{title}</h1>}
              {subtitle && <p>{subtitle}</p>}
            </div>
          </div>

          <div className="org-topbar__right">
            {actions}
            <ThemeToggle />
          </div>
        </header>

        <main className="org-content">{children}</main>
      </div>

      <Toast />
    </div>
  );
}
