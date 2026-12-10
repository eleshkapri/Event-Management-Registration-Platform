import { useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from "../../../components/Icons";
import { usePlatform } from "../../../context/platformContext";
import { FIELD_TYPES } from "../../../services/mockData";
import { trackPointerSpotlight } from "../../../utils/spotlight";
import DynamicFormRenderer from "./DynamicFormRenderer";
import { validateDynamicAnswers } from "../utils/validateForm";
import "../style/formBuilder.scss";

const QUICK_PRESETS = [
  { label: "College / University", type: "short_text", required: true, placeholder: "Your institution" },
  { label: "Course / Branch", type: "short_text", required: false, placeholder: "e.g. B.Tech CSE" },
  { label: "Year of Study", type: "dropdown", required: false, options: ["1st Year", "2nd Year", "3rd Year", "4th Year", "Graduated"] },
  { label: "Company", type: "short_text", required: false, placeholder: "Current organization" },
  { label: "Designation", type: "short_text", required: false, placeholder: "e.g. Software Engineer" },
  { label: "Gender", type: "radio", required: false, options: ["Female", "Male", "Non-binary", "Prefer not to say"] },
  { label: "Date of Birth", type: "date", required: false },
];

export default function FormBuilderTab({ event }) {
  const { updateFormFields, showToast } = usePlatform();
  const [previewValues, setPreviewValues] = useState({});
  const [previewErrors, setPreviewErrors] = useState({});

  const fields = event.formFields || [];

  const addField = (preset = null) => {
    const needsOptions = preset && ["dropdown", "radio", "checkbox"].includes(preset.type);
    const created = {
      id: `fld_${Date.now()}_${Math.floor(Math.random() * 99)}`,
      label: preset?.label || "Custom Question",
      type: preset?.type || "short_text",
      required: preset?.required ?? false,
      placeholder: preset?.placeholder || "",
      options: preset?.options || (needsOptions ? ["Option 1", "Option 2"] : []),
    };
    updateFormFields(event.id, [...fields, created]);
  };

  const updateField = (id, patch) => {
    updateFormFields(
      event.id,
      fields.map((f) => {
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
    if (target < 0 || target >= fields.length) return;
    const copy = [...fields];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateFormFields(event.id, copy);
  };

  const testPreviewValidation = (e) => {
    e.preventDefault();
    const errs = validateDynamicAnswers(fields, previewValues);
    setPreviewErrors(errs);
    if (Object.keys(errs).length === 0) {
      showToast("All form validations passed!");
    }
  };

  return (
    <div className="form-builder-grid">
      <section className="card" style={{ padding: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", flexWrap: "wrap", gap: "0.5rem" }}>
          <div>
            <h2 style={{ fontSize: "1.08rem" }}>Registration Form Fields</h2>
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
          {fields.map((fld, idx) => {
            const hasOptions = ["dropdown", "radio", "checkbox"].includes(fld.type);
            return (
              <article
                key={fld.id}
                className="field-builder-card spotlight-card"
                onMouseMove={trackPointerSpotlight}
              >
                <div className="field-builder-card__head">
                  <span className="badge badge--neutral">Field #{idx + 1}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 600, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={fld.required}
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
                      disabled={idx === fields.length - 1}
                      onClick={() => moveField(idx, 1)}
                      aria-label="Move field down"
                    >
                      <ArrowDownIcon />
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon"
                      onClick={() => updateFormFields(event.id, fields.filter((x) => x.id !== fld.id))}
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

                {fld.type === "number" && (
                  <div className="field-builder-card__grid">
                    <div className="field-group">
                      <label>Minimum Value</label>
                      <input
                        type="number"
                        className="input"
                        value={fld.min ?? ""}
                        onChange={(e) => updateField(fld.id, { min: e.target.value })}
                      />
                    </div>
                    <div className="field-group">
                      <label>Maximum Value</label>
                      <input
                        type="number"
                        className="input"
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

        <button
          type="button"
          className="btn btn--primary btn--full"
          style={{ marginTop: "1rem" }}
          onClick={() => showToast("Dynamic registration form saved!")}
        >
          Save Registration Form
        </button>
      </section>

      {/* Live Form Preview */}
      <aside className="card form-preview-card">
        <h3>Live Form Preview</h3>
        <p>Preview how visitors complete and validate your registration form before publishing.</p>
        <form onSubmit={testPreviewValidation} noValidate>
          <DynamicFormRenderer
            fields={fields}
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
