import api from "../../services/api";

export async function uploadMediaImage(file) {
  const formData = new FormData();
  formData.append("image", file);
  const { data } = await api.post("/api/uploads", formData);
  return data;
}

export async function uploadMediaGallery(files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append("images", file);
  }
  const { data } = await api.post("/api/uploads", formData);
  return data;
}

export async function listOrgEvents() {
  const { data } = await api.get("/api/events");
  return data;
}

export async function createEventRequest(payload) {
  const { data } = await api.post("/api/events", payload);
  return data;
}

export async function getEventDetails(eventId) {
  const { data } = await api.get(`/api/events/${eventId}`);
  return data;
}

export async function updateEventDetails(eventId, payload) {
  const { data } = await api.patch(`/api/events/${eventId}`, payload);
  return data;
}

export async function saveLandingPageConfig(eventId, payload) {
  const { data } = await api.put(`/api/events/${eventId}/landing-page`, payload);
  return data;
}

export async function saveEventFormFields(eventId, formFields) {
  const { data } = await api.put(`/api/events/${eventId}/form`, { formFields });
  return data;
}

export async function saveEventTickets(eventId, payload) {
  const { data } = await api.put(`/api/events/${eventId}/tickets`, payload);
  return data;
}

export async function syncEventTicketsApi(eventId) {
  const { data } = await api.post(`/api/events/${eventId}/tickets/sync`);
  return data;
}

export async function updateEventStatusApi(eventId, status) {
  const { data } = await api.patch(`/api/events/${eventId}/status`, { status });
  return data;
}

export async function deleteEventById(eventId) {
  const { data } = await api.delete(`/api/events/${eventId}`);
  return data;
}

export async function getEventAnalytics(eventId) {
  const { data } = await api.get(`/api/events/${eventId}/analytics`);
  return data;
}

export async function listEventParticipants(eventId, { search = "", categoryId = "all", date = "" } = {}) {
  const params = {};
  if (search.trim()) params.search = search.trim();
  if (categoryId && categoryId !== "all") params.categoryId = categoryId;
  if (date) params.date = date;

  const { data } = await api.get(`/api/events/${eventId}/participants`, { params });
  return data;
}

export async function exportEventParticipantsCsv(
  eventId,
  { search = "", categoryId = "all", date = "" } = {}
) {
  const params = {};
  if (search.trim()) params.search = search.trim();
  if (categoryId && categoryId !== "all") params.categoryId = categoryId;
  if (date) params.date = date;

  const response = await api.get(`/api/events/${eventId}/participants/export`, {
    params,
    responseType: "blob",
  });
  return response.data;
}
