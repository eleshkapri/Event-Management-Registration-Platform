import { useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { FIELD_TYPES } from "../../../services/mockData";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import { saveEventFormFields } from "../../Events/event.api";
import { validateDynamicAnswers } from "../utils/validateForm";
import DynamicFormRenderer from "./DynamicFormRenderer";
import "../style/formBuilder.scss";

const QUICK_PRESETS = [
  { label: "College / University", type: "short_text", required: true, placeholder: "Your institution" },
  { label: "Course / Branch", type: "short_text", required: false, placeholder: "e.g. B.Tech CSE" },
  { label: "Year of Study", type: "dropdown", required: false, options: ["1st Year", "2nd Year", "3rd Year", "4th Year", "Graduated"] },
  { label: "Company", type: "short_text", required: false, placeholder: "Current organization" },
  { label: "Designation", type: "short_text", required: false, placeholder: "e.g. Software Engineer" },
  { label: "Age", type: "number", required: false, min: 14, max: 99, placeholder: "Your age" },
  { label: "Gender", type: "radio", required: false, options: ["Female", "Male", "Non-binary", "Prefer not to say"] },
  { label: "Date of Birth", type: "date", required: false },
  { label: "Address", type: "long_text", required: false, placeholder: "City, State" },
  { label: "Session Topics", type: "checkbox", required: false, options: ["Backend Architecture", "Frontend Performance", "Database Indexing"] },
];

export default function FormBuilderTab({ event, onEventUpdated }) {
  const { showToast } = usePlatform();
  const [draftFields, setDraftFields] = useState(() =>
    Array.isArray(event?.formFields) ? event.formFields : []
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [previewValues, setPreviewValues] = useState({});
  const [previewErrors, setPreviewErrors] = useState({});

  const commitDraft = (nextFields) => {
    setDraftFields(nextFields);
    setHasUnsavedChanges(true);
    setSaveError("");
  };

  const addField = (preset = null) => {
    const needsOptions = preset && ["dropdown", "radio", "checkbox"].includes(preset.type);
    const created = {
      id: `fld_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      label: preset?.label || `Custom Field ${draftFields.length + 1}`,
      type: preset?.type || "short_text",
      required: preset?.required ?? false,
      placeholder: preset?.placeholder || "",
      options: preset?.options || (needsOptions ? ["Option 1", "Option 2"] : []),
      ...(preset?.min !== undefined ? { min: preset.min } : {}),
      ...(preset?.max !== undefined ? { max: preset.max } : {}),
    };
    commitDraft([...draftFields, created]);
  };

  const updateField = (id, patch) => {
    commitDraft(
      draftFields.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...patch };
        if (["dropdown", "radio", "checkbox"].includes(next.type) && (!next.options || !next.options.length)) {
          next.options = ["Option 1", "Option 2"];
        }
        return next;
      })
    );
  };

  const moveField = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= draftFields.length) return;
    const copy = [...draftFields];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    commitDraft(copy);
  };

  const handleSaveForm = async () => {
    setSaveError("");
    if (draftFields.length === 0) {
      setSaveError("Include at least one field in the registration form.");
      return;
    }

    const normalized = draftFields.map((f) => {
      const cleanOpts = (f.options || []).map((o) => String(o).trim()).filter(Boolean);
      const out = {
        ...f,
        label: String(f.label || "").trim(),
        options: ["dropdown", "radio", "checkbox"].includes(f.type) ? cleanOpts : [],
      };
      return out;
    });

    const missingLabel = normalized.find((f) => !f.label);
    if (missingLabel) {
      setSaveError("Every field must have a non-empty label.");
      return;
    }

    const emptyChoice = normalized.find(
      (f) => ["dropdown", "radio", "checkbox"].includes(f.type) && f.options.length === 0
    );
    if (emptyChoice) {
      setSaveError(`"${emptyChoice.label}" requires at least one custom option.`);
      return;
    }

    setSaving(true);
    try {
      const res = await saveEventFormFields(event.id, normalized);
      setDraftFields(res.event.formFields || normalized);
      setHasUnsavedChanges(false);
      onEventUpdated?.(res.event);
      showToast("Dynamic registration form saved.");
    } catch (err) {
      const msg = err?.response?.data?.message || "Could not save registration form.";
      setSaveError(msg);
      showToast(msg, "danger");
    } finally {
      setSaving(false);
    }
  };

  const testPreviewValidation = (e) => {
    e.preventDefault();
    const errs = validateDynamicAnswers(draftFields, previewValues);
    setPreviewErrors(errs);
    if (Object.keys(errs).length === 0) {
      showToast("All form validations passed!");
    }
  };

  return (
    <div className="form-builder-grid">
      <section className="card form-editor-panel">
        <div className="form-editor-panel__head">
          <div>
            <h2>Registration Form Fields</h2>
            <p className="field-hint">Design the fields attendees complete on your public registration page.</p>
          </div>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => addField()}>
            <PlusIcon />
            <span>Add Custom Field</span>
          </button>
        </div>

        <div className="preset-chips">
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => addField(p)}
            >
              + {p.label}
            </button>
          ))}
        </div>

        <div className="field-builder-list">
          {draftFields.map((fld, idx) => {
            const hasOptions = ["dropdown", "radio", "checkbox"].includes(fld.type);
            const isTextType = fld.type === "short_text" || fld.type === "long_text";
            return (
              <article
                key={fld.id}
                className="field-builder-card spotlight-card"
                onMouseMove={trackPointerSpotlight}
              >
                <div className="field-builder-card__head">
                  <span className="badge badge--neutral">Field #{idx + 1}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(fld.required)}
                        onChange={(e) => updateField(fld.id, { required: e.target.checked })}
                      />
                      Mandatory
                    </label>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      disabled={idx === 0}
                      onClick={() => moveField(idx, -1)}
                      aria-label="Move field up"
                    >
                      <ArrowUpIcon />
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      disabled={idx === draftFields.length - 1}
                      onClick={() => moveField(idx, 1)}
                      aria-label="Move field down"
                    >
                      <ArrowDownIcon />
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      disabled={draftFields.length === 1}
                      onClick={() => commitDraft(draftFields.filter((x) => x.id !== fld.id))}
                      aria-label="Delete field"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>

                <div className="field-builder-card__grid">
                  <div className="field-group">
                    <label>Field Label</label>
                    <input
                      className="input"
                      value={fld.label}
                      maxLength={120}
                      onChange={(e) => updateField(fld.id, { label: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label>Field Type</label>
                    <select
                      className="select"
                      value={fld.type}
                      onChange={(e) => updateField(fld.id, { type: e.target.value })}
                    >
                      {FIELD_TYPES.map((ft) => (
                        <option key={ft.value} value={ft.value}>
                          {ft.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!hasOptions && fld.type !== "file" && fld.type !== "date" && (
                  <div className="field-group">
                    <label>Placeholder</label>
                    <input
                      className="input"
                      value={fld.placeholder || ""}
                      onChange={(e) => updateField(fld.id, { placeholder: e.target.value })}
                      placeholder="Enter sample placeholder guidance..."
                    />
                  </div>
                )}

                {isTextType && (
                  <div className="field-builder-card__grid">
                    <div className="field-group">
                      <label>Minimum Length</label>
                      <input
                        type="number"
                        min={0}
                        className="input"
                        placeholder="Optional"
                        value={fld.minLength ?? ""}
                        onChange={(e) => updateField(fld.id, { minLength: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>Maximum Length</label>
                      <input
                        type="number"
                        min={1}
                        className="input"
                        placeholder="Optional"
                        value={fld.maxLength ?? ""}
                        onChange={(e) => updateField(fld.id, { maxLength: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                {fld.type === "number" && (
                  <div className="field-builder-card__grid">
                    <div className="field-group">
                      <label>Minimum Value</label>
                      <input
                        type="number"
                        className="input"
                        placeholder="Optional"
                        value={fld.min ?? ""}
                        onChange={(e) => updateField(fld.id, { min: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>Maximum Value</label>
                      <input
                        type="number"
                        className="input"
                        placeholder="Optional"
                        value={fld.max ?? ""}
                        onChange={(e) => updateField(fld.id, { max: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                {hasOptions && (
                  <div className="field-group">
                    <label>Custom Options (comma-separated)</label>
                    <input
                      className="input"
                      value={(fld.options || []).join(", ")}
                      onChange={(e) =>
                        updateField(fld.id, {
                          options: e.target.value.split(",").map((s) => s.trimStart()),
                        })
                      }
                      placeholder="Option A, Option B, Option C"
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="builder-save-bar" style={{ marginTop: "1rem" }}>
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
            onClick={handleSaveForm}
            disabled={saving}
          >
            {saving ? "Saving Form..." : "Save Registration Form"}
          </button>
        </div>
      </section>

      {/* Live Form Preview */}
      <aside className="card form-preview-card">
        <h3>Live Form Preview</h3>
        <p>Preview how visitors complete and validate your registration form before publishing.</p>
        <form onSubmit={testPreviewValidation} noValidate>
          <DynamicFormRenderer
            fields={draftFields}
            values={previewValues}
            errors={previewErrors}
            onChange={(label, val) => {
              setPreviewValues((p) => ({ ...p, [label]: val }));
              setPreviewErrors({});
            }}
          />
          <button type="submit" className="btn btn--teal btn--full" style={{ marginTop: "1rem" }}>
            Test Form Validation
          </button>
        </form>
      </aside>
    </div>
  );
}
