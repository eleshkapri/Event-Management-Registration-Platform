import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { ExternalLinkIcon, EyeIcon, UploadCloudIcon } from "../../../components/Icons";
import ThemeToggle from "../../../components/ThemeToggle";
import { sanitizeText, validateImageWithSignature } from "../../../utils/security";
import { useAuth } from "../hooks/useAuth";
import "../style/auth.scss";

export default function Register() {
  const { organization, initializing, handleRegister, loading } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    description: "",
  });
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState("");
  const [logoError, setLogoError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");

  useEffect(() => {
    return () => {
      if (logoPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  if (!initializing && organization) {
    return <Navigate to={organization.role === "admin" ? "/admin" : "/"} replace />;
  }

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
    setServerError("");
  };

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = await validateImageWithSignature(file, 3);
    if (!check.valid) {
      setLogoError(check.error);
      setLogoFile(null);
      e.target.value = "";
      return;
    }
    setLogoError("");
    if (logoPreviewUrl.startsWith("blob:")) URL.revokeObjectURL(logoPreviewUrl);
    setLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
  };

  const passwordStrength = (() => {
    const p = form.password;
    if (!p) return { pct: 0, label: "", color: "transparent" };
    let score = 0;
    if (p.length >= 8) score += 1;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score += 1;
    if (/[0-9!@#$%^&*]/.test(p)) score += 1;
    if (score <= 1) return { pct: 35, label: "Weak", color: "var(--status-danger-text)" };
    if (score === 2) return { pct: 68, label: "Good", color: "var(--status-warn-text)" };
    return { pct: 100, label: "Strong", color: "var(--status-success-text)" };
  })();

  const validate = () => {
    const next = {};
    const cleanName = sanitizeText(form.name, 120);
    const cleanEmail = sanitizeText(form.email, 120).toLowerCase();
    const cleanPhone = sanitizeText(form.phone, 40);
    const cleanDesc = sanitizeText(form.description, 1000);

    if (cleanName.length < 2) next.name = "Organization name must be at least 2 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      next.email = "Enter a valid email address.";
    }
    if (!/^[+\d\s()-]{7,18}$/.test(cleanPhone) || cleanPhone.replace(/\D/g, "").length < 6) {
      next.phone = "Enter a valid phone number.";
    }
    if (form.password.length < 8) next.password = "Password must be at least 8 characters.";
    if (cleanDesc.length < 10) {
      next.description = "Please provide an organization summary (at least 10 characters).";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (loading || !validate()) return;
    setServerError("");

    try {
      await handleRegister({
        name: sanitizeText(form.name, 120),
        email: sanitizeText(form.email, 120).toLowerCase(),
        phone: sanitizeText(form.phone, 40),
        password: form.password,
        description: sanitizeText(form.description, 1000),
        logoFile,
      });
      navigate("/", { replace: true });
    } catch (err) {
      setServerError(err?.response?.data?.message || "Could not create organization account.");
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-showcase">
        <img src="/images/workshop-table.jpg" alt="" className="auth-showcase__bg" decoding="async" />
        <div className="auth-showcase__scrim" />

        <div className="auth-showcase__inner">
          <Link to="/" className="auth-showcase__brand">
            <img src="/favicon.svg" alt="EventCraft" />
            <span>EventCraft</span>
          </Link>

          <div className="auth-showcase__copy anim-enter">
            <span className="pill">Organization Onboarding</span>
            <h2>
              Publish polished event pages and manage <span>registrations effortlessly</span>.
            </h2>
            <p>
              Every organization receives an isolated workspace with custom branding, flexible
              landing layouts, free ticket capacities, and exportable participant records.
            </p>
          </div>
        </div>

        <div className="auth-showcase__floating-card anim-float">
          <div className="card-row">
            <strong>Built-in Ownership Isolation</strong>
            <span className="chip">Server-Enforced</span>
          </div>
          <div className="card-meta">
            <span>Custom Logo &amp; Profile</span>
            <span>&bull;</span>
            <span>Unlimited Free Events</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel__top">
          <Link to="/events" className="btn btn--ghost btn--sm">
            <ExternalLinkIcon />
            <span>Explore Live Events</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="auth-panel__box anim-enter">
          <div className="auth-panel__header">
            <h1>Register your organization</h1>
            <p>Fill out your organization profile to open your event dashboard.</p>
          </div>

          {serverError && <div className="auth-panel__alert auth-panel__alert--error">{serverError}</div>}

          <form className="auth-panel__form" onSubmit={onSubmit} noValidate>
            <div className="field-group">
              <label htmlFor="org-name">
                Organization Name <span className="req-star">*</span>
              </label>
              <input
                id="org-name"
                autoComplete="organization"
                maxLength={120}
                className={`input ${errors.name ? "is-invalid" : ""}`}
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                placeholder="e.g. Northstar Engineering Forum"
              />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>

            <div className="auth-panel__row-2">
              <div className="field-group">
                <label htmlFor="org-email">
                  Email <span className="req-star">*</span>
                </label>
                <input
                  id="org-email"
                  type="email"
                  autoComplete="email"
                  maxLength={120}
                  className={`input ${errors.email ? "is-invalid" : ""}`}
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="team@org.com"
                />
                {errors.email && <span className="field-error">{errors.email}</span>}
              </div>

              <div className="field-group">
                <label htmlFor="org-phone">
                  Phone <span className="req-star">*</span>
                </label>
                <input
                  id="org-phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={40}
                  className={`input ${errors.phone ? "is-invalid" : ""}`}
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  placeholder="+91 98765 43210"
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="org-password">
                Password <span className="req-star">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="org-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={128}
                  className={`input ${errors.password ? "is-invalid" : ""}`}
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  placeholder="Create a strong password"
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
              {form.password && (
                <div className="strength-meter">
                  <div className="strength-meter__bar">
                    <span
                      style={{
                        transform: `scaleX(${passwordStrength.pct / 100})`,
                        backgroundColor: passwordStrength.color,
                      }}
                    />
                  </div>
                  <small>{passwordStrength.label}</small>
                </div>
              )}
              {errors.password && <span className="field-error">{errors.password}</span>}
            </div>

            <div className="field-group">
              <label htmlFor="org-logo">Organization Logo</label>
              <label className="dropzone-box" htmlFor="org-logo">
                {logoPreviewUrl ? (
                  <img src={logoPreviewUrl} alt="Logo preview" className="dropzone-box__avatar" />
                ) : (
                  <UploadCloudIcon />
                )}
                <strong style={{ fontSize: "0.84rem" }}>
                  {logoPreviewUrl ? "Click to change logo" : "Upload organization logo"}
                </strong>
                <span className="field-hint">PNG, JPG, or WebP (Max 3MB)</span>
                <input
                  id="org-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={handleLogoChange}
                />
              </label>
              {logoError && <span className="field-error">{logoError}</span>}
            </div>

            <div className="field-group">
              <label htmlFor="org-desc">
                Description <span className="req-star">*</span>
              </label>
              <textarea
                id="org-desc"
                className={`textarea ${errors.description ? "is-invalid" : ""}`}
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                placeholder="Describe the conferences, workshops, or community events your organization hosts."
              />
              {errors.description && <span className="field-error">{errors.description}</span>}
            </div>

            <button type="submit" className="btn btn--primary btn--lg btn--full" disabled={loading}>
              {loading && <span className="spinner" />}
              <span>{loading ? "Creating Organization..." : "Create Organization Account"}</span>
            </button>
          </form>

          <p className="auth-panel__footer">
            Already registered? <Link to="/login">Sign in instead</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
