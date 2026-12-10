import api from "../../services/api";

export async function getDashboardSummary() {
  const res = await api.get("/api/dashboard/summary");
  return res.data;
}
