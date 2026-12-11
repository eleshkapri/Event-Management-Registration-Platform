import { useEffect, useState } from "react";
import {
  getMe,
  loginAdmin,
  loginOrganization,
  logoutOrganization,
  registerOrganization,
} from "./auth.api";
import { AuthContext } from "./authContext";

export function AuthProvider({ children }) {
  const [organization, setOrganization] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const hasToken = Boolean(localStorage.getItem("eventcraft_token"));
      if (!hasToken) {
        if (active) setInitializing(false);
        return;
      }

      try {
        const data = await getMe();
        if (active) {
          setOrganization(data?.organization || null);
        }
      } catch {
        localStorage.removeItem("eventcraft_token");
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

  const handleLogin = async ({ email, password }) => {
    setLoading(true);
    try {
      const data = await loginOrganization({ email, password });
      setOrganization(data.organization);
      return data.organization;
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async ({ email, password }) => {
    setLoading(true);
    try {
      const data = await loginAdmin({ email, password });
      setOrganization(data.organization);
      return data.organization;
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (formValues) => {
    setLoading(true);
    try {
      const data = await registerOrganization(formValues);
      setOrganization(data.organization);
      return data.organization;
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await logoutOrganization();
    setOrganization(null);
  };

  return (
    <AuthContext.Provider
      value={{
        organization,
        setOrganization,
        initializing,
        loading,
        handleLogin,
        handleAdminLogin,
        handleRegister,
        handleLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
