import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sanitizeText } from "../utils/security";
import { PlatformContext } from "./platformContext";

export function PlatformProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const showToast = useCallback((message, tone = "success") => {
    const normalizedTone = tone === "error" ? "danger" : tone || "success";
    const id = Date.now();
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ id, message: sanitizeText(message, 220), tone: normalizedTone });
    timerRef.current = setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3200);
  }, []);

  const value = useMemo(() => ({ toast, showToast }), [toast, showToast]);

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}
