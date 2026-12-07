import { useContext, useEffect, useSyncExternalStore } from "react";
import { AuthContext } from "@/shared/auth/auth-context-base";
import {
  guardarCorreoCuentaGcp,
  guardarModoCuentaGcp,
  obtenerCorreoCuentaGcp,
  obtenerModoCuentaGcp,
  type ModoCuentaGcp,
} from "@/shared/lib/ui-preferences";
import { fetchGcloudActiveAccount } from "./api/logs-api";
import {
  isValidGcpUserAccount,
  resolveGcpAccountOption,
} from "./gcp-links";

interface GcpAccountStoreSnapshot {
  readonly mode: ModoCuentaGcp;
  readonly customEmail: string;
  readonly gcloudAccount: string | null;
  readonly loaded: boolean;
}

const listeners = new Set<() => void>();
let gcloudAccountCache: string | null = null;
let hasFetchedRemote = false;
let inFlightFetch: Promise<void> | null = null;
let cachedSnapshot: GcpAccountStoreSnapshot = {
  mode: obtenerModoCuentaGcp(),
  customEmail: obtenerCorreoCuentaGcp(),
  gcloudAccount: gcloudAccountCache,
  loaded: hasFetchedRemote,
};

const emitChange = (): void => {
  cachedSnapshot = {
    mode: obtenerModoCuentaGcp(),
    customEmail: obtenerCorreoCuentaGcp(),
    gcloudAccount: gcloudAccountCache,
    loaded: hasFetchedRemote,
  };
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): GcpAccountStoreSnapshot => cachedSnapshot;

/** Actualiza el caché en memoria tras autenticar o consultar gcloud. */
export const setGcloudAccountCache = (
  account: string | null | undefined,
): void => {
  gcloudAccountCache = isValidGcpUserAccount(account)
    ? account.trim().toLowerCase()
    : null;
  hasFetchedRemote = true;
  emitChange();
};

/** Limpia el caché remoto (por ejemplo al cerrar sesión de gcloud) para reconsultar. */
export const invalidateGcloudAccountCache = (): void => {
  gcloudAccountCache = null;
  hasFetchedRemote = false;
  inFlightFetch = null;
  emitChange();
};

/** Persiste el modo o correo de cuenta GCP elegido en Configuración y notifica suscriptores. */
export const updateGcpAccountPreference = (
  mode: ModoCuentaGcp,
  email?: string,
): void => {
  guardarModoCuentaGcp(mode);
  if (email !== undefined) {
    guardarCorreoCuentaGcp(email);
  }
  emitChange();
};

const ensureRemoteAccountLoaded = (): void => {
  if (hasFetchedRemote || inFlightFetch || import.meta.env.MODE === "test") {
    return;
  }
  inFlightFetch = fetchGcloudActiveAccount()
    .then((account) => {
      gcloudAccountCache = isValidGcpUserAccount(account)
        ? account.trim().toLowerCase()
        : null;
      hasFetchedRemote = true;
    })
    .catch(() => {
      hasFetchedRemote = true;
    })
    .finally(() => {
      inFlightFetch = null;
      emitChange();
    });
};

export interface UseGcpAccountResult {
  readonly mode: ModoCuentaGcp;
  readonly customEmail: string;
  readonly gcloudAccount: string | null;
  readonly keycloakEmail: string | null;
  readonly authUser?: string;
  readonly forceAccountChooser?: boolean;
}

/**
 * Resuelve la cuenta de Google que debe usarse en los enlaces hacia GKE y Cloud Logging.
 * Con `fetchRemote: true` dispara una sola consulta compartida a `cm-logs-ms`.
 */
export const useGcpAccount = (options?: {
  readonly fetchRemote?: boolean;
}): UseGcpAccountResult => {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const auth = useContext(AuthContext);
  const keycloakEmail = auth?.email ?? null;
  const shouldFetch = Boolean(options?.fetchRemote);

  useEffect(() => {
    if (!shouldFetch) {
      return;
    }
    ensureRemoteAccountLoaded();
  }, [shouldFetch]);

  const resolved = resolveGcpAccountOption({
    mode: snapshot.mode,
    customEmail: snapshot.customEmail,
    gcloudAccount: snapshot.gcloudAccount,
    keycloakEmail,
  });

  return {
    mode: snapshot.mode,
    customEmail: snapshot.customEmail,
    gcloudAccount: snapshot.gcloudAccount,
    keycloakEmail: isValidGcpUserAccount(keycloakEmail) ? keycloakEmail : null,
    authUser: resolved.authUser,
    forceAccountChooser: resolved.forceAccountChooser,
  };
};
