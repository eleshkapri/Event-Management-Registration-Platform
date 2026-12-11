import { usePlatform } from "../context/platformContext";
import { AlertTriangleIcon, CheckCircleIcon } from "./Icons";
import "./Toast.scss";

export default function Toast() {
  const { toast } = usePlatform();
  if (!toast) return null;

  const tone = toast.tone === "error" ? "danger" : toast.tone || "success";
  const isAlert = tone === "danger" || tone === "warning";

  return (
    <div className={`ec-toast ec-toast--${tone} anim-scale`} role="status" aria-live="polite">
      {isAlert ? <AlertTriangleIcon /> : <CheckCircleIcon />}
      <span>{toast.message}</span>
    </div>
  );
}
