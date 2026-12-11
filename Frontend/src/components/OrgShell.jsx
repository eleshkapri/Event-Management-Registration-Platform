import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { useAuth } from "../features/Auth/hooks/useAuth";
import { getPersonInitials } from "../utils/format";
import { safeMediaSrc } from "../utils/security";
import {
  CalendarIcon,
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
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isManageRoute = /^\/events\/[^/]+\/manage/.test(location.pathname);
  const safeLogoUrl = safeMediaSrc(organization?.logoUrl, "");

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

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

      <aside id="org-sidebar-nav" className={`org-sidebar ${mobileOpen ? "is-open" : ""}`}>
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
            <Link
              to="/events/latest/manage"
              className={`org-nav__item ${isManageRoute ? "is-active" : ""}`}
              onClick={() => setMobileOpen(false)}
            >
              <CalendarIcon />
              <span>Event Workspace</span>
            </Link>
          </nav>
        </div>

        <div className="org-sidebar__footer">
          <div className="org-profile-card">
            {safeLogoUrl ? (
              <img
                src={safeLogoUrl}
                alt={organization?.name || "Organization logo"}
                className="org-profile-card__avatar"
              />
            ) : (
              <div className="org-profile-card__initials" aria-hidden="true">
                {getPersonInitials(organization?.name, "EC")}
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
              aria-expanded={mobileOpen}
              aria-controls="org-sidebar-nav"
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
