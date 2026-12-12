import { memo, useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  VideoIcon,
} from "../../../components/Icons";
import { useScrollReveal } from "../../../hooks/useMotion";
import { FONT_PRESETS, THEME_PRESETS } from "../../../services/mockData";
import {
  formatTimeRange,
  getCalendarParts,
  getPersonInitials,
  splitVenueDisplay,
} from "../../../utils/format";
import { safeEmailHref, safeMediaSrc, sanitizeHttpUrl } from "../../../utils/security";
import { resetPointerSpotlight, trackPointerSpotlight } from "../../../utils/spotlight";
import "../style/landingRenderer.scss";

const LandingPageRenderer = memo(function LandingPageRenderer({
  event,
  previewMode = false,
  onRegisterClick,
  children,
}) {
  const [openFaq, setOpenFaq] = useState(0);

  const config = event?.landingPageConfig || {};
  const palette = THEME_PRESETS.find((t) => t.id === config.themeColorId) || THEME_PRESETS[0];
  const font = FONT_PRESETS.find((f) => f.id === config.fontId) || FONT_PRESETS[0];

  const totalCapacity = event?.maxCapacity || 0;
  const totalClaimed = (event?.ticketCategories || []).reduce(
    (sum, t) => sum + (t.registeredCount || 0),
    0
  );
  const seatsRemaining = Math.max(0, totalCapacity - totalClaimed);

  const cal = getCalendarParts(event?.date);
  const timeDisplay = formatTimeRange(event?.startTime, event?.endTime);
  const venueInfo = splitVenueDisplay(event?.venue, event?.mode);
  const organizerName = String(event?.organizerDetails || "").split("—")[0].trim();

  const enabledSections = (config.sections || []).filter((s) => s.enabled !== false);
  const hasSchedule = enabledSections.some((s) => s.type === "schedule");
  useScrollReveal(
    `${event?.id}-${enabledSections.length}-${config.templateId}-${event?.galleryImages?.length || 0}-${event?.ticketCategories?.length || 0}`
  );

  const heroTemplateClass =
    config.templateId === "summit-split" ? "lp-hero--split" : "lp-hero--editorial";

  const scrollToSection = (sectionTypeOrId) => {
    const direct = document.getElementById(sectionTypeOrId);
    if (direct) {
      direct.scrollIntoView({ behavior: "smooth" });
      return;
    }
    const secEl = document.querySelector(`[data-section-type="${sectionTypeOrId}"]`);
    if (secEl) secEl.scrollIntoView({ behavior: "smooth" });
  };

  const handleRegisterCta = () => {
    if (onRegisterClick) {
      onRegisterClick();
      return;
    }
    scrollToSection("public-registration-section");
  };

  const safeLogoUrl = safeMediaSrc(event?.logoUrl, "");
  const safePromoVideoUrl = sanitizeHttpUrl(event?.promoVideoUrl || "");
  const heroHeadline = String(config.heroHeadline || event?.name || "");
  const heroWords = useMemo(
    () => heroHeadline.trim().split(/\s+/).filter(Boolean),
    [heroHeadline]
  );

  return (
    <div
      className="lp-root"
      style={{
        "--lp-primary": palette.primary,
        "--lp-accent": palette.accent,
        "--lp-brand-surface": palette.surface,
        "--lp-brand-ink": palette.ink,
        "--lp-font": font.css,
      }}
    >
      {!previewMode && (
        <div className="lp-scroll-rail" aria-hidden="true">
          <div className="lp-scroll-rail__fill" />
        </div>
      )}

      {/* Hero Section */}
      <header className={`lp-hero ${heroTemplateClass}`}>
        <div className="lp-hero__copy">
          <div className="lp-hero__eyebrow anim-enter" style={{ "--stagger": "0ms" }}>
            {safeLogoUrl ? (
              <img
                src={safeLogoUrl}
                alt={organizerName || event?.name || "Event emblem"}
                className="lp-hero__emblem"
                decoding="async"
              />
            ) : (
              <span className="eyebrow-dot" />
            )}
            <span>{event?.category || "Featured Event"}</span>
            {organizerName && (
              <>
                <span className="sep">&bull;</span>
                <span>Hosted by {organizerName}</span>
              </>
            )}
          </div>

          <h1 className="lp-hero__title" aria-label={heroHeadline}>
            {heroWords.map((word, wIdx) => (
              <span key={`${word}-${wIdx}`} className="lp-word-wrap" aria-hidden="true">
                <span className="lp-word" style={{ "--word-idx": wIdx }}>
                  {word}
                </span>
              </span>
            ))}
          </h1>
          <p className="lp-hero__sub anim-enter" style={{ "--stagger": "140ms" }}>
            {config.heroSubheadline || event?.description}
          </p>

          {/* Luma-style Structured Date & Location Cards */}
          <div className="lp-meta-strip anim-enter" style={{ "--stagger": "200ms" }}>
            <div className="lp-meta-card">
              <div className="lp-cal-leaf" aria-hidden="true">
                <span className="lp-cal-leaf__month">{cal.month}</span>
                <span className="lp-cal-leaf__day">{cal.day}</span>
              </div>
              <div className="lp-meta-card__text">
                <strong>{cal.weekday}</strong>
                <span>{timeDisplay}</span>
              </div>
            </div>

            <div className="lp-meta-card">
              <div className="lp-meta-icon" aria-hidden="true">
                {event?.mode === "online" ? <VideoIcon /> : <MapPinIcon />}
              </div>
              <div className="lp-meta-card__text">
                <strong>{venueInfo.primary}</strong>
                <span>{venueInfo.secondary}</span>
              </div>
            </div>
          </div>

          {(config.highlights || []).length > 0 && (
            <div className="lp-hero__highlights anim-enter" style={{ "--stagger": "260ms" }}>
              {config.highlights.map((item, idx) => (
                <span key={`${item}-${idx}`} className="lp-hero__highlight-chip">
                  {item}
                </span>
              ))}
            </div>
          )}

          <div className="lp-hero__cta-row anim-enter" style={{ "--stagger": "320ms" }}>
            <button type="button" className="lp-cta-btn" onClick={handleRegisterCta}>
              <span>
                {!previewMode && event?.closedReason === "before_start"
                  ? "Registrations Coming Soon"
                  : !previewMode && event?.isRegistrationOpen === false
                    ? event?.closedReason === "sold_out"
                      ? "Sold Out (0 left)"
                      : "Registrations Closed"
                    : `Reserve Free Seat (${seatsRemaining} left)`}
              </span>
              <ArrowRightIcon />
            </button>

            {hasSchedule && !previewMode && (
              <button
                type="button"
                className="lp-secondary-btn"
                onClick={() => scrollToSection("schedule")}
              >
                View Schedule
              </button>
            )}

            {safePromoVideoUrl && !previewMode && (
              <a
                href={safePromoVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="lp-secondary-btn"
              >
                <VideoIcon />
                <span>Watch Teaser</span>
              </a>
            )}
          </div>
        </div>

        <div className="lp-hero__media anim-enter" style={{ "--stagger": "180ms" }}>
          <div className="lp-hero__media-frame">
            <img
              src={safeMediaSrc(event?.bannerUrl, "/images/hero-auditorium.jpg")}
              alt={event?.name || "Event Banner"}
              decoding="async"
            />
          </div>
          {config.templateId !== "summit-split" && (
            <div className="lp-hero__floating-pill">
              <span className="live-pulse-dot" />
              <span>
                {seatsRemaining > 0
                  ? `${seatsRemaining} of ${totalCapacity} seats available`
                  : "All seats filled"}
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Dynamic Sections */}
      <div className="lp-sections">
        {enabledSections.map((sec) => (
          <section
            key={sec.id}
            id={previewMode ? undefined : `lp-sec-${sec.id}`}
            data-section-type={sec.type}
            className="lp-section"
          >
            <div className="lp-section__head">
              <h2>{sec.title}</h2>
              <span>{sec.type}</span>
            </div>

            {sec.type === "about" && (
              <div className="lp-about-grid">
                <div className="lp-about-summary" data-reveal={previewMode ? undefined : "true"}>
                  <p>{sec.data?.summary || event?.description}</p>
                </div>
                <ul className="lp-about-callouts">
                  {(sec.data?.callouts || []).map((c, i) => (
                    <li
                      key={i}
                      className="lp-about-callout"
                      data-reveal={previewMode ? undefined : "true"}
                      style={{ "--reveal-delay": `${Math.min(i * 45, 160)}ms` }}
                      onMouseMove={trackPointerSpotlight}
                    >
                      <span className="lp-about-callout__index" aria-hidden="true">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="lp-about-callout__text">{c}</span>
                      <span className="lp-about-callout__check" aria-hidden="true">
                        <CheckCircleIcon size={15} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {sec.type === "schedule" && (
              <div className="lp-schedule-list">
                {(sec.data?.items || []).map((item, i) => {
                  const hostName = item.speaker || "Event Team";
                  const initials = getPersonInitials(hostName, "EV");
                  return (
                    <div
                      key={i}
                      className="lp-schedule-row"
                      data-reveal={previewMode ? undefined : "true"}
                      style={{ "--reveal-delay": `${Math.min(i * 40, 160)}ms` }}
                    >
                      <span className="lp-schedule-node" aria-hidden="true">
                        <span className="lp-schedule-node__dot" />
                      </span>
                      <article
                        className="lp-schedule-item"
                        onMouseMove={trackPointerSpotlight}
                      >
                        <div className="lp-schedule-item__time">
                          <ClockIcon size={13} aria-hidden="true" />
                          <span>{item.time}</span>
                        </div>

                        <div className="lp-schedule-item__body">
                          <div className="lp-schedule-item__title">{item.title}</div>
                          <div className="lp-schedule-item__speaker">
                            <span
                              className={`lp-schedule-item__avatar lp-schedule-item__avatar--tone-${i % 4}`}
                              aria-hidden="true"
                            >
                              {initials}
                            </span>
                            <span>{hostName}</span>
                          </div>
                        </div>

                        {item.track && (
                          <div className="lp-schedule-item__meta">
                            <span className="track">
                              <span className="track__dot" aria-hidden="true" />
                              {item.track}
                            </span>
                            <span className="lp-schedule-item__arrow" aria-hidden="true">
                              <ArrowRightIcon size={14} />
                            </span>
                          </div>
                        )}
                      </article>
                    </div>
                  );
                })}
              </div>
            )}

            {sec.type === "speakers" && (
              <div className="lp-speakers-grid">
                {(sec.data?.items || []).map((sp, i) => {
                  const initials = getPersonInitials(sp.name, "SP");
                  return (
                    <article
                      key={i}
                      className="lp-speaker-card tilt-card"
                      data-reveal={previewMode ? undefined : "true"}
                      style={{ "--reveal-delay": `${Math.min(i * 55, 165)}ms` }}
                      onMouseMove={trackPointerSpotlight}
                      onMouseLeave={resetPointerSpotlight}
                    >
                      <div className="lp-speaker-card__head">
                        <div
                          className={`lp-speaker-crest lp-speaker-crest--tone-${i % 4}`}
                          aria-hidden="true"
                        >
                          <span className="lp-speaker-crest__orbit" />
                          <span className="lp-speaker-crest__shape" />
                          <span className="lp-speaker-crest__letters">
                            <span className="first">{initials[0]}</span>
                            <span className="last">{initials[1] || ""}</span>
                          </span>
                        </div>
                        <span className="lp-speaker-card__badge">Keynote Speaker</span>
                      </div>
                      <h3>{sp.name}</h3>
                      <div className="role">{sp.role}</div>
                      <p>{sp.bio}</p>
                    </article>
                  );
                })}
              </div>
            )}

            {sec.type === "sponsors" && (
              <div className="lp-sponsors-grid">
                {(sec.data?.items || []).map((s, i) => {
                  const initials = getPersonInitials(s.name, "SP");
                  return (
                    <article
                      key={i}
                      className="lp-sponsor-tile tilt-card"
                      data-reveal={previewMode ? undefined : "true"}
                      style={{ "--reveal-delay": `${Math.min(i * 45, 160)}ms` }}
                      onMouseMove={trackPointerSpotlight}
                      onMouseLeave={resetPointerSpotlight}
                    >
                      <div className="lp-sponsor-tile__head">
                        <span
                          className={`lp-sponsor-tile__crest lp-sponsor-tile__crest--tone-${i % 4}`}
                          aria-hidden="true"
                        >
                          <span className="lp-sponsor-tile__initials">{initials}</span>
                        </span>
                        <span className="lp-sponsor-tile__corner" aria-hidden="true">
                          <ArrowRightIcon size={14} />
                        </span>
                      </div>

                      <strong className="lp-sponsor-tile__name">{s.name}</strong>

                      {s.tier && (
                        <span className="lp-sponsor-tile__tier">
                          <span className="lp-sponsor-tile__tier-dot" aria-hidden="true" />
                          {s.tier}
                        </span>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {sec.type === "venue" && (
              <div className="lp-info-grid">
                <div
                  className="info-tile"
                  data-reveal={previewMode ? undefined : "true"}
                  style={{ "--reveal-delay": "0ms" }}
                  onMouseMove={trackPointerSpotlight}
                >
                  <div className="info-tile__icon" aria-hidden="true">
                    {event?.mode === "online" ? <VideoIcon /> : <BuildingIcon />}
                  </div>
                  <small>Venue &amp; Format</small>
                  <strong>
                    {sec.data?.venueName || (event?.mode === "online" ? "Online Stream" : event?.venue)}
                  </strong>
                </div>
                <div
                  className="info-tile"
                  data-reveal={previewMode ? undefined : "true"}
                  style={{ "--reveal-delay": "50ms" }}
                  onMouseMove={trackPointerSpotlight}
                >
                  <div className="info-tile__icon" aria-hidden="true">
                    <MapPinIcon />
                  </div>
                  <small>Address &amp; Access</small>
                  <strong>
                    {sec.data?.address ||
                      (event?.mode === "hybrid"
                        ? [event?.venue, event?.meetingLink].filter(Boolean).join(" • ")
                        : event?.venue || event?.meetingLink || "Access details shared on confirmation")}
                  </strong>
                </div>
                <div
                  className="info-tile"
                  data-reveal={previewMode ? undefined : "true"}
                  style={{ "--reveal-delay": "100ms" }}
                  onMouseMove={trackPointerSpotlight}
                >
                  <div className="info-tile__icon" aria-hidden="true">
                    <ClockIcon />
                  </div>
                  <small>Arrival Notes</small>
                  <strong>
                    {sec.data?.instructions || "Present your Registration ID and photo ID at check-in."}
                  </strong>
                </div>
              </div>
            )}

            {sec.type === "faqs" && (
              <div className="lp-faq-list">
                {(sec.data?.items || []).map((faq, i) => {
                  const isOpen = openFaq === i;
                  return (
                    <div
                      key={i}
                      className={`lp-faq-item ${isOpen ? "is-open" : ""}`}
                      data-reveal={previewMode ? undefined : "true"}
                      style={{ "--reveal-delay": `${Math.min(i * 45, 160)}ms` }}
                      onMouseMove={trackPointerSpotlight}
                    >
                      <button
                        type="button"
                        className="lp-faq-item__q"
                        onClick={() => setOpenFaq(isOpen ? -1 : i)}
                        aria-expanded={isOpen}
                      >
                        <span className="lp-faq-item__left">
                          <span className="lp-faq-item__num">{String(i + 1).padStart(2, "0")}</span>
                          <span>{faq.q}</span>
                        </span>
                        <span className="lp-faq-item__toggle" aria-hidden="true">
                          <PlusIcon />
                        </span>
                      </button>
                      <div className={`lp-faq-item__panel ${isOpen ? "is-open" : ""}`}>
                        <div className="lp-faq-item__a">
                          <div>{faq.a}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {sec.type === "contact" && (
              <div className="lp-info-grid">
                <div
                  className="info-tile"
                  data-reveal={previewMode ? undefined : "true"}
                  style={{ "--reveal-delay": "0ms" }}
                  onMouseMove={trackPointerSpotlight}
                >
                  <div className="info-tile__icon" aria-hidden="true">
                    <BuildingIcon />
                  </div>
                  <small>Organizer</small>
                  <strong>{sec.data?.organizer || event?.organizerDetails}</strong>
                </div>
                {(() => {
                  const emailDisplay = sec.data?.email || event?.contactEmail || "";
                  const emailHref = safeEmailHref(emailDisplay);
                  const TileTag = emailHref ? "a" : "div";
                  return (
                    <TileTag
                      className={`info-tile ${emailHref ? "info-tile--link" : ""}`}
                      data-reveal={previewMode ? undefined : "true"}
                      style={{ "--reveal-delay": "50ms" }}
                      href={emailHref || undefined}
                      onMouseMove={trackPointerSpotlight}
                    >
                      <div className="info-tile__icon" aria-hidden="true">
                        <MailIcon />
                      </div>
                      <small>Email Support</small>
                      <strong>{emailDisplay}</strong>
                      {emailHref && <span className="info-tile__hint">Send an email &rarr;</span>}
                    </TileTag>
                  );
                })()}
                <div
                  className="info-tile"
                  data-reveal={previewMode ? undefined : "true"}
                  style={{ "--reveal-delay": "100ms" }}
                  onMouseMove={trackPointerSpotlight}
                >
                  <div className="info-tile__icon" aria-hidden="true">
                    <PhoneIcon />
                  </div>
                  <small>Phone &amp; Hours</small>
                  <strong>{sec.data?.phone || event?.contactPhone}</strong>
                  {sec.data?.hours && <span className="info-tile__sub">{sec.data.hours}</span>}
                </div>
              </div>
            )}
          </section>
        ))}

        {Array.isArray(event?.galleryImages) && event.galleryImages.length > 0 && (
          <section
            className="lp-section"
            id={previewMode ? undefined : "lp-sec-gallery"}
            data-section-type="gallery"
          >
            <div className="lp-section__head">
              <h2>Event Gallery</h2>
              <span>photos</span>
            </div>
            <div className="lp-gallery-grid">
              {event.galleryImages.map((imgUrl, idx) => (
                <figure
                  key={`${imgUrl}-${idx}`}
                  className="lp-gallery-card"
                  data-reveal={previewMode ? undefined : "true"}
                  style={{ "--reveal-delay": `${Math.min(idx * 50, 150)}ms` }}
                >
                  <img
                    src={safeMediaSrc(imgUrl, "/images/hero-auditorium.jpg")}
                    alt={`${event?.name || "Event"} gallery ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                  />
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* Ticket & Registration Form Slot */}
        {children}
      </div>
    </div>
  );
});

export default LandingPageRenderer;
