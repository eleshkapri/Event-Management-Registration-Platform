function isValidCalendarDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateDynamicAnswers(fields, values) {
  const errors = {};

  for (const field of fields) {
    const val = values[field.label];

    if (field.required) {
      const isEmpty =
        field.type === "checkbox"
          ? !Array.isArray(val) || val.length === 0
          : !String(val ?? "").trim();
      if (isEmpty) {
        errors[field.id] = `${field.label} is required.`;
        continue;
      }
    }

    if (field.type === "checkbox") {
      if (Array.isArray(val) && val.length > 0 && Array.isArray(field.options) && field.options.length > 0) {
        const cleanOpts = new Set(field.options.map((o) => String(o).trim()).filter(Boolean));
        if (val.some((selected) => !cleanOpts.has(selected))) {
          errors[field.id] = `Please pick valid options for ${field.label}.`;
        }
      }
      continue;
    }

    if (val === undefined || val === null || String(val).trim() === "") continue;
    const strVal = String(val).trim();

    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal)) {
      errors[field.id] = "Please enter a valid email address.";
    }

    if (
      field.type === "phone" &&
      (!/^[+\d\s()-]{7,18}$/.test(strVal) || strVal.replace(/\D/g, "").length < 6)
    ) {
      errors[field.id] = "Please enter a valid phone number.";
    }

    if (field.type === "date" && !isValidCalendarDate(strVal)) {
      errors[field.id] = "Please select a valid date.";
    }

    if (field.type === "number") {
      const num = Number(strVal);
      if (!Number.isFinite(num)) {
        errors[field.id] = "Must be a valid number.";
      } else {
        if (field.min !== undefined && field.min !== "" && num < Number(field.min)) {
          errors[field.id] = `Minimum value is ${field.min}.`;
        }
        if (field.max !== undefined && field.max !== "" && num > Number(field.max)) {
          errors[field.id] = `Maximum value is ${field.max}.`;
        }
      }
    }

    if (field.type === "short_text" || field.type === "long_text") {
      if (field.minLength !== undefined && field.minLength !== "" && strVal.length < Number(field.minLength)) {
        errors[field.id] = `Minimum ${field.minLength} characters required.`;
      }
      if (field.maxLength !== undefined && field.maxLength !== "" && strVal.length > Number(field.maxLength)) {
        errors[field.id] = `Maximum ${field.maxLength} characters allowed.`;
      }
    }
  }

  return errors;
}
