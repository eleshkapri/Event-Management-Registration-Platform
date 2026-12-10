import { useState } from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ExternalLinkIcon,
  PlusIcon,
  TrashIcon,
  UploadCloudIcon,
} from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import {
  FONT_PRESETS,
  LANDING_TEMPLATES,
  SECTION_LIBRARY,
  THEME_PRESETS,
} from "../../../services/mockData";
import { safeMediaSrc, validateImageWithSignature } from "../../../utils/security";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import LandingPageRenderer from "./LandingPageRenderer";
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

export default function LandingBuilderTab({ event }) {
  const { updateEvent, updateLandingConfig, showToast } = usePlatform();
  const [subTab, setSubTab] = useState("sections");
  const [expandedSecId, setExpandedSecId] = useState(event.landingPageConfig?.sections?.[0]?.id || "");
  const [newSecType, setNewSecType] = useState("schedule");
  const [deviceView, setDeviceView] = useState("desktop");
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState(null);
  const [newHighlight, setNewHighlight] = useState("");

  const config = event.landingPageConfig;
  const sections = config.sections || [];

  const setSections = (nextSections) => {
    updateLandingConfig(event.id, { sections: nextSections });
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

  const updateSectionField = (secId, updater) => {
    setSections(sections.map((s) => (s.id === secId ? updater(s) : s)));
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = await validateImageWithSignature(file, 3);
    if (!check.valid) {
      showToast(check.error, "danger");
      e.target.value = "";
      return;
    }
    if (String(event.bannerUrl || "").startsWith("blob:")) {
      URL.revokeObjectURL(event.bannerUrl);
    }
    updateEvent(event.id, { bannerUrl: URL.createObjectURL(file) });
    showToast("Updated event banner image.");
  };

  const addHighlight = () => {
    if (!newHighlight.trim()) return;
    updateLandingConfig(event.id, {
      highlights: [...(config.highlights || []), newHighlight.trim()],
    });
    setNewHighlight("");
  };

  return (
    <div className="builder-shell">
      {/* Left Studio Controls */}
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
                    className={`template-choice spotlight-card ${config.templateId === tpl.id ? "is-selected" : ""}`}
                    onMouseMove={trackPointerSpotlight}
                    onClick={() => updateLandingConfig(event.id, { templateId: tpl.id })}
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
                    className={`swatch-btn ${config.themeColorId === preset.id ? "is-selected" : ""}`}
                    onClick={() => updateLandingConfig(event.id, { themeColorId: preset.id })}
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
                value={config.fontId}
                onChange={(e) => updateLandingConfig(event.id, { fontId: e.target.value })}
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
                value={config.heroHeadline || ""}
                onChange={(e) => updateLandingConfig(event.id, { heroHeadline: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label htmlFor="hero-sub">Hero Subheadline</label>
              <textarea
                id="hero-sub"
                className="textarea"
                value={config.heroSubheadline || ""}
                onChange={(e) => updateLandingConfig(event.id, { heroSubheadline: e.target.value })}
              />
            </div>

            <div className="field-group">
              <span className="field-label">Custom Hero Banner</span>
              <label className="dropzone-box" htmlFor="builder-banner-upload">
                <img
                  src={safeMediaSrc(event.bannerUrl, "/images/hero-auditorium.jpg")}
                  alt="Banner"
                  className="dropzone-box__preview"
                />
                <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>
                  <UploadCloudIcon style={{ width: 15, height: 15, verticalAlign: "middle" }} /> Upload new banner (PNG, JPG, WebP)
                </span>
                <input
                  id="builder-banner-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={handleBannerUpload}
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
                {(config.highlights || []).map((hl, idx) => (
                  <span key={idx} className="badge badge--neutral" style={{ gap: "0.4rem" }}>
                    {hl}
                    <button
                      type="button"
                      style={{ border: "none", background: "transparent", cursor: "pointer", fontWeight: 700 }}
                      onClick={() =>
                        updateLandingConfig(event.id, {
                          highlights: config.highlights.filter((_, i) => i !== idx),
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

            <p className="field-hint">Drag sections or use the arrow controls to reorder your page layout.</p>

            <div className="section-stack">
              {sections.map((sec, idx) => {
                const isExpanded = expandedSecId === sec.id;
                return (
                  <div
                    key={sec.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => onDropSection(idx)}
                    onMouseMove={trackPointerSpotlight}
                    className={`section-item-card spotlight-card ${isExpanded ? "is-expanded" : ""} ${dragIndex === idx ? "is-dragging" : ""}`}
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
                      <div className="section-item-card__editor">
                        <div className="field-group">
                          <label>Section Heading</label>
                          <input
                            className="input"
                            value={sec.title}
                            onChange={(e) =>
                              updateSectionField(sec.id, (s) => ({ ...s, title: e.target.value }))
                            }
                          />
                        </div>

                        {sec.type === "about" && (
                          <div className="field-group">
                            <label>About Summary</label>
                            <textarea
                              className="textarea"
                              value={sec.data?.summary || ""}
                              onChange={(e) =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: { ...s.data, summary: e.target.value },
                                }))
                              }
                            />
                          </div>
                        )}

                        {sec.type === "schedule" && (
                          <div className="field-group">
                            <span className="field-label">Schedule Sessions</span>
                            {(sec.data?.items || []).map((item, i) => (
                              <div key={i} style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: "0.4rem" }}>
                                <input
                                  className="input"
                                  value={item.time}
                                  placeholder="10:00 AM"
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, time: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                                <input
                                  className="input"
                                  value={item.title}
                                  placeholder="Session title"
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, title: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                              </div>
                            ))}
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: {
                                    ...s.data,
                                    items: [
                                      ...(s.data?.items || []),
                                      { time: "04:00 PM", title: "New Session", track: "Hall A", speaker: "Speaker" },
                                    ],
                                  },
                                }))
                              }
                            >
                              + Add Session
                            </button>
                          </div>
                        )}

                        {sec.type === "speakers" && (
                          <div className="field-group">
                            <span className="field-label">Speakers</span>
                            {(sec.data?.items || []).map((sp, i) => (
                              <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                                <input
                                  className="input"
                                  value={sp.name}
                                  placeholder="Name"
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, name: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                                <input
                                  className="input"
                                  value={sp.role}
                                  placeholder="Title / Company"
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, role: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                              </div>
                            ))}
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: {
                                    ...s.data,
                                    items: [...(s.data?.items || []), { name: "New Speaker", role: "Guest", bio: "Topic details" }],
                                  },
                                }))
                              }
                            >
                              + Add Speaker
                            </button>
                          </div>
                        )}

                        {sec.type === "sponsors" && (
                          <div className="field-group">
                            <span className="field-label">Sponsors</span>
                            {(sec.data?.items || []).map((sp, i) => (
                              <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem" }}>
                                <input
                                  className="input"
                                  value={sp.name}
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, name: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                                <input
                                  className="input"
                                  value={sp.tier}
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, tier: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                              </div>
                            ))}
                          </div>
                        )}

                        {sec.type === "venue" && (
                          <div className="field-group">
                            <label>Venue Name</label>
                            <input
                              className="input"
                              value={sec.data?.venueName || ""}
                              onChange={(e) =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: { ...s.data, venueName: e.target.value },
                                }))
                              }
                            />
                            <label>Address / Instructions</label>
                            <input
                              className="input"
                              value={sec.data?.address || ""}
                              onChange={(e) =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: { ...s.data, address: e.target.value },
                                }))
                              }
                            />
                          </div>
                        )}

                        {sec.type === "faqs" && (
                          <div className="field-group">
                            <span className="field-label">FAQs</span>
                            {(sec.data?.items || []).map((faq, i) => (
                              <div key={i} style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                                <input
                                  className="input"
                                  value={faq.q}
                                  placeholder="Question"
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, q: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                                <input
                                  className="input"
                                  value={faq.a}
                                  placeholder="Answer"
                                  onChange={(e) =>
                                    updateSectionField(sec.id, (s) => ({
                                      ...s,
                                      data: {
                                        ...s.data,
                                        items: s.data.items.map((it, idx2) =>
                                          idx2 === i ? { ...it, a: e.target.value } : it
                                        ),
                                      },
                                    }))
                                  }
                                />
                              </div>
                            ))}
                            <button
                              type="button"
                              className="btn btn--secondary btn--sm"
                              onClick={() =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: {
                                    ...s.data,
                                    items: [...(s.data?.items || []), { q: "New question?", a: "Answer here." }],
                                  },
                                }))
                              }
                            >
                              + Add FAQ
                            </button>
                          </div>
                        )}

                        {sec.type === "contact" && (
                          <div className="field-group">
                            <label>Support Email</label>
                            <input
                              className="input"
                              value={sec.data?.email || ""}
                              onChange={(e) =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: { ...s.data, email: e.target.value },
                                }))
                              }
                            />
                            <label>Support Phone</label>
                            <input
                              className="input"
                              value={sec.data?.phone || ""}
                              onChange={(e) =>
                                updateSectionField(sec.id, (s) => ({
                                  ...s,
                                  data: { ...s.data, phone: e.target.value },
                                }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          className="btn btn--primary btn--full"
          onClick={() => showToast("Landing page layout & styles saved!")}
        >
          Save Landing Page Changes
        </button>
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
            <LandingPageRenderer event={event} previewMode />
          </div>
        </div>
      </section>

      {fullPreviewOpen && (
        <div className="preview-modal-backdrop" role="dialog" aria-modal="true" aria-label="Full landing page preview">
          <div className="preview-modal-backdrop__inner anim-scale">
            <div className="preview-modal-backdrop__bar">
              <strong>Live Preview — {event.name}</strong>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => setFullPreviewOpen(false)}>
                Close Preview
              </button>
            </div>
            <div style={{ padding: "1rem" }}>
              <LandingPageRenderer event={event} previewMode />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
