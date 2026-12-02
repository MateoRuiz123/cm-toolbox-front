import type Keycloak from "keycloak-js";
import { esAuthBypassActivo } from "@/shared/auth/auth-bypass";
import { isJwtExpired } from "@/shared/auth/jwt-expiry";
import { safeSessionStorage } from "@/shared/lib/safe-storage";
import { createClienteKeycloak } from "./cliente-keycloak-client";
import {
  buildClienteLoginUrl,
  sanitizeClienteReturnTo,
} from "./cliente-return-to";
import {
  guardarTokenCliente,
  limpiarTokenCliente,
  obtenerTokenCliente,
} from "./cliente-token";

export type ClienteSessionStatus = "authenticated" | "anonymous" | "error";

let keycloak: Keycloak | null = null;
let initPromise: Promise<ClienteSessionStatus> | null = null;
let refreshPromise: Promise<string | null> | null = null;

/** Wrapper de navegación para permitir verificación en tests sin navigation de JSDOM. */
export const clienteSessionNav = {
  assign: (url: string): void => {
    globalThis.location.assign(url);
  },
};

const clienteRedirectUri = (returnTo?: string | null): string =>
  `${globalThis.location.origin}${sanitizeClienteReturnTo(returnTo)}`;

const redirectToExpiredLogin = (): void => {
  limpiarTokenCliente();
  initPromise = null;
  if (globalThis.location.pathname === "/cliente/login") {
    return;
  }
  const currentPath = `${globalThis.location.pathname}${globalThis.location.search}${globalThis.location.hash}`;
  clienteSessionNav.assign(
    buildClienteLoginUrl({ returnTo: currentPath, expired: true }),
  );
};

const refreshTokenDeduplicated = (
  kc: Keycloak,
  minValiditySeconds: number,
  redirectOnFailure: boolean,
): Promise<string | null> => {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = kc
    .updateToken(minValiditySeconds)
    .then(() => {
      if (kc.token && !isJwtExpired(kc.token, 0)) {
        guardarTokenCliente(kc.token);
        return kc.token;
      }
      throw new Error("Token inválido tras refrescar.");
    })
    .catch(() => {
      limpiarTokenCliente();
      if (redirectOnFailure) {
        redirectToExpiredLogin();
      }
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
};

const wireTokenRefresh = (kc: Keycloak): void => {
  kc.onTokenExpired = () => {
    void refreshTokenDeduplicated(kc, 30, true);
  };
};

/** Instancia única del client OIDC de clientes (distinto al hub). */
export const getClienteKeycloak = (): Keycloak => {
  if (!keycloak) {
    keycloak = createClienteKeycloak();
  }
  return keycloak;
};

/**
 * Inicializa Keycloak una sola vez (procesa callback `?code=` en `/cliente/docs`).
 * En error de inicialización resetea `initPromise` y retorna `"error"` para permitir reintento.
 * En bypass local solo mira el token de humo en `sessionStorage`.
 */
export const ensureClienteSession = async (): Promise<ClienteSessionStatus> => {
  if (
    import.meta.env.DEV &&
    safeSessionStorage.getItem("cm-toolbox:e2e-idp-error") === "1"
  ) {
    return "error";
  }

  if (esAuthBypassActivo()) {
    return obtenerTokenCliente() ? "authenticated" : "anonymous";
  }

  const kc = getClienteKeycloak();
  if (!initPromise) {
    initPromise = kc
      .init({
        onLoad: "check-sso",
        pkceMethod: "S256",
        checkLoginIframe: false,
      })
      .then((authenticated): ClienteSessionStatus => {
        if (authenticated && kc.token) {
          guardarTokenCliente(kc.token);
          wireTokenRefresh(kc);
          return "authenticated";
        }
        return "anonymous";
      })
      .catch((): ClienteSessionStatus => {
        initPromise = null;
        return "error";
      });
  }

  const status = await initPromise;
  if (status === "error") {
    return "error";
  }

  if (status === "authenticated" && kc.token) {
    if (!isJwtExpired(kc.token, 30)) {
      guardarTokenCliente(kc.token);
      return "authenticated";
    }
    const refreshed = await refreshTokenDeduplicated(kc, 30, false);
    return refreshed ? "authenticated" : "anonymous";
  }

  const stored = obtenerTokenCliente();
  if (stored) {
    if (!isJwtExpired(stored, 30)) {
      return "authenticated";
    }
    const refreshed = await refreshTokenDeduplicated(kc, 30, false);
    if (refreshed) {
      return "authenticated";
    }
    limpiarTokenCliente();
  }

  return "anonymous";
};

/**
 * Obtiene el access token cliente vigente antes de cada request HTTP,
 * ejecutando refresh proactivo deduplicado y redirigiendo a login si falla.
 */
export const getClienteAccessToken = async (): Promise<string | null> => {
  if (esAuthBypassActivo()) {
    return obtenerTokenCliente();
  }

  if (!keycloak || !keycloak.authenticated) {
    const mem = obtenerTokenCliente();
    if (mem && !isJwtExpired(mem, 30)) {
      return mem;
    }
    if (mem) {
      redirectToExpiredLogin();
    }
    return null;
  }

  return refreshTokenDeduplicated(keycloak, 30, true);
};

/** Dispara login Keycloak (usuario+clave, sin Google) o asigna sesión cliente por NIT en bypass. */
export const loginCliente = async (
  clientId?: string,
  returnTo?: string | null,
): Promise<void> => {
  const safeReturnTo = sanitizeClienteReturnTo(returnTo);

  if (esAuthBypassActivo()) {
    const normalized = clientId?.trim();
    guardarTokenCliente(
      normalized && normalized !== "demo"
        ? `dev-cliente-token:${normalized}`
        : "dev-cliente-token",
    );
    return;
  }

  const kc = getClienteKeycloak();
  const status = await ensureClienteSession();
  if (status === "error") {
    throw new Error("No pudimos conectar con el servicio de inicio de sesión.");
  }
  if (kc.authenticated && kc.token && !isJwtExpired(kc.token, 30)) {
    guardarTokenCliente(kc.token);
    return;
  }
  await kc.login({ redirectUri: clienteRedirectUri(safeReturnTo) });
};

/** Cierra sesión cliente: limpia memoria/storage y logout IdP si aplica. */
export const logoutCliente = async (): Promise<void> => {
  limpiarTokenCliente();
  initPromise = null;
  refreshPromise = null;

  if (esAuthBypassActivo()) {
    return;
  }
  const kc = keycloak;
  if (!kc) {
    return;
  }
  try {
    await kc.logout({
      redirectUri: `${globalThis.location.origin}/cliente/login`,
    });
  } catch {
    clienteSessionNav.assign("/cliente/login");
  }
};

/** Reset password vía acción Keycloak (flujo nativo). */
export const resetPasswordCliente = async (): Promise<void> => {
  const kc = getClienteKeycloak();
  if (!initPromise) {
    await kc.init({ checkLoginIframe: false, pkceMethod: "S256" });
    initPromise = Promise.resolve(
      kc.authenticated ? "authenticated" : "anonymous",
    );
  }
  await kc.login({
    action: "RESET_CREDENTIALS",
    redirectUri: `${globalThis.location.origin}/cliente/login`,
  });
};
