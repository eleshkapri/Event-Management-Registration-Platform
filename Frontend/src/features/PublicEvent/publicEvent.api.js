import api from "../../services/api";

export async function listPublicEvents() {
  const { data } = await api.get("/api/public/events");
  return data;
}

export async function getPublicEventBySlug(slug) {
  const { data } = await api.get(`/api/public/events/${encodeURIComponent(slug)}`);
  return data;
}

export async function registerForPublicEvent(slug, payload) {
  const { data } = await api.post(`/api/public/events/${encodeURIComponent(slug)}/register`, payload);
  return data;
}

export async function getPublicTicketPass(registrationId) {
  const { data } = await api.get(`/api/public/tickets/${encodeURIComponent(registrationId)}`);
  return data;
}
