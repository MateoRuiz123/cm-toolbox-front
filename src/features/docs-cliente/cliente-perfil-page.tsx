import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { esAuthBypassActivo } from "@/shared/auth/auth-bypass";
import { Skeleton, SkeletonRegion } from "@/shared/ui/skeleton";
import { SmoothTitleAccent } from "@/shared/ui/smoothui";
import {
  DocsApiError,
  fetchClienteProfile,
  updateClienteProfile,
} from "../docs/api/docs-api";
import type { DocsClient, DocsClientStatus } from "../docs/api/types";
import { resetPasswordCliente } from "./auth/cliente-session";
import { useClienteProfile } from "./cliente-profile-context";

type ClientePerfilPageProps = {
  readonly onUnauthorized?: () => void;
};

const STATUS_LABELS: Readonly<Record<DocsClientStatus, string>> = {
  active: "Activo",
  disabled: "Deshabilitado",
  pending: "Pendiente",
};

const STATUS_BADGE_CLASSES: Readonly<Record<DocsClientStatus, string>> = {
  active:
    "bg-[color-mix(in_srgb,var(--state-success)_16%,transparent)] text-[var(--state-success)]",
  disabled: "bg-[var(--alert-error-bg)] text-[var(--state-error)]",
  pending:
    "bg-[color-mix(in_srgb,var(--state-warning)_18%,transparent)] text-[var(--state-warning)]",
};

