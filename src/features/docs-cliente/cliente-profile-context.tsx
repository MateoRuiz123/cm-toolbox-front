import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DocsApiError, fetchClienteProfile } from "../docs/api/docs-api";
import type { DocsClient } from "../docs/api/types";

export interface ClienteProfileContextValue {
  readonly profile: DocsClient | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly setProfile: (next: DocsClient | null) => void;
  readonly reload: () => Promise<void>;
}

const ClienteProfileContext = createContext<ClienteProfileContextValue | null>(
  null,
);

export const ClienteProfileProvider = ({
  children,
  onUnauthorized,
}: {
  readonly children: ReactNode;
  readonly onUnauthorized?: () => void;
}) => {
  const [profile, setProfile] = useState<DocsClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetchClienteProfile(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setProfile(data);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DocsApiError && err.status === 401) {
          onUnauthorized?.();
          return;
        }
        setProfile(null);
        setError(
          err instanceof DocsApiError
            ? err.message
            : "No pudimos cargar tu perfil.",
        );
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [onUnauthorized, reloadTick]);

  const reload = useCallback(async () => {
    setLoading(true);
    setReloadTick((prev) => prev + 1);
  }, []);

  const value = useMemo<ClienteProfileContextValue>(
    () => ({
      profile,
      loading,
      error,
      setProfile,
      reload,
    }),
    [error, loading, profile, reload],
  );

  return (
    <ClienteProfileContext.Provider value={value}>
      {children}
    </ClienteProfileContext.Provider>
  );
};

export const useClienteProfile = (): ClienteProfileContextValue | null =>
  useContext(ClienteProfileContext);
