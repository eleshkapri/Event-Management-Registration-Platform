import { createBrowserRouter, Navigate } from "react-router";
import {
  AdminDashboardRoute,
  AdminLoginRoute,
  CreateEventRoute,
  DashboardRoute,
  EventManageRoute,
  LoginRoute,
  PublicEventRoute,
  PublicEventsDirectoryRoute,
  RegisterRoute,
  TicketPassRoute,
} from "./components/RouteLoader";
import Protected from "./features/Auth/components/Protected";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginRoute /> },
  { path: "/register", element: <RegisterRoute /> },
  {
    path: "/",
    element: (
      <Protected>
        <DashboardRoute />
      </Protected>
    ),
  },
  {
    path: "/events/new",
    element: (
      <Protected>
        <CreateEventRoute />
      </Protected>
    ),
  },
  {
    path: "/events/:eventId/manage",
    element: (
      <Protected>
        <EventManageRoute />
      </Protected>
    ),
  },
  { path: "/events", element: <PublicEventsDirectoryRoute /> },
  { path: "/event/:slug", element: <PublicEventRoute /> },
  { path: "/ticket/:registrationId", element: <TicketPassRoute /> },
  { path: "/admin/login", element: <AdminLoginRoute /> },
  {
    path: "/admin",
    element: (
      <Protected requireAdmin>
        <AdminDashboardRoute />
      </Protected>
    ),
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
