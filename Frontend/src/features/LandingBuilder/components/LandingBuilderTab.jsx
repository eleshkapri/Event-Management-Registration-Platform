import { useRef, useState } from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ExternalLinkIcon,
  EyeIcon,
  PlusIcon,
  TrashIcon,
  UploadCloudIcon,
} from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { useModalAccessibility } from "../../../hooks/useMotion";
import {
  FONT_PRESETS,
  LANDING_TEMPLATES,
  SECTION_LIBRARY,
  THEME_PRESETS,
} from "../../../services/mockData";
import { safeMediaSrc, validateImageWithSignature } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { saveLandingPageConfig, uploadMediaImage } from "../../Events/event.api";
import LandingPageRenderer from "./LandingPageRenderer";
import SectionItemEditor from "./SectionItemEditor";
import "../style/landingBuilder.scss";

function createDefaultSection(type) {
  const id = `sec_${type}_${Date.now()}`;
  const defaults = {
    about: {
      title: "About the Event",
      data: {
        summary: "Introduce the core theme, session format, and target audience for this event.",
        callouts: ["Live keynote sessions", "Networking and Q&A"],
      },
    },
    schedule: {
      title: "Event Schedule",
      data: {
        items: [{ time: "10:00 AM", title: "Opening Keynote", track: "Main Hall", speaker: "Host Team" }],
      },
    },
    speakers: {
      title: "Speakers & Guests",
      data: {
        items: [{ name: "Guest Speaker", role: "Engineering Lead at Partner Studio", bio: "Sharing practical architecture insights." }],
      },
    },
    sponsors: {
      title: "Sponsors",
      data: { items: [{ name: "Partner Organization", tier: "Community Partner" }] },
    },
    venue: {
      title: "Venue Details",
      data: { venueName: "Main Auditorium", address: "City Center", instructions: "Doors open 20 minutes prior to the opening session." },
    },
    faqs: {
      title: "FAQs",
      data: { items: [{ q: "Is registration free?", a: "Yes. All registration passes for this event are complimentary." }] },
    },
    contact: {
      title: "Contact Information",
      data: { organizer: "Event Team", email: "events@org.com", phone: "+91 98765 43210", hours: "10 AM – 6 PM" },
    },
  };

  return { id, type, enabled: true, ...(defaults[type] || defaults.about) };
}

function normalizeInitialConfig(event) {
  const cfg = event?.landingPageConfig || {};
  return {
    templateId: cfg.templateId || "editorial-warm",
    themeColorId: cfg.themeColorId || "coral",
    fontId: cfg.fontId || "jakarta",
    heroHeadline: cfg.heroHeadline || event?.name || "Featured Event",
    heroSubheadline: cfg.heroSubheadline || event?.description || "",
    highlights: Array.isArray(cfg.highlights) ? cfg.highlights : [],
    sections: Array.isArray(cfg.sections) ? cfg.sections : [],
  };
}

