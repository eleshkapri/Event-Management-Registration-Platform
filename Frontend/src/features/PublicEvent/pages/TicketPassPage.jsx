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
  const [loadedId, setLoadedId] = useState("");
  const [error, setError] = useState("");

  const loading = loadedId !== registrationId;

  useEffect(() => {
    let cancelled = false;
    async function loadTicket() {
      try {
        const res = await getPublicTicketPass(registrationId);
        if (cancelled) return;
        setTicket(res.ticket);
        setError("");
      } catch (err) {
        if (cancelled) return;
        setTicket(null);
        setError(err?.response?.data?.message || "This ticket pass could not be found.");
      } finally {
        if (!cancelled) setLoadedId(registrationId);
      }
    }
    loadTicket();
    return () => {
      cancelled = true;
    };
  }, [registrationId]);

  return (
    <div className="public-page-shell">
      <header className="public-topbar">
        <Link
          to={ticket?.event?.slug ? `/event/${ticket.event.slug}` : "/"}
          className="public-topbar__brand"
        >
          <img src="/favicon.svg" alt="EventCraft" />
          <span>EventCraft</span>
        </Link>

        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          {ticket?.event?.slug && (
            <Link to={`/event/${ticket.event.slug}`} className="btn btn--secondary btn--sm">
              Event Page
            </Link>
          )}
          {organization ? (
            <Link to="/" className="btn btn--secondary btn--sm">
              Dashboard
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
            <Link to="/" className="btn btn--primary btn--sm">
              Back to EventCraft
            </Link>
          </div>
        ) : (
          <RegistrationConfirmation confirmation={ticket} standaloneTicketView />
        )}
      </main>

      <Toast />
    </div>
  );
}
