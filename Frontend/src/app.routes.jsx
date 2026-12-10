import { createBrowserRouter, Navigate } from "react-router";
import Protected from "./features/Auth/components/Protected";
import Login from "./features/Auth/pages/Login";
import Register from "./features/Auth/pages/Register";
import DashboardPage from "./features/Dashboard/pages/DashboardPage";
import CreateEventPage from "./features/Events/pages/CreateEventPage";
import EventManagePage from "./features/Events/pages/EventManagePage";
import PublicEventPage from "./features/PublicEvent/pages/PublicEventPage";
import TicketPassPage from "./features/PublicEvent/pages/TicketPassPage";

export const router = createBrowserRouter([
  { path: "/login", element: <Login /> },
  { path: "/register", element: <Register /> },
  {
    path: "/",
    element: (
      <Protected>
        <DashboardPage />
      </Protected>
    ),
  },
  {
    path: "/events/new",
    element: (
      <Protected>
        <CreateEventPage />
      </Protected>
    ),
  },
  {
    path: "/events/:eventId/manage",
    element: (
      <Protected>
        <EventManagePage />
      </Protected>
    ),
  },
  { path: "/event/:slug", element: <PublicEventPage /> },
  { path: "/ticket/:registrationId", element: <TicketPassPage /> },
  { path: "*", element: <Navigate to="/" replace /> },
]);
