import axios from "axios";
import { resolveApiOrigin } from "../utils/security";

const unauthorizedListeners = new Set();

export function subscribeUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

const api = axios.create({
  baseURL: resolveApiOrigin(),
  timeout: 45000,
  withCredentials: true,
  headers: {
    "X-Requested-With": "XMLHttpRequest",
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      try {
        localStorage.removeItem("eventcraft_token");
        localStorage.removeItem("eventcraft_has_session");
      } catch {
        // storage restricted
      }
      const reqUrl = String(error?.config?.url || "");
      const isAuthSubmission =
        reqUrl.includes("/api/auth/login") ||
        reqUrl.includes("/api/auth/register") ||
        reqUrl.includes("/api/admin/login");
      if (!isAuthSubmission) {
        for (const fn of unauthorizedListeners) {
          fn();
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
