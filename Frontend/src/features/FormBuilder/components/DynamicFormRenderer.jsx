import { useState } from "react";
import { sanitizeText, validateAttachmentUpload } from "../../../utils/security";

export default function DynamicFormRenderer({
  fields,
  values,
  onChange,
  errors = {},
  disabled = false,
}) {
  const [fileNames, setFileNames] = useState({});
  const [fileErrors, setFileErrors] = useState({});

  const toggleCheckbox = (label, option) => {
    const curr = Array.isArray(values[label]) ? values[label] : [];
    const next = curr.includes(option) ? curr.filter((x) => x !== option) : [...curr, option];
    onChange(label, next);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.95rem" }}>
      {fields.map((field) => {
        const err = errors[field.id];
        const value = values[field.label] ?? "";

        return (
          <div key={field.id} className="field-group">
            <label htmlFor={`dyn-${field.id}`}>
              {field.label}
              {field.required && <span className="req-star">*</span>}
            </label>

            {field.type === "long_text" && (
              <textarea
                id={`dyn-${field.id}`}
                className={`textarea ${err ? "is-invalid" : ""}`}
                placeholder={field.placeholder || ""}
                maxLength={1200}
                value={value}
                disabled={disabled}
                onChange={(e) => onChange(field.label, e.target.value)}
              />
            )}

            {field.type === "dropdown" && (
              <select
                id={`dyn-${field.id}`}
                className={`select ${err ? "is-invalid" : ""}`}
                value={value}
                disabled={disabled}
                onChange={(e) => onChange(field.label, e.target.value)}
              >
                <option value="">{field.placeholder || "Select an option"}</option>
                {(field.options || []).map((opt, idx) => (
                  <option key={idx} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}

            {field.type === "radio" && (
              <div className="dyn-choice-grid">
                {(field.options || []).map((opt, idx) => {
                  const checked = value === opt;
                  return (
                    <label
                      key={idx}
                      className={`dyn-choice-pill ${checked ? "is-checked" : ""} ${disabled ? "is-disabled" : ""}`}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={`dyn-${field.id}`}
                        checked={checked}
                        disabled={disabled}
                        onChange={() => onChange(field.label, opt)}
                      />
                      <span
                        className="dyn-choice-pill__indicator dyn-choice-pill__indicator--radio"
                        aria-hidden="true"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {field.type === "checkbox" && (
              <div className="dyn-choice-grid">
                {(field.options || []).map((opt, idx) => {
                  const checked = Array.isArray(value) && value.includes(opt);
                  return (
                    <label
                      key={idx}
                      className={`dyn-choice-pill ${checked ? "is-checked" : ""} ${disabled ? "is-disabled" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleCheckbox(field.label, opt)}
                      />
                      <span
                        className="dyn-choice-pill__indicator dyn-choice-pill__indicator--checkbox"
                        aria-hidden="true"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {field.type === "file" && (
              <>
                <label className="dropzone-box" style={{ padding: "0.85rem" }}>
                  <strong style={{ fontSize: "0.82rem" }}>
                    {fileNames[field.id] || "Choose file (PDF, PNG, JPG, WebP up to 5 MB)"}
                  </strong>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                    hidden
                    disabled={disabled}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const check = validateAttachmentUpload(f, 5);
                      if (!check.valid) {
                        setFileErrors((p) => ({ ...p, [field.id]: check.error }));
                        e.target.value = "";
                        return;
                      }
                      const cleanName = sanitizeText(f.name, 120);
                      setFileErrors((p) => ({ ...p, [field.id]: "" }));
                      setFileNames((p) => ({ ...p, [field.id]: cleanName }));
                      onChange(field.label, cleanName);
                    }}
                  />
                </label>
                {fileErrors[field.id] && (
                  <span className="field-error">{fileErrors[field.id]}</span>
                )}
              </>
            )}

            {["short_text", "email", "phone", "number", "date"].includes(field.type) && (
              <input
                id={`dyn-${field.id}`}
                type={
                  field.type === "short_text"
                    ? "text"
                    : field.type === "phone"
                      ? "tel"
                      : field.type
                }
                maxLength={field.type === "email" ? 120 : field.type === "phone" ? 40 : 200}
                className={`input ${err ? "is-invalid" : ""}`}
                placeholder={field.placeholder || ""}
                value={value}
                disabled={disabled}
                onChange={(e) => onChange(field.label, e.target.value)}
              />
            )}

            {err && <span className="field-error">{err}</span>}
          </div>
        );
      })}
    </div>
  );
}
