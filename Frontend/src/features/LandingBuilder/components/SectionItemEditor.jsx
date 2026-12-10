import { PlusIcon, TrashIcon } from "../../../components/Icons";

/**
 * Modular section editor covering all 7 required event page section types.
 */
export default function SectionItemEditor({ section, onUpdate }) {
  const data = section.data || {};
  const items = Array.isArray(data.items) ? data.items : [];

  const updateData = (patch) => {
    onUpdate((s) => ({ ...s, data: { ...(s.data || {}), ...patch } }));
  };

  const updateArrayItem = (index, fieldPatch) => {
    const next = items.map((it, i) => (i === index ? { ...it, ...fieldPatch } : it));
    updateData({ items: next });
  };

  const addArrayItem = (template) => {
    updateData({ items: [...items, template] });
  };

  const removeArrayItem = (index) => {
    updateData({ items: items.filter((_, i) => i !== index) });
  };

  return (
    <div className="section-item-card__editor">
      <div className="field-group">
        <label htmlFor={`sec-title-${section.id}`}>Section Heading</label>
        <input
          id={`sec-title-${section.id}`}
          className="input"
          maxLength={120}
          value={section.title || ""}
          onChange={(e) => onUpdate((s) => ({ ...s, title: e.target.value }))}
        />
      </div>

      {section.type === "about" && (
        <>
          <div className="field-group">
            <label htmlFor={`sec-about-${section.id}`}>About Summary</label>
            <textarea
              id={`sec-about-${section.id}`}
              className="textarea"
              maxLength={1400}
              value={data.summary || ""}
              onChange={(e) => updateData({ summary: e.target.value })}
            />
          </div>
          <div className="field-group">
            <span className="field-label">Key Takeaways</span>
            {(data.callouts || []).map((callout, i) => (
              <div key={i} className="builder-item-pair">
                <input
                  className="input"
                  value={callout}
                  maxLength={180}
                  onChange={(e) => {
                    const next = [...(data.callouts || [])];
                    next[i] = e.target.value;
                    updateData({ callouts: next });
                  }}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label="Remove takeaway"
                  onClick={() =>
                    updateData({
                      callouts: (data.callouts || []).filter((_, idx2) => idx2 !== i),
                    })
                  }
                >
                  <TrashIcon />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() =>
                updateData({ callouts: [...(data.callouts || []), "Interactive workshop takeaway"] })
              }
            >
              <PlusIcon /> Add Takeaway
            </button>
          </div>
        </>
      )}

      {section.type === "schedule" && (
        <div className="field-group">
          <span className="field-label">Schedule Sessions</span>
          {items.map((item, i) => (
            <div key={i} className="builder-item-card">
              <div className="builder-item-card__grid">
                <input
                  className="input"
                  value={item.time || ""}
                  placeholder="10:00 AM"
                  onChange={(e) => updateArrayItem(i, { time: e.target.value })}
                />
                <input
                  className="input"
                  value={item.title || ""}
                  placeholder="Session title"
                  onChange={(e) => updateArrayItem(i, { title: e.target.value })}
                />
                <input
                  className="input"
                  value={item.track || ""}
                  placeholder="Hall / Track"
                  onChange={(e) => updateArrayItem(i, { track: e.target.value })}
                />
                <div className="builder-item-pair">
                  <input
                    className="input"
                    value={item.speaker || ""}
                    placeholder="Speaker"
                    onChange={(e) => updateArrayItem(i, { speaker: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label="Remove session"
                    onClick={() => removeArrayItem(i)}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() =>
              addArrayItem({ time: "04:00 PM", title: "New Session", track: "Main Hall", speaker: "Host Team" })
            }
          >
            <PlusIcon /> Add Session
          </button>
        </div>
      )}

      {section.type === "speakers" && (
        <div className="field-group">
          <span className="field-label">Speakers &amp; Guests</span>
          {items.map((sp, i) => (
            <div key={i} className="builder-item-card">
              <div className="builder-item-card__grid">
                <input
                  className="input"
                  value={sp.name || ""}
                  placeholder="Speaker name"
                  onChange={(e) => updateArrayItem(i, { name: e.target.value })}
                />
                <div className="builder-item-pair">
                  <input
                    className="input"
                    value={sp.role || ""}
                    placeholder="Title / Organization"
                    onChange={(e) => updateArrayItem(i, { role: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon"
                    aria-label="Remove speaker"
                    onClick={() => removeArrayItem(i)}
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
              <input
                className="input"
                value={sp.bio || ""}
                placeholder="Short speaker bio"
                onChange={(e) => updateArrayItem(i, { bio: e.target.value })}
              />
            </div>
          ))}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() =>
              addArrayItem({ name: "New Speaker", role: "Engineering Lead", bio: "Session topic overview." })
            }
          >
            <PlusIcon /> Add Speaker
          </button>
        </div>
      )}

      {section.type === "sponsors" && (
        <div className="field-group">
          <span className="field-label">Sponsors &amp; Partners</span>
          {items.map((sp, i) => (
            <div key={i} className="builder-item-card__grid">
              <input
                className="input"
                value={sp.name || ""}
                placeholder="Partner name"
                onChange={(e) => updateArrayItem(i, { name: e.target.value })}
              />
              <div className="builder-item-pair">
                <input
                  className="input"
                  value={sp.tier || ""}
                  placeholder="Partnership tier"
                  onChange={(e) => updateArrayItem(i, { tier: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label="Remove sponsor"
                  onClick={() => removeArrayItem(i)}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => addArrayItem({ name: "Partner Studio", tier: "Community Partner" })}
          >
            <PlusIcon /> Add Sponsor
          </button>
        </div>
      )}

      {section.type === "venue" && (
        <div className="field-group">
          <label htmlFor={`sec-vname-${section.id}`}>Venue Name</label>
          <input
            id={`sec-vname-${section.id}`}
            className="input"
            value={data.venueName || ""}
            onChange={(e) => updateData({ venueName: e.target.value })}
          />
          <label htmlFor={`sec-vaddr-${section.id}`}>Address &amp; Access</label>
          <input
            id={`sec-vaddr-${section.id}`}
            className="input"
            value={data.address || ""}
            onChange={(e) => updateData({ address: e.target.value })}
          />
          <label htmlFor={`sec-vnotes-${section.id}`}>Arrival Notes</label>
          <input
            id={`sec-vnotes-${section.id}`}
            className="input"
            value={data.instructions || ""}
            onChange={(e) => updateData({ instructions: e.target.value })}
          />
        </div>
      )}

      {section.type === "faqs" && (
        <div className="field-group">
          <span className="field-label">FAQs</span>
          {items.map((faq, i) => (
            <div key={i} className="builder-item-card">
              <div className="builder-item-pair">
                <input
                  className="input"
                  value={faq.q || ""}
                  placeholder="Question"
                  onChange={(e) => updateArrayItem(i, { q: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  aria-label="Remove FAQ"
                  onClick={() => removeArrayItem(i)}
                >
                  <TrashIcon />
                </button>
              </div>
              <input
                className="input"
                value={faq.a || ""}
                placeholder="Answer"
                onChange={(e) => updateArrayItem(i, { a: e.target.value })}
              />
            </div>
          ))}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => addArrayItem({ q: "New attendee question?", a: "Answer details here." })}
          >
            <PlusIcon /> Add FAQ
          </button>
        </div>
      )}

      {section.type === "contact" && (
        <div className="field-group">
          <label htmlFor={`sec-corg-${section.id}`}>Organizer Name</label>
          <input
            id={`sec-corg-${section.id}`}
            className="input"
            value={data.organizer || ""}
            onChange={(e) => updateData({ organizer: e.target.value })}
          />
          <label htmlFor={`sec-cemail-${section.id}`}>Support Email</label>
          <input
            id={`sec-cemail-${section.id}`}
            className="input"
            value={data.email || ""}
            onChange={(e) => updateData({ email: e.target.value })}
          />
          <label htmlFor={`sec-cphone-${section.id}`}>Support Phone</label>
          <input
            id={`sec-cphone-${section.id}`}
            className="input"
            value={data.phone || ""}
            onChange={(e) => updateData({ phone: e.target.value })}
          />
          <label htmlFor={`sec-chours-${section.id}`}>Support Hours</label>
          <input
            id={`sec-chours-${section.id}`}
            className="input"
            value={data.hours || ""}
            onChange={(e) => updateData({ hours: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
