import { useCallback, useEffect, useState } from "react";
import type Keycloak from "keycloak-js";
import {
  useLoginKeycloak,
  type TUsuarioKeycloak,
} from "@itcoordinadora/cm-sigoo-temp-ui";
import type {
  DetalleErrorAuth,
  EstadoAuth,
  PerfilUsuarioCorporativo,
  SesionCorporativa,
} from "./types";
import { ensureKeycloakInit } from "./keycloak-init";
import { guardarSesionTokens, guardarToken, limpiarToken } from "./token";
import {
  obtenerSnapshotPreferencias,
  restaurarSnapshotPreferencias,
} from "../lib/ui-preferences";

const readAttrString = (raw: unknown): string | undefined => {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed || undefined;
  }
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === "string" && entry.trim()) {
        return entry.trim();
      }
    }
  }
  return undefined;
};

const sanitizeFotoUrl = (raw: unknown): string | undefined => {
  const candidate = readAttrString(raw);
  if (!candidate || !candidate.startsWith("https://")) {
    return undefined;
  }
  return candidate;
};

const mergeDefined = (
  ...candidates: readonly (string | undefined)[]
): string | undefined => candidates.find((v) => Boolean(v));

/** Fusiona datos del perfil completo (`loadUserProfile`) y claims OIDC (`loadUserInfo`). */
export const enriquecerPerfilDesdeKeycloakProfile = (
  base: PerfilUsuarioCorporativo,
  kcProfile: unknown,
  kcUserInfo?: unknown,
): { perfil: PerfilUsuarioCorporativo; terminal?: string } => {
  const prof =
    kcProfile && typeof kcProfile === "object"
      ? (kcProfile as {
          firstName?: unknown;
          lastName?: unknown;
          attributes?: Record<string, unknown>;
        })
      : undefined;
  const info =
    kcUserInfo && typeof kcUserInfo === "object"
      ? (kcUserInfo as Record<string, unknown>)
      : undefined;
  const attrs = prof?.attributes;

  const primerNombre = mergeDefined(
    base.primerNombre,
    readAttrString(info?.given_name),
    readAttrString(prof?.firstName),
  );
  const apellido = mergeDefined(
    base.apellido,
    readAttrString(info?.family_name),
    readAttrString(prof?.lastName),
  );
  const nombreDesdePartes = [primerNombre, apellido]
    .filter(Boolean)
    .join(" ")
    .trim();

  const nombreCompleto = mergeDefined(
    base.nombreCompleto,
    readAttrString(info?.name),
    nombreDesdePartes || undefined,
  );
  const fotoUrl = mergeDefined(
    base.fotoUrl,
    sanitizeFotoUrl(info?.picture),
    sanitizeFotoUrl(attrs?.picture),
  );
  const cargo = mergeDefined(
    base.cargo,
    readAttrString(attrs?.cargo),
    readAttrString(info?.cargo),
  );
  const compania = mergeDefined(
    base.compania,
    readAttrString(attrs?.["compañia"]),
    readAttrString(attrs?.compania),
    readAttrString(attrs?.empresa),
  );
  const codigoEmpleado = mergeDefined(
    base.codigoEmpleado,
    readAttrString(attrs?.codigo_empleado),
    readAttrString(attrs?.codigo_cm),
  );
  const codigoCiudad = mergeDefined(
    base.codigoCiudad,
    readAttrString(attrs?.codigo_ciudad),
  );
  const telefono = mergeDefined(
    base.telefono,
    readAttrString(attrs?.telefono_celular),
  );
  const terminalAttr = readAttrString(attrs?.terminal);

  return {
    perfil: {
      ...base,
      nombreCompleto,
      primerNombre,
      apellido,
      fotoUrl,
      cargo,
      compania,
      codigoEmpleado,
      codigoCiudad,
      telefono,
    },
    terminal: terminalAttr,
  };
};

