import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { esAuthBypassActivo } from "@/shared/auth/auth-bypass";
import { useTransitionNavigate } from "@/shared/lib/use-transition-navigate";
import { Skeleton, SkeletonRegion } from "@/shared/ui/skeleton";
import { SmoothTitleAccent } from "@/shared/ui/smoothui";
import { sanitizeClienteReturnTo } from "./auth/cliente-return-to";
import {
  ensureClienteSession,
  loginCliente,
  resetPasswordCliente,
} from "./auth/cliente-session";
import { ClienteShell } from "./cliente-shell";
import { ActivationForm } from "./login/activation-form";
import { LoginForm } from "./login/login-form";
import { useActivationFlow } from "./login/use-activation-flow";

/** Orquestador de acceso clientes (OIDC sin Google + activación de enlace único). */
export const ClienteLoginPage = () => {
  const navigate = useTransitionNavigate();
  const [searchParams] = useSearchParams();
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [devClientId, setDevClientId] = useState("demo");

  const returnTo = useMemo(
    () => sanitizeClienteReturnTo(searchParams.get("returnTo")),
    [searchParams],
  );
  const sessionExpired = searchParams.get("reason") === "expired";

  const activation = useActivationFlow({
    searchParams,
    returnTo,
    onActivated: (destination) => navigate(destination, { replace: true }),
  });
  const { activationState, validatingLink, linkUsed } = activation;

  useEffect(() => {
    if (activationState) return;
    let cancelled = false;
    void ensureClienteSession().then((status) => {
      if (cancelled) return;
      if (status === "authenticated") {
        navigate(returnTo, { replace: true });
        return;
      }
      if (status === "error") {
        setLoginError("No pudimos verificar tu acceso. Intenta de nuevo.");
      }
      setChecking(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activationState, navigate, returnTo]);

  const handleLogin = async () => {
    setLoginError(null);
    setLoginLoading(true);
    try {
      await loginCliente(
        esAuthBypassActivo() ? devClientId.trim() || "demo" : undefined,
        returnTo,
      );
      navigate(returnTo, { replace: true });
    } catch {
      setLoginError("No pudimos iniciar sesión. Revisa usuario y contraseña.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleResetPassword = async () => {
    try {
      await resetPasswordCliente();
    } catch {
      setLoginError("No pudimos abrir el restablecimiento de contraseña.");
    }
  };

  if (checking && !activationState) {
    return (
      <ClienteShell>
        <SkeletonRegion label="Cargando…" className="mx-auto w-full max-w-sm space-y-4 px-4 py-16">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-11 w-full rounded-[var(--radius-2)]" />
          <Skeleton className="h-11 w-full rounded-[var(--radius-2)]" />
          <Skeleton className="h-10 w-full rounded-full" />
        </SkeletonRegion>
      </ClienteShell>
    );
  }

  const errorMessage = activation.error ?? loginError;

  return (
    <ClienteShell>
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
        <div
          style={{ boxShadow: "var(--shadow-panel)" }}
          className="surface w-full max-w-md rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-8"
        >
          <div className="mb-5 flex items-center justify-between gap-3 border-b border-[var(--border-default)] pb-5">
            <img src="/logo-coordinadora.png" alt="Logotipo de Coordinadora Mercantil" className="h-6 w-auto object-contain dark:brightness-0 dark:invert" />
            <span className="rounded-[var(--radius-pill)] bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
              Portal de Integraciones
            </span>
          </div>
          <SmoothTitleAccent as="h1" className="text-2xl font-bold text-[var(--text-body)]" accessibleTitle="Documentación para clientes" before="Documentación para " accent="clientes" amplitude={3} />
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Ingresa con las credenciales asignadas a tu organización.
          </p>
          {sessionExpired && !activationState ? (
            <div role="status" className="mt-5 rounded-[var(--radius-2)] border border-[var(--state-warning)]/40 bg-[var(--surface-sunken)] p-3 text-xs text-[var(--text-body)]">
              <p className="font-bold">Tu sesión venció</p>
              <p className="mt-1 text-[var(--text-muted)]">
                Vuelve a iniciar sesión para continuar en <code className="font-mono text-[var(--text-body)]">{returnTo}</code>.
              </p>
            </div>
          ) : null}
          {activationState ? (
            <ActivationForm
              activationState={activationState}
              validatingLink={validatingLink}
              linkUsed={linkUsed}
              password={activation.password}
              onPasswordChange={activation.setPassword}
              confirmPassword={activation.confirmPassword}
              onConfirmPasswordChange={activation.setConfirmPassword}
              passwordChecks={activation.passwordChecks}
              loading={activation.loading}
              onSubmit={activation.handleActivate}
              onGoToLogin={() => navigate("/cliente/login", { replace: true })}
            />
          ) : null}
          {!activationState || activationState.expired ? (
            <LoginForm devClientId={devClientId} onDevClientIdChange={setDevClientId} disabled={activationState?.expired === true} loading={loginLoading} onLogin={handleLogin} onResetPassword={handleResetPassword} />
          ) : null}
          {errorMessage ? <p className="mt-4 text-sm text-[var(--state-error)]" role="alert">{errorMessage}</p> : null}
        </div>
      </div>
    </ClienteShell>
  );
};
