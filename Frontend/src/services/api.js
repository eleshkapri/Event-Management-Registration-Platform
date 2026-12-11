import axios from "axios";
import { resolveApiOrigin } from "../utils/security";

const api = axios.create({
  baseURL: resolveApiOrigin(),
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
