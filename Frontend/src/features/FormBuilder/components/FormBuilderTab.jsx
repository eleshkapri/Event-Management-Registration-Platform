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

export default function FormBuilderTab({ event, onEventUpdated, onDirtyChange }) {
  const { showToast } = usePlatform();
  const [draftFields, setDraftFields] = useState(() =>
    Array.isArray(event?.formFields)
      ? event.formFields.map((f) => ({
          ...f,
          optionsText: Array.isArray(f.options) ? f.options.join(", ") : "",
        }))
      : []
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [previewValues, setPreviewValues] = useState({});
  const [previewErrors, setPreviewErrors] = useState({});

  const commitDraft = (nextFields, dirty = true) => {
    setDraftFields(nextFields);
    setHasUnsavedChanges(dirty);
    onDirtyChange?.(dirty);
    setSaveError("");
  };

  const addField = (preset = null) => {
    if (draftFields.length >= 30) {
      setSaveError("A registration form can contain at most 30 fields.");
      return;
    }
    const needsOptions = preset && ["dropdown", "radio", "checkbox"].includes(preset.type);
    const defaultOpts = preset?.options || (needsOptions ? ["Option 1", "Option 2"] : []);
    const created = {
      id: `fld_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      label: preset?.label || `Custom Field ${draftFields.length + 1}`,
      type: preset?.type || "short_text",
      required: preset?.required ?? false,
      placeholder: preset?.placeholder || "",
      options: defaultOpts,
      optionsText: defaultOpts.join(", "),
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
          next.optionsText = "Option 1, Option 2";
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
    if (draftFields.length > 30) {
      setSaveError("A registration form can contain at most 30 fields.");
      return;
    }

    const normalized = draftFields.map((f) => {
      const sourceOpts =
        typeof f.optionsText === "string"
          ? f.optionsText.split(",").map((o) => o.trim()).filter(Boolean)
          : (f.options || []).map((o) => String(o).trim()).filter(Boolean);
      const out = {
        id: f.id,
        label: String(f.label || "").trim(),
        type: f.type,
        required: Boolean(f.required),
        placeholder: String(f.placeholder || "").trim(),
        options: ["dropdown", "radio", "checkbox"].includes(f.type) ? sourceOpts : [],
      };
      if (f.type === "number") {
        if (f.min !== undefined && String(f.min).trim() !== "") out.min = Number(f.min);
        if (f.max !== undefined && String(f.max).trim() !== "") out.max = Number(f.max);
      }
      if (f.type === "short_text" || f.type === "long_text") {
        if (f.minLength !== undefined && String(f.minLength).trim() !== "") {
          out.minLength = Number(f.minLength);
        }
        if (f.maxLength !== undefined && String(f.maxLength).trim() !== "") {
          out.maxLength = Number(f.maxLength);
        }
      }
      return out;
    });

    const seenLabels = new Set();
    for (const f of normalized) {
      if (!f.label) {
        setSaveError("Every field must have a non-empty label.");
        return;
      }
      const key = f.label.toLowerCase();
      if (seenLabels.has(key)) {
        setSaveError(`Duplicate field label "${f.label}". Each field label must be unique.`);
        return;
      }
      seenLabels.add(key);

      if (["dropdown", "radio", "checkbox"].includes(f.type) && f.options.length === 0) {
        setSaveError(`"${f.label}" requires at least one custom option.`);
        return;
      }
      if (f.min !== undefined && f.max !== undefined && f.min > f.max) {
        setSaveError(`"${f.label}" maximum value must be at least ${f.min}.`);
        return;
      }
      if (f.minLength !== undefined && f.minLength < 0) {
        setSaveError(`"${f.label}" minimum length cannot be negative.`);
        return;
      }
      if (f.maxLength !== undefined && f.maxLength < 1) {
        setSaveError(`"${f.label}" maximum length must be at least 1.`);
        return;
      }
      if (f.minLength !== undefined && f.maxLength !== undefined && f.minLength > f.maxLength) {
        setSaveError(`"${f.label}" maximum length must be at least ${f.minLength}.`);
        return;
      }
    }

    if (!normalized.some((f) => f.type === "email" && f.required)) {
      setSaveError("Include at least one required Email field so attendees can receive their confirmation pass.");
      return;
    }

    setSaving(true);
    try {
      const res = await saveEventFormFields(event.id, normalized);
      const saved = (res.event.formFields || normalized).map((f) => ({
        ...f,
        optionsText: Array.isArray(f.options) ? f.options.join(", ") : "",
      }));
      commitDraft(saved, false);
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
                    <label htmlFor={`fld-lbl-${fld.id}`}>Field Label</label>
                    <input
                      id={`fld-lbl-${fld.id}`}
                      className="input"
                      value={fld.label}
                      maxLength={120}
                      onChange={(e) => updateField(fld.id, { label: e.target.value })}
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor={`fld-type-${fld.id}`}>Field Type</label>
                    <select
                      id={`fld-type-${fld.id}`}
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
                    <label htmlFor={`fld-ph-${fld.id}`}>Placeholder</label>
                    <input
                      id={`fld-ph-${fld.id}`}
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
                      <label htmlFor={`fld-minlen-${fld.id}`}>Minimum Length</label>
                      <input
                        id={`fld-minlen-${fld.id}`}
                        type="number"
                        min={0}
                        className="input"
                        placeholder="Optional"
                        value={fld.minLength ?? ""}
                        onChange={(e) => updateField(fld.id, { minLength: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor={`fld-maxlen-${fld.id}`}>Maximum Length</label>
                      <input
                        id={`fld-maxlen-${fld.id}`}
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
                      <label htmlFor={`fld-min-${fld.id}`}>Minimum Value</label>
                      <input
                        id={`fld-min-${fld.id}`}
                        type="number"
                        className="input"
                        placeholder="Optional"
                        value={fld.min ?? ""}
                        onChange={(e) => updateField(fld.id, { min: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor={`fld-max-${fld.id}`}>Maximum Value</label>
                      <input
                        id={`fld-max-${fld.id}`}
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
                    <label htmlFor={`fld-opts-${fld.id}`}>Custom Options (comma-separated)</label>
                    <input
                      id={`fld-opts-${fld.id}`}
                      className="input"
                      value={fld.optionsText ?? (fld.options || []).join(", ")}
                      onChange={(e) =>
                        updateField(fld.id, {
                          optionsText: e.target.value,
                          options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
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
