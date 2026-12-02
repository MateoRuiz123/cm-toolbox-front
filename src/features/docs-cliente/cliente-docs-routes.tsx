import { useCallback, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { useTransitionNavigate } from "../../shared/lib/use-transition-navigate";
import { DocsPage } from "../docs/docs-page";
import { DocsViewerPage } from "../docs/docs-viewer-page";
import {
  resetDocsAuthTokenProvider,
  setDocsAuthTokenProvider,
} from "../docs/api/token-provider";
import { ClienteAuthGate } from "./auth/cliente-auth-gate";
import { buildClienteLoginUrl } from "./auth/cliente-return-to";
import {
  getClienteAccessToken,
  logoutCliente,
} from "./auth/cliente-session";
import { limpiarTokenCliente } from "./auth/cliente-token";
import { ClientePerfilPage } from "./cliente-perfil-page";
import { ClienteProfileProvider } from "./cliente-profile-context";
import { ClienteShell } from "./cliente-shell";

export const ClienteDocsRoutes = () => {
  const navigate = useTransitionNavigate();
  const location = useLocation();

  useEffect(() => {
    setDocsAuthTokenProvider(getClienteAccessToken);
    return () => {
      resetDocsAuthTokenProvider();
    };
  }, []);

  const handleLogout = useCallback(() => {
    resetDocsAuthTokenProvider();
    void logoutCliente().then(() => {
      navigate("/cliente/login", { replace: true });
    });
  }, [navigate]);

  /** C-G / RF-13: 401 del MS → limpiar sesión local y volver a `/cliente/login` preservando `returnTo`. */
  const handleUnauthorized = useCallback(() => {
    limpiarTokenCliente();
    resetDocsAuthTokenProvider();
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    navigate(
      buildClienteLoginUrl({ returnTo: currentPath, expired: true }),
      { replace: true },
    );
  }, [location.hash, location.pathname, location.search, navigate]);

  return (
    <ClienteAuthGate>
      <ClienteProfileProvider onUnauthorized={handleUnauthorized}>
        <ClienteShell onLogout={handleLogout}>
          <Routes>
            {/* Relativas al splat de /cliente/* (resto: "docs", "docs/:apiId"). */}
            <Route
              path="docs"
              element={
                <DocsPage
                  basePath="/cliente/docs"
                  onUnauthorized={handleUnauthorized}
                />
              }
            />
            <Route
              path="docs/:apiId"
              element={
                <DocsViewerPage
                  basePath="/cliente/docs"
                  showPublish={false}
                  onUnauthorized={handleUnauthorized}
                />
              }
            />
            <Route
              path="perfil"
              element={<ClientePerfilPage onUnauthorized={handleUnauthorized} />}
            />
            <Route path="*" element={<Navigate to="docs" replace />} />
          </Routes>
        </ClienteShell>
      </ClienteProfileProvider>
    </ClienteAuthGate>
  );
};
