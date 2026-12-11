import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { ExternalLinkIcon, EyeIcon, ShieldIcon } from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import { sanitizeText } from "../../../utils/security";
import { useAuth } from "../../Auth/hooks/useAuth";
import "../../Auth/style/auth.scss";
import "../style/admin.scss";

export default function AdminLoginPage() {
  const { organization, initializing, handleAdminLogin, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  if (!initializing && organization?.role === "admin") {
    return <Navigate to="/admin" replace />;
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
      setError("Please enter a valid administrator email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    try {
      await handleAdminLogin({ email: cleanEmail, password });
      setFailedAttempts(0);
      setLockedUntil(0);
      navigate("/admin", { replace: true });
    } catch (err) {
      const nextFails = activeAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= 5) {
        setLockedUntil(Date.now() + 20 * 1000);
        setError("Too many failed login attempts. Temporarily locked for 20 seconds.");
      } else {
        setError(err?.response?.data?.message || "Invalid administrator credentials.");
      }
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-showcase admin-login-showcase">
        <div className="auth-showcase__scrim" />

        <div className="auth-showcase__inner">
          <Link to="/" className="auth-showcase__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>

          <div className="auth-showcase__copy anim-enter">
            <span className="pill">
              <ShieldIcon size={14} /> Platform Governance
            </span>
            <h2>
              Global tenant oversight and <span>event safety moderation</span>.
            </h2>
            <p>
              Monitor registered organizations, track live ticket allocations across every event,
              suspend non-compliant tenants, and take down policy-violating listings instantaneously.
            </p>
          </div>
        </div>

        <div className="auth-showcase__floating-card anim-float">
          <div className="card-row">
            <strong>Strict Server-Side RBAC Enforced</strong>
            <span className="chip">Admin Role Only</span>
          </div>
          <div className="card-meta">
            <span>Organization suspension</span>
            <span>&bull;</span>
            <span>Instant event takedown</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__top">
          <Link to="/login" className="btn btn--ghost btn--sm">
            <ExternalLinkIcon />
            <span>Organizer Sign In</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="auth-panel__box anim-enter">
          <div className="auth-panel__header">
            <h1>Platform Admin Console</h1>
            <p>Sign in with your administrator credentials to manage organizations and events.</p>
          </div>

          {organization && organization.role !== "admin" && (
            <div className="auth-panel__alert" style={{ background: "var(--accent-soft)", color: "var(--text-primary)", border: "1px solid var(--border-default)" }}>
              Signed in as organizer ({organization.email}). Signing in here replaces your session with administrator access, or{" "}
              <Link to="/" style={{ textDecoration: "underline", fontWeight: 600 }}>return to studio</Link>.
            </div>
          )}

          {error && <div className="auth-panel__alert auth-panel__alert--error">{error}</div>}

          <form className="auth-panel__form" onSubmit={onSubmit} noValidate>
            <div className="field-group">
              <label htmlFor="admin-login-email">
                Administrator Email <span className="req-star">*</span>
              </label>
              <input
                id="admin-login-email"
                type="email"
                autoComplete="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@eventcraft.in"
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="admin-login-password">
                Password <span className="req-star">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="admin-login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  maxLength={128}
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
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
              <span>{loading ? "Authenticating..." : "Sign in to Admin Console"}</span>
            </button>
          </form>

          <p className="auth-panel__footer">
            Managing your own organization? <Link to="/login">Go to Organizer Workspace</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