export const extraerIdentidadToken = (
  keycloak: Pick<Keycloak, "idTokenParsed" | "token" | "tokenParsed">,
): {
  estadoAuth: EstadoAuth;
  email: string;
  terminal: string | number;
  perfil: PerfilUsuarioCorporativo;
} => {
  type ParsedTokenShape = TUsuarioKeycloak &
    Record<string, unknown> & {
      terminal?: string | number;
      preferred_username?: string;
      picture?: string;
      cargo?: string;
      compañia?: string;
      compania?: string;
      codigo_cm?: string;
      codigo_ciudad?: string;
    };

  const idToken = keycloak.idTokenParsed as ParsedTokenShape | undefined;
  const accessToken = keycloak.tokenParsed as ParsedTokenShape | undefined;

  const emailToken = String(
    idToken?.email ??
      idToken?.preferred_username ??
      accessToken?.email ??
      accessToken?.preferred_username ??
      "",
  ).trim();

  if (!emailToken) {
    console.warn(
      "[Auth] El token de Keycloak no contiene correo ni preferred_username",
    );
    return { estadoAuth: "sin_acceso", email: "", terminal: "", perfil: {} };
  }

  const terminalToken = idToken?.terminal ?? accessToken?.terminal;
  const terminalVal =
    typeof terminalToken === "string" || typeof terminalToken === "number"
      ? terminalToken
      : "";

  const primerNombre = mergeDefined(
    readAttrString(idToken?.given_name),
    readAttrString(accessToken?.given_name),
  );
  const apellido = mergeDefined(
    readAttrString(idToken?.family_name),
    readAttrString(accessToken?.family_name),
  );
  const nombreDesdePartes = [primerNombre, apellido]
    .filter(Boolean)
    .join(" ")
    .trim();

  const perfil: PerfilUsuarioCorporativo = {
    nombreCompleto: mergeDefined(
      readAttrString(idToken?.name),
      readAttrString(accessToken?.name),
      nombreDesdePartes || undefined,
    ),
    primerNombre,
    apellido,
    fotoUrl: mergeDefined(
      sanitizeFotoUrl(idToken?.picture),
      sanitizeFotoUrl(accessToken?.picture),
    ),
    cargo: mergeDefined(
      readAttrString(idToken?.cargo),
      readAttrString(accessToken?.cargo),
    ),
    compania: mergeDefined(
      readAttrString(idToken?.["compañia"]),
      readAttrString(idToken?.compania),
      readAttrString(accessToken?.["compañia"]),
      readAttrString(accessToken?.compania),
    ),
    codigoEmpleado: mergeDefined(
      readAttrString(idToken?.codigo_empleado),
      readAttrString(accessToken?.codigo_empleado),
      readAttrString(idToken?.codigo_cm),
      readAttrString(accessToken?.codigo_cm),
    ),
    codigoCiudad: mergeDefined(
      readAttrString(idToken?.codigo_ciudad),
      readAttrString(accessToken?.codigo_ciudad),
    ),
    emailVerificado:
      typeof idToken?.email_verified === "boolean"
        ? idToken.email_verified
        : typeof accessToken?.email_verified === "boolean"
          ? accessToken.email_verified
          : undefined,
  };

  guardarToken(keycloak.token);
  return {
    estadoAuth: "autenticado",
    email: emailToken,
    terminal: terminalVal,
    perfil,
  };
};

const attachKeycloakListeners = (
  kc: Keycloak,
  onSuccess: () => void,
  onExpired: () => void,
) => {
  kc.onAuthSuccess = onSuccess;
  kc.onTokenExpired = onExpired;
};

/**
 * Hook para gestionar la sesión corporativa con Keycloak (Google IdP).
 * Autenticación directa con el token emitido por Keycloak.
 */
