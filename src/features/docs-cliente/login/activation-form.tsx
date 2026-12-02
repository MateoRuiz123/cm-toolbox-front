import type { FormEvent } from "react";
import { Skeleton } from "@/shared/ui/skeleton";
import { PASSWORD_MIN_LENGTH, type PasswordCheckItem } from "../password-policy";
import { PasswordChecklist } from "./password-checklist";
import { PasswordField } from "./password-field";
import type { ActivationLinkInfo } from "./use-activation-flow";

interface ActivationFormProps {
  readonly activationState: ActivationLinkInfo;
  readonly validatingLink: boolean;
  readonly linkUsed: boolean;
  readonly password: string;
  readonly onPasswordChange: (next: string) => void;
  readonly confirmPassword: string;
  readonly onConfirmPasswordChange: (next: string) => void;
  readonly passwordChecks: readonly PasswordCheckItem[];
  readonly loading: boolean;
  readonly onSubmit: (event: FormEvent) => Promise<void>;
  readonly onGoToLogin: () => void;
}

export const ActivationForm = ({
  activationState,
  validatingLink,
  linkUsed,
  password,
  onPasswordChange,
  confirmPassword,
  onConfirmPasswordChange,
  passwordChecks,
  loading,
  onSubmit,
  onGoToLogin,
}: ActivationFormProps) => (
  <>
    <div
      role="status"
      className={`mt-5 rounded-[var(--radius-2)] border p-3 text-xs ${
        activationState.expired || linkUsed
          ? "border-[var(--state-error)]/40 bg-[var(--alert-error-bg)] text-[var(--state-error)]"
          : "border-[var(--color-primary)]/30 bg-[var(--color-primary-soft)] text-[var(--text-body)]"
      }`}
    >
      {activationState.expired ? (
        <p>
          El enlace temporal para{" "}
          <strong className="font-mono">{activationState.client}</strong>{" "}
          expiró. Solicita un reenvío al equipo de Coordinadora.
        </p>
      ) : linkUsed ? (
        <p>
          Este enlace de activación ya fue utilizado y se encuentra
          inhabilitado. Solicita uno nuevo al administrador.
        </p>
      ) : validatingLink ? (
        <p>Verificando enlace de activación...</p>
      ) : (
        <p>
          Enlace de activación listo para{" "}
          <strong className="font-mono">{activationState.client}</strong>
          {activationState.expiresLabel
            ? ` (vigente hasta ${activationState.expiresLabel})`
            : ""}
          .
        </p>
      )}
    </div>

    {!activationState.expired && linkUsed ? (
      <div className="mt-5">
        <button
          type="button"
          onClick={onGoToLogin}
          className="w-full cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-4 py-2.5 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
        >
          Ir al inicio de sesión de clientes
        </button>
      </div>
    ) : !activationState.expired && validatingLink ? (
      <div className="mt-6 space-y-3" aria-busy="true">
        <Skeleton className="h-10 w-full rounded-[var(--radius-2)]" />
        <Skeleton className="h-10 w-full rounded-[var(--radius-2)]" />
        <Skeleton className="h-10 w-full rounded-full" />
      </div>
    ) : !activationState.expired ? (
      <form onSubmit={(e) => void onSubmit(e)} className="mt-6 space-y-4">
        <div>
          <PasswordField
            id="new-client-password"
            label="Nueva contraseña"
            toggleFieldLabel="nueva contraseña"
            value={password}
            onChange={onPasswordChange}
            minLength={PASSWORD_MIN_LENGTH}
            placeholder="Crea una contraseña segura"
          />
          <PasswordChecklist checks={passwordChecks} />
        </div>

        <div>
          <PasswordField
            id="confirm-client-password"
            label="Confirmar contraseña"
            toggleFieldLabel="confirmación de contraseña"
            value={confirmPassword}
            onChange={onConfirmPasswordChange}
            minLength={PASSWORD_MIN_LENGTH}
            placeholder="Repite la contraseña"
          />
          {confirmPassword.length > 0 ? (
            <p
              className={`mt-1 text-[11px] font-medium ${
                password === confirmPassword
                  ? "text-[var(--state-success)]"
                  : "text-[var(--state-error)]"
              }`}
            >
              {password === confirmPassword
                ? "Las contraseñas coinciden."
                : "Las contraseñas aún no coinciden."}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full cursor-pointer rounded-[var(--radius-pill)] bg-[var(--color-action)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--color-action-contrast)] shadow-sm transition hover:bg-[var(--color-action-hover)] disabled:opacity-50"
        >
          {loading ? "Activando…" : "Activar cuenta y entrar"}
        </button>
      </form>
    ) : null}
  </>
);
