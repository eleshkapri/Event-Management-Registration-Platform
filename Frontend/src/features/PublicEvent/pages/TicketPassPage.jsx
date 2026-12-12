import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import ThemeToggle from "../../../components/ThemeToggle";
import Toast from "../../../components/Toast";
import { useAuth } from "../../Auth/hooks/useAuth";
import RegistrationConfirmation from "../components/RegistrationConfirmation";
import { getPublicTicketPass } from "../publicEvent.api";
import "../style/publicEvent.scss";

export default function TicketPassPage() {
  const { registrationId } = useParams();
  const { organization } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [retryTick, setRetryTick] = useState(0);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState(0);

  const requestKey = `${registrationId}:${retryTick}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    async function loadTicket() {
      try {
        const res = await getPublicTicketPass(registrationId);
        if (cancelled) return;
        setTicket(res.ticket);
        setError("");
        setErrorStatus(0);
      } catch (err) {
        if (cancelled) return;
        setTicket(null);
        setErrorStatus(err?.response?.status || 500);
        setError(err?.response?.data?.message || "This ticket pass could not be found.");
      } finally {
        if (!cancelled) setLoadedKey(requestKey);
      }
    }
    loadTicket();
    return () => {
      cancelled = true;
    };
  }, [registrationId, requestKey]);

  const homeDestination = organization?.role === "admin" ? "/admin" : organization ? "/" : "/login";

  return (
    <div className="public-page-shell">
      <header className="public-topbar">
        <Link
          to={ticket?.event?.slug ? `/event/${ticket.event.slug}` : homeDestination}
          className="public-topbar__brand"
        >
          <img src="/favicon.svg" alt="EventCraft" />
          <span>EventCraft</span>
        </Link>

        <div className="public-topbar__actions">
          <Link to="/events" className="btn btn--ghost btn--sm">
            Browse Events
          </Link>
          {ticket?.event?.slug && (
            <Link to={`/event/${ticket.event.slug}`} className="btn btn--secondary btn--sm">
              Event Page
            </Link>
          )}
          {organization ? (
            <Link to={organization.role === "admin" ? "/admin" : "/"} className="btn btn--secondary btn--sm">
              {organization.role === "admin" ? "Admin Console" : "Dashboard"}
            </Link>
          ) : (
            <Link to="/login" className="btn btn--secondary btn--sm">
              Organizer Sign In
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="public-main">
        {loading ? (
          <div className="card event-row-card--skeleton" style={{ height: 340 }} />
        ) : !ticket ? (
          <div className="card empty-state public-not-found" role="status">
            <h2>Ticket Pass Not Found</h2>
            <p>{error || "Check your Registration ID or scan the pass QR code again."}</p>
            <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap", justifyContent: "center" }}>
              {errorStatus >= 500 && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => setRetryTick((n) => n + 1)}
                >
                  Retry Verification
                </button>
              )}
              {organization && (
                <Link to={organization.role === "admin" ? "/admin" : "/"} className="btn btn--secondary btn--sm">
                  {organization.role === "admin" ? "Admin Console" : "Organizer Dashboard"}
                </Link>
              )}
            </div>
          </div>
        ) : (
          <RegistrationConfirmation confirmation={ticket} standaloneTicketView />
        )}
      </main>

      <Toast />
    </div>
  );
}