export const useKeycloakAuth = (): SesionCorporativa => {
  const keycloak = useLoginKeycloak() as unknown as Keycloak;

  const [estadoAuth, setEstadoAuth] = useState<EstadoAuth>("inicializando");
  const [email, setEmail] = useState("");
  const [terminal, setTerminal] = useState<string | number>("");
  const [perfil, setPerfil] = useState<PerfilUsuarioCorporativo | undefined>(
    undefined,
  );
  const [errorAuth, setErrorAuth] = useState<DetalleErrorAuth | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const handleAuthSuccess = () => {
      console.info("[Auth] Evento onAuthSuccess recibido de Keycloak.");
      setIntento((valor) => valor + 1);
    };

    const handleTokenExpired = () => {
      console.info("[Auth] Token corporativo expirado, renovando...");
      keycloak
        .updateToken(30)
        .then((renovado) => {
          if (renovado) {
            guardarSesionTokens({
              token: keycloak.token ?? "",
              refreshToken: keycloak.refreshToken ?? "",
              idToken: keycloak.idToken,
            });
            guardarToken(keycloak.token);
          }
        })
        .catch((error) => {
          console.warn("[Auth] No se pudo renovar el token:", error);
          limpiarToken();
          setEstadoAuth("sin_sesion");
        });
    };

    attachKeycloakListeners(keycloak, handleAuthSuccess, handleTokenExpired);
  }, [keycloak]);

  useEffect(() => {
    let cancelado = false;

    const validarSesion = async () => {
      console.info("[Auth] Validando sesión corporativa en Keycloak...");
      const { autenticado, error } = await ensureKeycloakInit(keycloak);
      if (cancelado) return;

      if (error) {
        console.error("[Auth] Error de inicialización en Keycloak:", error);
        setErrorAuth(error);
        setEstadoAuth("error");
        return;
      }

      if (!autenticado) {
        console.info("[Auth] Sin sesión corporativa previa.");
        setEstadoAuth("sin_sesion");
        return;
      }

      console.info("[Auth] Sesión en Keycloak autenticada correctamente.");
      guardarSesionTokens({
        token: keycloak.token ?? "",
        refreshToken: keycloak.refreshToken ?? "",
        idToken: keycloak.idToken,
      });

      const identidad = extraerIdentidadToken(keycloak);
      if (cancelado) return;

      setEmail(identidad.email);
      setTerminal(identidad.terminal);
      setPerfil(identidad.perfil);
      setEstadoAuth(identidad.estadoAuth);

      if (identidad.estadoAuth === "autenticado") {
        void (async () => {
          const [kcProfile, kcUserInfo] = await Promise.all([
            typeof keycloak.loadUserProfile === "function"
              ? Promise.resolve(keycloak.loadUserProfile()).catch(() => undefined)
              : Promise.resolve(undefined),
            !identidad.perfil.fotoUrl || !identidad.perfil.nombreCompleto
              ? typeof keycloak.loadUserInfo === "function"
                ? Promise.resolve(keycloak.loadUserInfo()).catch(() => undefined)
                : Promise.resolve(undefined)
              : Promise.resolve(undefined),
          ]);
          if (cancelado || (!kcProfile && !kcUserInfo)) return;
          const enriquecido = enriquecerPerfilDesdeKeycloakProfile(
            identidad.perfil,
            kcProfile,
            kcUserInfo,
          );
          setPerfil(enriquecido.perfil);
          if (!identidad.terminal && enriquecido.terminal) {
            setTerminal(enriquecido.terminal);
          }
        })();
      }
    };

    void validarSesion();

    return () => {
      cancelado = true;
    };
  }, [keycloak, intento]);

  const iniciarSesion = useCallback(async () => {
    console.info("[Auth] Redirigiendo a Google Identity Provider...");
    await keycloak.login({
      idpHint: "google",
    });
  }, [keycloak]);

  // RN-A7 / CA-007: el storage local de auth se limpia antes de delegar el cierre al IdP, preservando preferencias visuales del usuario.
  const cerrarSesion = useCallback(() => {
    console.info("[Auth] Cerrando sesión y limpiando almacenamiento...");
    const snapshotPrefs = obtenerSnapshotPreferencias();
    limpiarToken();
    localStorage.clear();
    sessionStorage.clear();
    restaurarSnapshotPreferencias(snapshotPrefs);

    try {
      keycloak.logout();
    } catch (error) {
      console.warn("No se pudo cerrar sesión en el IdP, recargando", error);
      window.location.reload();
    }
  }, [keycloak]);

  const reintentar = useCallback(() => {
    if (keycloak.authenticated) {
      setErrorAuth(null);
      setEstadoAuth("inicializando");
      setIntento((valor) => valor + 1);
      return;
    }

    limpiarToken();
    window.location.reload();
  }, [keycloak]);

  return {
    estadoAuth,
    email,
    terminal,
    perfil,
    errorAuth,
    cerrarSesion,
    iniciarSesion,
    reintentar,
  };
};
