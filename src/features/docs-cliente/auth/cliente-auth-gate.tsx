import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { buildClienteLoginUrl } from "./cliente-return-to";
import { ensureClienteSession } from "./cliente-session";

type GateState = "loading" | "ok" | "anon" | "error";

/**
 * Puerta /cliente: espera init Keycloak (callback OAuth) antes de decidir.
 * - `"anon"` → `/cliente/login` preservando `returnTo` (nunca Google).
 * - `"error"` → pantalla de reintento sin destruir ni redirigir la sesión.
 */
export const ClienteAuthGate = ({
  children,
}: {
  readonly children: ReactNode;
}) => {
  const location = useLocation();
  const [state, setState] = useState<GateState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void ensureClienteSession().then((status) => {
      if (cancelled) {
        return;
      }
      if (status === "authenticated") {
        setState("ok");
        return;
      }
      if (status === "error") {
        setState("error");
        return;
      }
      setState("anon");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === "loading") {
    return (
      <div
        className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--text-muted)]"
        aria-busy="true"
        aria-live="polite"
      >
        Verificando acceso…
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
        <section
          role="alert"
          style={{ boxShadow: "var(--shadow-panel)" }}
          className="surface w-full max-w-md rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-6"
        >
          <h1 className="text-lg font-bold text-[var(--text-body)]">
            No pudimos verificar tu acceso
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            El servicio de inicio de sesión no responde. Tu sesión no se cerró.
          </p>
          <button
            type="button"
            onClick={() => {
              setState("loading");
              setAttempt((prev) => prev + 1);
            }}
            className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-action)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[var(--color-action-contrast)] shadow-sm transition hover:bg-[var(--color-action-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          >
            Reintentar
          </button>
        </section>
      </div>
    );
  }

  if (state === "anon") {
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    return (
      <Navigate to={buildClienteLoginUrl({ returnTo: currentPath })} replace />
    );
  }

  return children;
};
