import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { ExternalLinkIcon, EyeIcon } from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import { safeInternalPath, sanitizeText } from "../../../utils/security";
import { useAuth } from "../hooks/useAuth";
import "../style/auth.scss";

export default function Login() {
  const { organization, initializing, handleLogin, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  const redirectTo = safeInternalPath(location.state?.from, "/");
  const successMessage = location.state?.message;

  if (!initializing && organization) {
    const destination = organization.role === "admin" ? "/admin" : redirectTo;
    return <Navigate to={destination} replace />;
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const now = Date.now();
    if (lockedUntil > now) {
      const waitSec = Math.ceil((lockedUntil - now) / 1000);
      setError(`Too many failed attempts. Please wait ${waitSec}s before trying again.`);
      return;
    }
    const activeAttempts = lockedUntil ? 0 : failedAttempts;
    if (lockedUntil) {
      setLockedUntil(0);
      setFailedAttempts(0);
    }

    setError("");
    const cleanEmail = sanitizeText(email, 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid organization email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    try {
      await handleLogin({ email: cleanEmail, password });
      setFailedAttempts(0);
      setLockedUntil(0);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const nextFails = activeAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= 5) {
        setLockedUntil(Date.now() + 20 * 1000);
        setError("Too many failed login attempts. Temporarily locked for 20 seconds.");
      } else {
        setError(err?.response?.data?.message || "Invalid email or password.");
      }
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-showcase">
        <img src="/images/hero-auditorium.jpg" alt="" className="auth-showcase__bg" decoding="async" />
        <div className="auth-showcase__scrim" />

        <div className="auth-showcase__inner">
          <Link to="/" className="auth-showcase__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>

          <div className="auth-showcase__copy anim-enter">
            <span className="pill">Organizer Workspace</span>
            <h2>
              Design event pages and manage <span>attendee registrations</span> in one place.
            </h2>
            <p>
              Build bespoke event pages without code, configure dynamic registration forms,
              enforce category seat caps, and export attendee rosters cleanly.
            </p>
          </div>
        </div>

        <div className="auth-showcase__floating-card anim-float">
          <div className="card-row">
            <strong>TechFest 2027 — Distributed Systems Summit</strong>
            <span className="chip">Feb 18, 2027 • New Delhi</span>
          </div>
          <div className="card-meta">
            <span>174 of 250 seats claimed</span>
            <span>&bull;</span>
            <span>3 ticket categories active</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__top">
          <Link to="/event/techfest-2027" className="btn btn--ghost btn--sm">
            <ExternalLinkIcon />
            <span>Explore Live Event</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="auth-panel__box anim-enter">
          <div className="auth-panel__header">
            <h1>Sign in to your organization</h1>
            <p>Manage your event pages, registration forms, and attendee check-ins.</p>
          </div>

          {successMessage && !error && (
            <div className="auth-panel__alert auth-panel__alert--success">{successMessage}</div>
          )}
          {error && <div className="auth-panel__alert auth-panel__alert--error">{error}</div>}

          <form className="auth-panel__form" onSubmit={onSubmit} noValidate>
            <div className="field-group">
              <label htmlFor="login-email">
                Organization Email <span className="req-star">*</span>
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="events@yourorganization.org"
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="login-password">
                Password <span className="req-star">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  maxLength={128}
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon off={showPassword} />
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn--primary btn--lg btn--full" disabled={loading}>
              {loading && <span className="spinner" />}
              <span>{loading ? "Signing in..." : "Sign in"}</span>
            </button>
          </form>

          <p className="auth-panel__footer">
            New organization? <Link to="/register">Register your organization</Link>
          </p>
          <p className="auth-panel__footer" style={{ marginTop: "0.55rem" }}>
            Platform administrator? <Link to="/admin/login">Open Admin Portal</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
