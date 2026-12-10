import { Navigate, useLocation } from "react-router";
import { useAuth } from "../hooks/useAuth";

export default function Protected({ children }) {
  const { organization, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <div className="spinner" aria-label="Restoring organizer session" />
      </div>
    );
  }

  if (!organization) {
    const target = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from: target }} replace />;
  }

  return children;
}
