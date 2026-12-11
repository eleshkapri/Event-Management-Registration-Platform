import { lazy, Suspense } from "react";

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

const Login = lazy(() => import("../features/Auth/pages/Login"));
const Register = lazy(() => import("../features/Auth/pages/Register"));
const DashboardPage = lazy(() => import("../features/Dashboard/pages/DashboardPage"));
const CreateEventPage = lazy(() => import("../features/Events/pages/CreateEventPage"));
const EventManagePage = lazy(() => import("../features/Events/pages/EventManagePage"));
const PublicEventPage = lazy(() => import("../features/PublicEvent/pages/PublicEventPage"));
const TicketPassPage = lazy(() => import("../features/PublicEvent/pages/TicketPassPage"));

export function LoginRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Login />
    </Suspense>
  );
}

export function RegisterRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Register />
    </Suspense>
  );
}

export function DashboardRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <DashboardPage />
    </Suspense>
  );
}

export function CreateEventRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <CreateEventPage />
    </Suspense>
  );
}

export function EventManageRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <EventManagePage />
    </Suspense>
  );
}

export function PublicEventRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <PublicEventPage />
    </Suspense>
  );
}

export function TicketPassRoute() {
  return (
    <Suspense fallback={<PageFallback />}>
      <TicketPassPage />
    </Suspense>
  );
}