export const ClientePerfilPage = ({
  onUnauthorized,
}: ClientePerfilPageProps) => {
  const profileCtx = useClienteProfile();
  const [standaloneProfile, setStandaloneProfile] = useState<DocsClient | null>(
    null,
  );
  const [standaloneLoading, setStandaloneLoading] = useState(!profileCtx);
  const [standaloneError, setStandaloneError] = useState<string | null>(null);

  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingEmailChange, setConfirmingEmailChange] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (profileCtx) return;
    const controller = new AbortController();
    void fetchClienteProfile(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setStandaloneProfile(data);
        setStandaloneLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DocsApiError && err.status === 401) {
          onUnauthorized?.();
          return;
        }
        setStandaloneError(
          err instanceof DocsApiError
            ? err.message
            : "No pudimos cargar tu perfil.",
        );
        setStandaloneLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [onUnauthorized, profileCtx]);

  const profile = profileCtx ? profileCtx.profile : standaloneProfile;
  const loading = profileCtx ? profileCtx.loading : standaloneLoading;
  const loadError = profileCtx ? profileCtx.error : standaloneError;

  const name = draftName ?? profile?.name ?? "";
  const email = draftEmail ?? profile?.email ?? "";
  const trimmedName = name.trim();
  const trimmedEmail = email.trim();

  const isDirty = Boolean(
    profile && (trimmedName !== profile.name || trimmedEmail !== profile.email),
  );
  const emailChanged = Boolean(profile && trimmedEmail !== profile.email);

  const persistProfile = async () => {
    if (!trimmedName || !trimmedEmail) {
      setFormError("Nombre y correo son obligatorios.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const updated = await updateClienteProfile({
        name: trimmedName,
        email: trimmedEmail,
      });
      if (profileCtx) {
        profileCtx.setProfile(updated);
      } else {
        setStandaloneProfile(updated);
      }
      setDraftName(null);
      setDraftEmail(null);
      setConfirmingEmailChange(false);
      setSuccess("Perfil actualizado.");
    } catch (err) {
      if (err instanceof DocsApiError && err.status === 401) {
        onUnauthorized?.();
        return;
      }
      setFormError(
        err instanceof DocsApiError
          ? err.message
          : "No pudimos guardar los cambios del perfil.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccess(null);
    if (!isDirty) return;

    if (!trimmedName || !trimmedEmail) {
      setFormError("Nombre y correo son obligatorios.");
      return;
    }

    if (emailChanged && !confirmingEmailChange) {
      setConfirmingEmailChange(true);
      return;
    }

    await persistProfile();
  };

  const handleDiscard = () => {
    setDraftName(null);
    setDraftEmail(null);
    setConfirmingEmailChange(false);
    setFormError(null);
    setSuccess(null);
  };

  if (loading) {
    return (
      <SkeletonRegion
        label="Cargando perfil…"
        className="mx-auto w-full max-w-xl space-y-4 px-4 py-10"
      >
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-11 w-full rounded-[var(--radius-2)]" />
        <Skeleton className="h-11 w-full rounded-[var(--radius-2)]" />
        <Skeleton className="h-10 w-32 rounded-full" />
      </SkeletonRegion>
    );
  }

  const displayError = formError ?? loadError;

  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:px-6">
      <SmoothTitleAccent
        as="h1"
        className="text-xl font-bold text-[var(--text-body)] sm:text-2xl"
        accessibleTitle="Mi perfil"
        before="Mi "
        accent="perfil"
        amplitude={3}
      />
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Actualiza el nombre y el correo asociados a tu acceso de documentación.
      </p>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-8 space-y-4 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-6"
        style={{ boxShadow: "var(--shadow-1)" }}
        aria-labelledby="perfil-heading"
      >
        <h2 id="perfil-heading" className="sr-only">
          Datos del perfil
        </h2>

        <div>
          <label
            htmlFor="perfil-id"
            className="block text-xs font-semibold text-[var(--text-body)]"
          >
            Identificador (NIT)
          </label>
          <input
            id="perfil-id"
            type="text"
            readOnly
            value={profile?.id ?? ""}
            className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-sm text-[var(--text-muted)]"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[var(--text-body)]">
            Estado
          </span>
          <div className="mt-1.5">
            {profile ? (
              <span
                className={`inline-flex items-center rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE_CLASSES[profile.status]}`}
              >
                {STATUS_LABELS[profile.status]}
              </span>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">—</span>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="perfil-name"
            className="block text-xs font-semibold text-[var(--text-body)]"
          >
            Nombre
          </label>
          <input
            id="perfil-name"
            type="text"
            required
            value={name}
            onChange={(e) => {
              setDraftName(e.target.value);
              setSuccess(null);
            }}
            className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-3 py-2 text-sm text-[var(--text-body)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          />
        </div>

        <div>
          <label
            htmlFor="perfil-email"
            className="block text-xs font-semibold text-[var(--text-body)]"
          >
            Correo
          </label>
          <input
            id="perfil-email"
            type="email"
            required
            value={email}
            onChange={(e) => {
              setDraftEmail(e.target.value);
              setConfirmingEmailChange(false);
              setSuccess(null);
            }}
            className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-3 py-2 text-sm text-[var(--text-body)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          />
          {emailChanged ? (
            <p className="mt-1.5 text-xs font-medium text-[var(--state-warning)]">
              Este correo se usa para contacto y acceso. Se te pedirá confirmar
              el cambio.
            </p>
          ) : null}
        </div>

        {confirmingEmailChange && emailChanged && profile ? (
          <div
            role="region"
            aria-label="Confirmar cambio de correo"
            className="rounded-[var(--radius-2)] border border-[var(--state-warning)]/40 bg-[var(--surface-sunken)] p-3.5 text-xs"
          >
            <p className="font-semibold text-[var(--text-body)]">
              Confirma el cambio de correo
            </p>
            <p className="mt-1 text-[var(--text-muted)]">
              Pasará de{" "}
              <code className="font-mono text-[var(--text-body)]">
                {profile.email}
              </code>{" "}
              a{" "}
              <code className="font-mono text-[var(--text-body)]">
                {trimmedEmail}
              </code>
              .
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void persistProfile()}
                className="cursor-pointer rounded-[var(--radius-pill)] bg-[var(--color-action)] px-3.5 py-1.5 text-xs font-bold text-[var(--color-action-contrast)] transition hover:bg-[var(--color-action-hover)] disabled:opacity-50"
              >
                {saving ? "Guardando…" : "Confirmar cambio de correo"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmingEmailChange(false)}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : null}

        {displayError ? (
          <p className="text-sm text-[var(--state-error)]" role="alert">
            {displayError}
          </p>
        ) : null}
        {success ? (
          <p className="text-sm text-[var(--state-success)]" role="status">
            {success}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={!isDirty || saving}
            className="cursor-pointer rounded-[var(--radius-pill)] bg-[var(--color-action)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--color-action-contrast)] transition hover:bg-[var(--color-action-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
          <button
            type="button"
            disabled={!isDirty || saving}
            onClick={handleDiscard}
            className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Descartar
          </button>
          <Link
            to="/cliente/docs"
            className="text-sm text-[var(--color-primary)] hover:underline sm:ml-auto"
          >
            Volver a documentación
          </Link>
        </div>
      </form>

      {!esAuthBypassActivo() ? (
        <div className="mt-6">
          <button
            type="button"
            className="cursor-pointer text-sm text-[var(--color-primary)] hover:underline"
            onClick={() => {
              void resetPasswordCliente().catch(() => {
                setFormError(
                  "No pudimos abrir el restablecimiento de contraseña.",
                );
              });
            }}
          >
            Restablecer contraseña
          </button>
        </div>
      ) : null}
    </div>
  );
};
