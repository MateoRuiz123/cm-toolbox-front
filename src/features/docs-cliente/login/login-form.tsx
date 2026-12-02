import { useState } from "react";
import { esAuthBypassActivo } from "@/shared/auth/auth-bypass";

interface LoginFormProps {
  readonly devClientId: string;
  readonly onDevClientIdChange: (next: string) => void;
  readonly disabled: boolean;
  readonly loading: boolean;
  readonly onLogin: () => Promise<void>;
  readonly onResetPassword: () => Promise<void>;
}

export const LoginForm = ({
  devClientId,
  onDevClientIdChange,
  disabled,
  loading,
  onLogin,
  onResetPassword,
}: LoginFormProps) => {
  const [resetting, setResetting] = useState(false);

  if (esAuthBypassActivo()) {
    return (
      <div className="mt-7 space-y-3">
        <p className="text-xs text-[var(--text-muted)]">
          Modo local: el servicio usa{" "}
          <code className="font-mono">AUTH_MODE=disabled</code>. Puedes entrar con
          cualquier NIT de cliente sin Keycloak.
        </p>
        <label className="block">
          <span className="text-xs font-bold text-[var(--text-body)]">
            NIT / Identificador de cliente
          </span>
          <input
            type="text"
            aria-label="NIT o identificador de cliente"
            value={devClientId}
            onChange={(e) => onDevClientIdChange(e.target.value)}
            placeholder="demo"
            className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-sm text-[var(--text-body)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          />
        </label>
        <button
          type="button"
          disabled={disabled || loading}
          onClick={() => void onLogin()}
          className="w-full cursor-pointer rounded-[var(--radius-pill)] bg-[var(--color-action)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--color-action-contrast)] shadow-sm transition hover:bg-[var(--color-action-hover)] disabled:opacity-50"
        >
          {loading ? "Entrando…" : "Entrar (dev)"}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-7 space-y-4">
      <p className="text-sm text-[var(--text-muted)]">
        Serás redirigido al inicio de sesión seguro (usuario y contraseña). No se
        usa Google en este acceso.
      </p>
      <button
        type="button"
        disabled={disabled || loading}
        onClick={() => void onLogin()}
        className="w-full cursor-pointer rounded-[var(--radius-pill)] bg-[var(--color-action)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--color-action-contrast)] shadow-sm transition hover:bg-[var(--color-action-hover)] disabled:opacity-50"
      >
        {loading ? "Entrando…" : "Entrar"}
      </button>
      <button
        type="button"
        disabled={resetting}
        className="block w-full cursor-pointer text-center text-sm text-[var(--color-primary)] hover:underline disabled:opacity-50"
        onClick={() => {
          setResetting(true);
          void onResetPassword().finally(() => setResetting(false));
        }}
      >
        ¿Olvidaste tu contraseña?
      </button>
    </div>
  );
};