export default function LandingBuilderTab({ event, onEventUpdated, onDirtyChange }) {
  const { showToast } = usePlatform();
  const [draftConfig, setDraftConfig] = useState(() => normalizeInitialConfig(event));
  const [draftBannerUrl, setDraftBannerUrl] = useState(event?.bannerUrl || "/images/hero-auditorium.jpg");
  const [draftLogoUrl, setDraftLogoUrl] = useState(event?.logoUrl || "");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [subTab, setSubTab] = useState("sections");
  const [expandedSecId, setExpandedSecId] = useState(
    () => normalizeInitialConfig(event).sections?.[0]?.id || ""
  );
  const [newSecType, setNewSecType] = useState("schedule");
  const [deviceView, setDeviceView] = useState("desktop");
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [newHighlight, setNewHighlight] = useState("");
  const [uploadingAsset, setUploadingAsset] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const fullPreviewRef = useRef(null);
  useModalAccessibility(fullPreviewOpen, () => setFullPreviewOpen(false), fullPreviewRef);

  const markDirty = (dirty) => {
    setHasUnsavedChanges(dirty);
    onDirtyChange?.(dirty);
  };

  const sections = draftConfig.sections || [];

  const previewEvent = {
    ...event,
    bannerUrl: draftBannerUrl,
    logoUrl: draftLogoUrl,
    landingPageConfig: draftConfig,
  };

  const patchConfig = (patch) => {
    setDraftConfig((prev) => ({ ...prev, ...patch }));
    markDirty(true);
    setSaveError("");
  };

  const setSections = (nextSections) => {
    patchConfig({ sections: nextSections });
  };

  const moveSection = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setSections(copy);
  };

  const onDropSection = (dropIndex) => {
    if (dragIndex === null || dragIndex === dropIndex) return;
    const copy = [...sections];
    const [dragged] = copy.splice(dragIndex, 1);
    copy.splice(dropIndex, 0, dragged);
    setSections(copy);
    setDragIndex(null);
  };

  const updateSection = (secId, updater) => {
    setSections(sections.map((s) => (s.id === secId ? updater(s) : s)));
  };

  const handleImageUpload = async (targetKey, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const check = await validateImageWithSignature(file, 3);
    if (!check.valid) {
      showToast(check.error, "danger");
      e.target.value = "";
      return;
    }

    setUploadingAsset(targetKey);
    try {
      const res = await uploadMediaImage(file);
      if (targetKey === "bannerUrl") {
        setDraftBannerUrl(res.url);
        showToast("Custom banner uploaded. Save changes to persist layout.");
      } else {
        setDraftLogoUrl(res.url);
        showToast("Event emblem uploaded. Save changes to persist layout.");
      }
      markDirty(true);
    } catch (err) {
      showToast(err?.response?.data?.message || "Image upload failed.", "danger");
    } finally {
      setUploadingAsset("");
      e.target.value = "";
    }
  };

  const addHighlight = () => {
    const trimmed = newHighlight.trim();
    if (!trimmed) return;
    patchConfig({ highlights: [...(draftConfig.highlights || []), trimmed] });
    setNewHighlight("");
  };

  const handleSave = async () => {
    setSaveError("");
    if (String(draftConfig.heroHeadline || "").trim().length < 3) {
      setSaveError("Hero headline must be at least 3 characters.");
      setSubTab("hero");
      return;
    }

    setSaving(true);
    try {
      const res = await saveLandingPageConfig(event.id, {
        ...draftConfig,
        bannerUrl: draftBannerUrl,
        logoUrl: draftLogoUrl,
      });
      setDraftConfig(normalizeInitialConfig(res.event));
      setDraftBannerUrl(res.event.bannerUrl || "/images/hero-auditorium.jpg");
      setDraftLogoUrl(res.event.logoUrl || "");
      markDirty(false);
      onEventUpdated?.(res.event);
      showToast("Landing page layout & styles saved.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not save landing page changes.";
      setSaveError(msg);
      showToast(msg, "danger");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="builder-shell">
      <aside className="card builder-controls">
        <div className="builder-subtabs">
          <button
            type="button"
            className={subTab === "design" ? "is-active" : ""}
            onClick={() => setSubTab("design")}
          >
            Theme &amp; Font
          </button>
          <button
            type="button"
            className={subTab === "hero" ? "is-active" : ""}
            onClick={() => setSubTab("hero")}
          >
            Hero &amp; Media
          </button>
          <button
            type="button"
            className={subTab === "sections" ? "is-active" : ""}
            onClick={() => setSubTab("sections")}
          >
            Sections ({sections.length})
          </button>
        </div>

        {subTab === "design" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div className="field-group">
              <span className="field-label">Layout Template</span>
              <div className="template-cards">
                {LANDING_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`template-choice spotlight-card ${draftConfig.templateId === tpl.id ? "is-selected" : ""}`}
                    onMouseMove={trackPointerSpotlight}
                    onClick={() => patchConfig({ templateId: tpl.id })}
                  >
                    <strong>{tpl.name}</strong>
                    <span>{tpl.description}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Color Palette</span>
              <div className="color-swatches">
                {THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`swatch-btn ${draftConfig.themeColorId === preset.id ? "is-selected" : ""}`}
                    onClick={() => patchConfig({ themeColorId: preset.id })}
                  >
                    <span className="dot" style={{ background: preset.accent }} />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="lp-font-select">Typography Pairing</label>
              <select
                id="lp-font-select"
                className="select"
                value={draftConfig.fontId}
                onChange={(e) => patchConfig({ fontId: e.target.value })}
              >
                {FONT_PRESETS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {subTab === "hero" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.95rem" }}>
            <div className="field-group">
              <label htmlFor="hero-headline">Hero Headline</label>
              <input
                id="hero-headline"
                className="input"
                maxLength={180}
                value={draftConfig.heroHeadline || ""}
                onChange={(e) => patchConfig({ heroHeadline: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label htmlFor="hero-sub">Hero Subheadline</label>
              <textarea
                id="hero-sub"
                className="textarea"
                maxLength={600}
                value={draftConfig.heroSubheadline || ""}
                onChange={(e) => patchConfig({ heroSubheadline: e.target.value })}
              />
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span className="field-label">Custom Hero Banner</span>
                {draftBannerUrl && draftBannerUrl !== "/images/hero-auditorium.jpg" && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => {
                      setDraftBannerUrl("/images/hero-auditorium.jpg");
                      setHasUnsavedChanges(true);
                    }}
                  >
                    Reset Default
                  </button>
                )}
              </div>
              <label className="dropzone-box" htmlFor="builder-banner-upload">
                <img
                  src={safeMediaSrc(draftBannerUrl, "/images/hero-auditorium.jpg")}
                  alt="Banner preview"
                  className="dropzone-box__preview"
                />
                <span className="dropzone-box__label">
                  <UploadCloudIcon style={{ width: 15, height: 15, verticalAlign: "middle" }} />{" "}
                  {uploadingAsset === "bannerUrl"
                    ? "Uploading custom banner..."
                    : "Upload new banner (PNG, JPG, WebP)"}
                </span>
                <input
                  id="builder-banner-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={Boolean(uploadingAsset)}
                  hidden
                  onChange={(e) => handleImageUpload("bannerUrl", e)}
                />
              </label>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span className="field-label">Event Emblem / Logo</span>
                {draftLogoUrl && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => {
                      setDraftLogoUrl("");
                      markDirty(true);
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="dropzone-box" htmlFor="builder-logo-upload">
                  {safeMediaSrc(draftLogoUrl, "") ? (
                  <img src={safeMediaSrc(draftLogoUrl, "")} alt="Emblem" className="dropzone-box__avatar" />
                ) : (
                  <UploadCloudIcon />
                )}
                <span className="dropzone-box__label">
                  {uploadingAsset === "logoUrl" ? "Uploading emblem..." : "Upload event emblem"}
                </span>
                <input
                  id="builder-logo-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={Boolean(uploadingAsset)}
                  hidden
                  onChange={(e) => handleImageUpload("logoUrl", e)}
                />
              </label>
            </div>

            <div className="field-group">
              <span className="field-label">Event Highlights</span>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <input
                  className="input"
                  maxLength={90}
                  placeholder="Add highlight bullet..."
                  value={newHighlight}
                  onChange={(e) => setNewHighlight(e.target.value)}
                />
                <button type="button" className="btn btn--secondary btn--sm" onClick={addHighlight}>
                  Add
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginTop: "0.35rem" }}>
                {(draftConfig.highlights || []).map((hl, idx) => (
                  <span key={idx} className="badge badge--neutral" style={{ gap: "0.4rem" }}>
                    {hl}
                    <button
                      type="button"
                      style={{ border: "none", background: "transparent", cursor: "pointer", fontWeight: 700, color: "inherit" }}
                      onClick={() =>
                        patchConfig({
                          highlights: draftConfig.highlights.filter((_, i) => i !== idx),
                        })
                      }
                      aria-label="Remove highlight"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {subTab === "sections" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <div className="builder-add-row">
              <select
                className="select"
                value={newSecType}
                onChange={(e) => setNewSecType(e.target.value)}
                aria-label="Choose section to add"
              >
                {SECTION_LIBRARY.map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  const created = createDefaultSection(newSecType);
                  setSections([...sections, created]);
                  setExpandedSecId(created.id);
                }}
              >
                <PlusIcon />
                <span>Add</span>
              </button>
            </div>

            <p className="field-hint">Drag sections or use controls to reorder, hide, or edit page layout.</p>

            <div className="section-stack">
              {sections.map((sec, idx) => {
                const isExpanded = expandedSecId === sec.id;
                const isHidden = sec.enabled === false;
                return (
                  <div
                    key={sec.id}
                    draggable={!isExpanded}
                    onDragStart={() => !isExpanded && setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDropSection(idx)}
                    onDragEnd={() => setDragIndex(null)}
                    onMouseMove={trackPointerSpotlight}
                    className={`section-item-card spotlight-card ${isExpanded ? "is-expanded" : ""} ${
                      dragIndex === idx ? "is-dragging" : ""
                    } ${isHidden ? "is-hidden-sec" : ""}`}
                  >
                    <div className="section-item-card__bar">
                      <div className="left">
                        <span className="drag-handle" title="Drag to reorder">::</span>
                        <button
                          type="button"
                          className="title-btn"
                          onClick={() => setExpandedSecId(isExpanded ? "" : sec.id)}
                        >
                          <span>{sec.title}</span>
                          <span className="section-type-chip">{sec.type}</span>
                        </button>
                      </div>

                      <div className="controls">
                        <button
                          type="button"
                          className={`btn btn--ghost btn--icon section-toggle-btn ${isHidden ? "is-off" : ""}`}
                          title={isHidden ? "Show section on page" : "Hide section from page"}
                          aria-label={isHidden ? "Show section" : "Hide section"}
                          onClick={() =>
                            updateSection(sec.id, (s) => ({ ...s, enabled: s.enabled === false }))
                          }
                        >
                          <EyeIcon off={isHidden} size={15} />
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--icon"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          aria-label="Move section up"
                        >
                          <ArrowUpIcon />
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--icon"
                          disabled={idx === sections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          aria-label="Move section down"
                        >
                          <ArrowDownIcon />
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--icon"
                          onClick={() => setSections(sections.filter((s) => s.id !== sec.id))}
                          aria-label="Remove section"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <SectionItemEditor
                        section={sec}
                        onUpdate={(updater) => updateSection(sec.id, updater)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="builder-save-bar">
          {saveError && (
            <div className="details-error-banner" role="alert">
              {saveError}
            </div>
          )}
          <div className="builder-save-meta">
            <span className={`builder-save-badge ${hasUnsavedChanges ? "is-dirty" : ""}`}>
              {hasUnsavedChanges ? "Unsaved changes" : "Saved in database"}
            </span>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--full"
            onClick={handleSave}
            disabled={saving || Boolean(uploadingAsset)}
          >
            {saving ? "Saving Layout..." : "Save Landing Page Changes"}
          </button>
        </div>
      </aside>

      {/* Right Live Preview Pane */}
      <section className="builder-preview-pane">
        <div className="builder-preview-pane__toolbar">
          <div className="builder-device-switch" role="group" aria-label="Preview viewport width">
            <button
              type="button"
              className={deviceView === "desktop" ? "is-active" : ""}
              onClick={() => setDeviceView("desktop")}
            >
              Desktop
            </button>
            <button
              type="button"
              className={deviceView === "mobile" ? "is-active" : ""}
              onClick={() => setDeviceView("mobile")}
            >
              Mobile
            </button>
          </div>

          <span className="url-bar">
            <span className="live-pulse-dot" aria-hidden="true" />
            <span>Live Preview &bull; {event.category}</span>
          </span>

          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setFullPreviewOpen(true)}
          >
            <ExternalLinkIcon />
            <span>Full Preview</span>
          </button>
        </div>

        <div className="builder-preview-pane__canvas">
          <div className={`device-frame ${deviceView === "mobile" ? "is-mobile" : ""}`}>
            <LandingPageRenderer event={previewEvent} previewMode />
          </div>
        </div>
      </section>

      {fullPreviewOpen && (
        <div
          className="preview-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Full landing page preview"
          onClick={() => setFullPreviewOpen(false)}
        >
          <div
            ref={fullPreviewRef}
            tabIndex={-1}
            className="preview-modal-backdrop__inner anim-scale"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="preview-modal-backdrop__bar">
              <strong>Live Preview — {event.name}</strong>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setFullPreviewOpen(false)}>
                Close Preview
              </button>
            </div>
            <div style={{ padding: "1rem" }}>
              <LandingPageRenderer event={previewEvent} previewMode />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
