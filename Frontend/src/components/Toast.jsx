import { usePlatform } from "../context/platformContext";
import { CheckCircleIcon } from "./Icons";
import "./Toast.scss";

export default function Toast() {
  const { toast } = usePlatform();
  if (!toast) return null;

  return (
    <div className={`ec-toast ec-toast--${toast.tone || "success"} anim-scale`} role="status" aria-live="polite">
      <CheckCircleIcon />
      <span>{toast.message}</span>
    </div>
  );
}
