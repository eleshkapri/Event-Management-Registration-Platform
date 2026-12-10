import api from "../../services/api";

export async function getPublicEventBySlug(slug) {
  const { data } = await api.get(`/api/public/events/${encodeURIComponent(slug)}`);
  return data;
}
