import { Component, lazy, Suspense } from "react";

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: "65vh", display: "grid", placeItems: "center", padding: "1.5rem" }}>
          <div className="card empty-state" style={{ maxWidth: 440, width: "100%", padding: "2rem" }}>
            <h2>Could not load this view</h2>
            <p>A network or asset loading interruption occurred while opening this page.</p>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => window.location.reload()}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageFallback() {
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "grid",
        placeItems: "center",
        padding: "2rem",
      }}
      role="status"
      aria-label="Loading view"
    >
      <div className="spinner" style={{ width: 26, height: 26, color: "var(--accent-primary)" }} />
    </div>
  );
}

function LazyRoute({ Component: LazyComp }) {
  return (
    <RouteErrorBoundary>
      <Suspense fallback={<PageFallback />}>
        <LazyComp />
      </Suspense>
    </RouteErrorBoundary>
  );
}

const Login = lazy(() => import("../features/Auth/pages/Login"));
const Register = lazy(() => import("../features/Auth/pages/Register"));
const DashboardPage = lazy(() => import("../features/Dashboard/pages/DashboardPage"));
const CreateEventPage = lazy(() => import("../features/Events/pages/CreateEventPage"));
const EventManagePage = lazy(() => import("../features/Events/pages/EventManagePage"));
const PublicEventPage = lazy(() => import("../features/PublicEvent/pages/PublicEventPage"));
const PublicEventsDirectoryPage = lazy(() => import("../features/PublicEvent/pages/PublicEventsDirectoryPage"));
const TicketPassPage = lazy(() => import("../features/PublicEvent/pages/TicketPassPage"));
const AdminLoginPage = lazy(() => import("../features/Admin/pages/AdminLoginPage"));
const AdminDashboardPage = lazy(() => import("../features/Admin/pages/AdminDashboardPage"));

export function LoginRoute() {
  return <LazyRoute Component={Login} />;
}

export function RegisterRoute() {
  return <LazyRoute Component={Register} />;
}

export function DashboardRoute() {
  return <LazyRoute Component={DashboardPage} />;
}

export function CreateEventRoute() {
  return <LazyRoute Component={CreateEventPage} />;
}

export function EventManageRoute() {
  return <LazyRoute Component={EventManagePage} />;
}

export function PublicEventRoute() {
  return <LazyRoute Component={PublicEventPage} />;
}

export function PublicEventsDirectoryRoute() {
  return <LazyRoute Component={PublicEventsDirectoryPage} />;
}

export function TicketPassRoute() {
  return <LazyRoute Component={TicketPassPage} />;
}

export function AdminLoginRoute() {
  return <LazyRoute Component={AdminLoginPage} />;
}

export function AdminDashboardRoute() {
  return <LazyRoute Component={AdminDashboardPage} />;
}
