import axios from "axios";

function resolveSafeApiBase() {
  const envUrl = import.meta.env.VITE_API_URL;
  if (!envUrl) return "http://localhost:3000";
  try {
    const parsed = new URL(envUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // ignore invalid env URL and fall back safely
  }
  return "http://localhost:3000";
}

const api = axios.create({
  baseURL: resolveSafeApiBase(),
  timeout: 10000,
  withCredentials: true,
  headers: {
    "X-Requested-With": "XMLHttpRequest",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("eventcraft_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      localStorage.removeItem("eventcraft_token");
    }
    return Promise.reject(error);
  }
);

export default api;
