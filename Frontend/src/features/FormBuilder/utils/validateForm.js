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

    if (!val && val !== 0) continue;

    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val))) {
      errors[field.id] = "Please enter a valid email address.";
    }

    if (field.type === "phone" && !/^[+\d\s()-]{7,18}$/.test(String(val).trim())) {
      errors[field.id] = "Please enter a valid phone number.";
    }

    if (field.type === "number") {
      const num = Number(val);
      if (Number.isNaN(num)) errors[field.id] = "Must be a valid number.";
      if (field.min !== undefined && field.min !== "" && num < Number(field.min)) {
        errors[field.id] = `Minimum value is ${field.min}.`;
      }
      if (field.max !== undefined && field.max !== "" && num > Number(field.max)) {
        errors[field.id] = `Maximum value is ${field.max}.`;
      }
    }

    if ((field.type === "short_text" || field.type === "long_text") && field.minLength) {
      if (String(val).trim().length < Number(field.minLength)) {
        errors[field.id] = `Minimum ${field.minLength} characters required.`;
      }
    }
  }

  return errors;
}
