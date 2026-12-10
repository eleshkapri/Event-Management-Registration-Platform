import { Navigate } from "react-router";
import { useAuth } from "../hooks/useAuth";

export default function Protected({ children }) {
  const { organization, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <div className="spinner" aria-label="Loading workspace" />
      </div>
    );
  }

  if (!organization) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
