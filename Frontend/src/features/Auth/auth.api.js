import api from "../../services/api";

function markActiveSession() {
  try {
    localStorage.removeItem("eventcraft_token");
    localStorage.setItem("eventcraft_has_session", "1");
  } catch {
    // storage restricted
  }
}

function clearActiveSessionHint() {
  try {
    localStorage.removeItem("eventcraft_token");
    localStorage.removeItem("eventcraft_has_session");
  } catch {
    // storage restricted
  }
}

export async function registerOrganization({
  name,
  email,
  phone,
  password,
  description,
  logoFile,
}) {
  let payload;

  if (logoFile) {
    const formData = new FormData();
    formData.append("name", name);
    formData.append("email", email);
    formData.append("phone", phone);
    formData.append("password", password);
    formData.append("description", description);
    formData.append("logo", logoFile);
    payload = formData;
  } else {
    payload = { name, email, phone, password, description };
  }

  const res = await api.post("/api/auth/register", payload);
  if (res.data?.organization) {
    markActiveSession();
  }
  return res.data;
}

export async function loginOrganization({ email, password }) {
  const res = await api.post("/api/auth/login", { email, password });
  if (res.data?.organization) {
    markActiveSession();
  }
  return res.data;
}

export async function loginAdmin({ email, password }) {
  const res = await api.post("/api/admin/login", { email, password });
  if (res.data?.organization) {
    markActiveSession();
  }
  return res.data;
}

export async function logoutOrganization() {
  try {
    await api.post("/api/auth/logout");
  } finally {
    clearActiveSessionHint();
  }
}

export async function getMe() {
  const res = await api.get("/api/auth/get-me");
  if (res.data?.organization) {
    markActiveSession();
  }
  return res.data;
}
