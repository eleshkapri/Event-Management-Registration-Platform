import api from "../../services/api";

export async function getAdminOverview() {
  const res = await api.get("/api/admin/overview");
  return res.data;
}

export async function updateOrganizationStatusApi(organizationId, isActive) {
  const res = await api.patch(`/api/admin/organizations/${organizationId}/status`, { isActive });
  return res.data;
}

export async function moderateEventStatusApi(eventId, status) {
  const res = await api.patch(`/api/admin/events/${eventId}/status`, { status });
  return res.data;
}
