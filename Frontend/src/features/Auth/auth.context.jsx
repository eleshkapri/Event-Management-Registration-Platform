import { useState } from "react";
import { DEMO_ORG } from "../../services/mockData";
import { AuthContext } from "./authContext";

const SIGNED_OUT_KEY = "eventcraft_signed_out";

export function AuthProvider({ children }) {
  const [organization, setOrganization] = useState(() =>
    sessionStorage.getItem(SIGNED_OUT_KEY) === "1" ? null : DEMO_ORG
  );
  const [loading, setLoading] = useState(false);

  const handleLogin = async ({ email }) => {
    setLoading(true);
    await new Promise((r) => setTimeout(r, 300));
    sessionStorage.removeItem(SIGNED_OUT_KEY);
    setOrganization({
      ...DEMO_ORG,
      email: email || DEMO_ORG.email,
    });
    setLoading(false);
  };

  const handleRegister = async (formValues) => {
    setLoading(true);
    await new Promise((r) => setTimeout(r, 350));
    sessionStorage.removeItem(SIGNED_OUT_KEY);
    setOrganization({
      id: `org_${Date.now()}`,
      name: formValues.name,
      email: formValues.email,
      phone: formValues.phone,
      description: formValues.description,
      logoUrl: formValues.logoPreviewUrl || "",
    });
    setLoading(false);
  };

  const handleLogout = async () => {
    sessionStorage.setItem(SIGNED_OUT_KEY, "1");
    setOrganization(null);
  };

  return (
    <AuthContext.Provider
      value={{
        organization,
        setOrganization,
        loading,
        handleLogin,
        handleRegister,
        handleLogout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
