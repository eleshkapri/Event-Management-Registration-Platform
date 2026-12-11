import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { useAuth } from "../hooks/useAuth";

export default function Protected({ children, requireAdmin = false }) {
  const { organization, initializing, handleLogout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (initializing) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <div
          className="spinner"
          aria-label={requireAdmin ? "Verifying administrator session" : "Restoring organizer session"}
        />
      </div>
    );
  }

  if (!organization) {
    const target = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={requireAdmin ? "/admin/login" : "/login"}
        state={{ from: target }}
        replace
      />
    );
  }

  if (!requireAdmin && organization.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  if (requireAdmin && organization.role !== "admin") {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "1.5rem",
          background: "var(--bg-canvas)",
        }}
      >
        <div
          className="card"
          style={{ maxWidth: "460px", width: "100%", padding: "2rem", textAlign: "center" }}
        >
          <span className="badge badge--danger" style={{ marginBottom: "0.85rem" }}>
            403 &bull; Access Restricted
          </span>
          <h1 style={{ fontSize: "1.35rem", marginBottom: "0.55rem" }}>
            Administrator Privileges Required
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", marginBottom: "1.4rem" }}>
            You are signed in as an organizer account ({organization.email}). Switch to a platform
            administrator account to access global moderation and governance controls.
          </p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <Link to="/" className="btn btn--secondary">
              Back to Organizer Dashboard
            </Link>
            <button
              type="button"
              className="btn btn--primary"
              onClick={async () => {
                await handleLogout();
                navigate("/admin/login", { replace: true });
              }}
            >
              Sign out &amp; Switch to Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
