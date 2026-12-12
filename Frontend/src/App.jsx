import { RouterProvider } from "react-router";
import { router } from "./app.routes.jsx";
import { PlatformProvider } from "./context/PlatformContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { AuthProvider } from "./features/Auth/auth.context.jsx";
import { Analytics } from "@vercel/analytics/react";

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <PlatformProvider>
          <RouterProvider router={router} />
        </PlatformProvider>
      </AuthProvider>
      <Analytics />
    </ThemeProvider>
  );
}
