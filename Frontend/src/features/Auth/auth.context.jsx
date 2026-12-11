import { useCallback, useEffect, useMemo, useState } from "react";
import { subscribeUnauthorized } from "../../services/api";
import {
  getMe,
  loginAdmin,
  loginOrganization,
  logoutOrganization,
  registerOrganization,
} from "./auth.api";
import { AuthContext } from "./authContext";

function shouldProbeSessionOnMount() {
  try {
    if (localStorage.getItem("eventcraft_has_session") === "1") return true;
    // Also clean legacy key smoothly if present from an older session
    if (localStorage.getItem("eventcraft_token")) {
      localStorage.removeItem("eventcraft_token");
      return true;
    }
  } catch {
    // ignore storage restriction
  }
  if (typeof window !== "undefined") {
    const p = window.location.pathname;
    if (p === "/" || p.startsWith("/events") || (p.startsWith("/admin") && p !== "/admin/login")) {
      return true;
    }
  }
  return false;
}

export function AuthProvider({ children }) {
  const [organization, setOrganization] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeUnauthorized(() => {
      setOrganization(null);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      if (!shouldProbeSessionOnMount()) {
        if (active) setInitializing(false);
        return;
      }

      try {
        const data = await getMe();
        if (active) {
          setOrganization(data?.organization || null);
        }
      } catch {
        if (active) {
          setOrganization(null);
        }
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = useCallback(async ({ email, password }) => {
    setLoading(true);
    try {
      const data = await loginOrganization({ email, password });
      setOrganization(data.organization);
      return data.organization;
    } finally {
      setLoading(false);
    }
  }, []);

  const handleAdminLogin = useCallback(async ({ email, password }) => {
    setLoading(true);
    try {
      const data = await loginAdmin({ email, password });
      setOrganization(data.organization);
      return data.organization;
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRegister = useCallback(async (formValues) => {
    setLoading(true);
    try {
      const data = await registerOrganization(formValues);
      setOrganization(data.organization);
      return data.organization;
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logoutOrganization();
    } finally {
      setOrganization(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      organization,
      setOrganization,
      initializing,
      loading,
      handleLogin,
      handleAdminLogin,
      handleRegister,
      handleLogout,
    }),
    [organization, initializing, loading, handleLogin, handleAdminLogin, handleRegister, handleLogout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
