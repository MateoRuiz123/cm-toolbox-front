import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { useAccess } from "@/shared/auth/access-context";
import { useCopyToClipboard } from "@/shared/lib/use-copy-to-clipboard";
import { SmoothTitleAccent } from "@/shared/ui/smoothui";
import {
  DocsApiError,
  fetchAdminClients,
  resendClientActivation,
  updateAdminClientStatus,
} from "../api/docs-api";
import type { DocsClient, DocsClientStatus } from "../api/types";
import { ClientForm } from "./client-form";
import { Skeleton, SkeletonRegion } from "@/shared/ui/skeleton";

const PAGE_SIZE = 25;

const STATUS_LABEL: Record<DocsClientStatus, string> = {
  pending: "Pendiente",
  active: "Activo",
  disabled: "Deshabilitado",
};

const STATUS_BADGE: Record<DocsClientStatus, string> = {
  pending:
    "bg-[color-mix(in_srgb,var(--state-warning)_16%,transparent)] text-[var(--state-warning)]",
  active:
    "bg-[color-mix(in_srgb,var(--state-success)_16%,transparent)] text-[var(--state-success)]",
  disabled:
    "bg-[color-mix(in_srgb,var(--state-error)_16%,transparent)] text-[var(--state-error)]",
};

const extractExpiresAtLabel = (url: string | null): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const expiresAt = parsed.searchParams.get("expires_at");
    if (!expiresAt) return null;
    const d = new Date(expiresAt);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleString("es-CO");
  } catch {
    return null;
  }
};

type ClientStatusFilter = "all" | DocsClientStatus;

const ConfirmDisableClientModal = ({
  client,
  submitting,
  onCancel,
  onConfirm,
}: {
  readonly client: DocsClient;
  readonly submitting: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) => {
  const dialogRef = useRef<HTMLElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!submitting) onCancel();
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    globalThis.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      globalThis.removeEventListener("keydown", handleKeyDown);
    };
  }, [onCancel, submitting]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="disable-client-modal-title"
      aria-describedby="disable-client-modal-desc"
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 animate-modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target && !submitting) {
          onCancel();
        }
      }}
    >
      <section
        ref={dialogRef}
        style={{ boxShadow: "var(--shadow-24)" }}
        className="surface w-full max-w-md rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)] p-6 animate-modal-dialog"
      >
        <h2
          id="disable-client-modal-title"
          className="text-base font-bold text-[var(--text-body)]"
        >
          {`¿Deshabilitar a ${client.name}?`}
        </h2>
        <p
          id="disable-client-modal-desc"
          className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]"
        >
          Perderá el acceso a la documentación al instante. Podrás habilitarlo de nuevo.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-1.5 text-xs font-semibold text-[var(--text-body)] hover:bg-[var(--surface-sunken)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--state-error)] bg-[var(--alert-error-bg)] px-4 py-1.5 text-xs font-bold text-[var(--state-error)] transition hover:bg-[var(--state-error)] hover:text-[var(--color-primary-contrast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] disabled:opacity-50"
          >
            {submitting ? "Deshabilitando…" : "Deshabilitar cliente"}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
};

export const ClientsPage = () => {
  const { isSuperAdmin, canPerformAction } = useAccess();
  const canManage = isSuperAdmin || canPerformAction("docs", "manage");

  const [clients, setClients] = useState<DocsClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ClientStatusFilter>("all");
  const [page, setPage] = useState(1);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [emailStatusNote, setEmailStatusNote] = useState<string | null>(null);
  const [activationUrl, setActivationUrl] = useState<string | null>(null);
  const [pendingDisableClient, setPendingDisableClient] =
    useState<DocsClient | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    copied,
    failed: copyFailed,
    copy: copyActivationUrl,
    reset: resetCopy,
  } = useCopyToClipboard();

  useEffect(() => {
    return () => {
      resetCopy();
      setActivationUrl(null);
      setStatusMessage(null);
      setEmailStatusNote(null);
    };
  }, [resetCopy]);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminClients();
      setClients(list);
    } catch (err) {
      setError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible cargar los clientes.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canManage) {
      void loadClients();
    }
  }, [canManage, loadClients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [clients, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const paginatedClients = useMemo(
    () => filteredClients.slice(startIdx, startIdx + PAGE_SIZE),
    [filteredClients, startIdx],
  );

  const expiresAtLabel = useMemo(
    () => extractExpiresAtLabel(activationUrl),
    [activationUrl],
  );

  if (!canManage) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <p className="text-sm text-[var(--text-body)]" role="alert">
          No tienes permisos para administrar clientes.
        </p>
      </div>
    );
  }

  const clearActivationBanner = () => {
    setStatusMessage(null);
    setEmailStatusNote(null);
    setActivationUrl(null);
    resetCopy();
  };

  const handleCreated = (created: DocsClient) => {
    setStatusMessage(
      "Se envió el enlace para que el cliente cree su contraseña.",
    );
    setEmailStatusNote(
      created.emailSent === true
        ? `Correo institucional enviado vía SendGrid a ${created.email}.`
        : created.emailSent === false
          ? `No se pudo enviar automáticamente al correo ${created.email}; comparte el enlace manual abajo.`
          : null,
    );
    setActivationUrl(created.activationUrl ?? null);
    resetCopy();
    void loadClients();
  };

  const handleResend = async (client: DocsClient) => {
    setError(null);
    clearActivationBanner();
    try {
      const res = await resendClientActivation(client.id);
      setStatusMessage(
        "Se envió el enlace para que el cliente cree su contraseña.",
      );
      setEmailStatusNote(
        res.emailSent
          ? `Correo reenviado a ${client.email}.`
          : `No se pudo enviar automáticamente al correo ${client.email}; comparte el enlace manual abajo.`,
      );
      setActivationUrl(res.activationUrl ?? null);
      void loadClients();
    } catch (err) {
      setError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible reenviar el enlace de activación.",
      );
    }
  };

  const applyClientStatus = async (
    client: DocsClient,
    nextStatus: "active" | "disabled",
  ) => {
    setError(null);
    setUpdatingStatus(true);
    try {
      await updateAdminClientStatus(client.id, nextStatus);
      setPendingDisableClient(null);
      await loadClients();
    } catch (err) {
      setError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible cambiar el estado del cliente.",
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleToggleStatus = (client: DocsClient) => {
    if (client.status !== "disabled") {
      setPendingDisableClient(client);
      return;
    }
    void applyClientStatus(client, "active");
  };

  const handleCopyUrl = async () => {
    if (!activationUrl) return;
    await copyActivationUrl(activationUrl);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center gap-4 text-sm">
        <Link
          to="/docs"
          className="font-medium text-[var(--color-primary)] hover:underline"
        >
          Catálogo
        </Link>
        <span className="text-[var(--text-muted)]">/</span>
        <Link
          to="/docs/admin"
          className="font-medium text-[var(--color-primary)] hover:underline"
        >
          Administrar
        </Link>
      </div>

      <header className="mb-6">
        <SmoothTitleAccent
          as="h1"
          className="text-2xl font-bold text-[var(--text-body)]"
          accessibleTitle="Clientes de documentación"
          before="Clientes de "
          accent="documentación"
          amplitude={3}
        />
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Crea cuentas de cliente por NIT y gestiona el envío del enlace de
          activación de contraseña.
        </p>
      </header>

      <ClientForm onCreated={handleCreated} onSubmitting={clearActivationBanner} />

      {statusMessage ? (
        <div
          className="mt-6 rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-sunken)] p-4"
          role="status"
        >
          <p className="text-sm font-medium text-[var(--text-body)]">
            {statusMessage}
          </p>
          {emailStatusNote ? (
            <p className="mt-1 text-xs font-medium text-[var(--color-primary)]">
              {emailStatusNote}
            </p>
          ) : null}
          {activationUrl ? (
            <div className="mt-3">
              <p className="text-xs text-[var(--text-muted)]">
                Enlace temporal de activación{expiresAtLabel ? ` (vigente hasta ${expiresAtLabel})` : ""}:
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="break-all rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-body)]">
                  {activationUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="cursor-pointer rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-body)] hover:border-[var(--color-primary)]"
                >
                  {copied
                    ? "Copiado"
                    : copyFailed
                      ? "No se pudo copiar"
                      : "Copiar enlace"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p
          className="mt-6 rounded-[var(--radius-1)] bg-[var(--alert-error-bg)] px-3 py-2 text-sm text-[var(--state-error)]"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <section className="mt-8" aria-labelledby="clients-list-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2
            id="clients-list-heading"
            className="text-base font-bold text-[var(--text-body)]"
          >
            Clientes registrados ({clients.length})
          </h2>

          {clients.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por NIT, nombre o correo..."
                aria-label="Buscar clientes"
                className="w-full rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-1.5 text-xs text-[var(--text-body)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] sm:w-64"
              />
              <div
                className="flex flex-wrap gap-1"
                role="group"
                aria-label="Filtrar por estado"
              >
                {(
                  [
                    ["all", "Todos"],
                    ["active", "Activos"],
                    ["pending", "Pendientes"],
                    ["disabled", "Deshabilitados"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(value);
                      setPage(1);
                    }}
                    className={`cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-1 text-[11px] font-semibold transition ${
                      statusFilter === value
                        ? "bg-[var(--color-primary)] text-[var(--color-primary-contrast)]"
                        : "border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:border-[var(--color-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {loading ? (
          <SkeletonRegion label="Cargando clientes…" className="space-y-2.5">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                aria-hidden="true"
                className="flex items-center gap-4 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-4"
              >
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-52" />
                  <Skeleton className="h-3 w-36" />
                </div>
                <Skeleton className="h-7 w-20 rounded-full" />
              </div>
            ))}
          </SkeletonRegion>
        ) : clients.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            Aún no hay clientes registrados.
          </p>
        ) : filteredClients.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No se encontraron clientes con ese criterio.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-default)] bg-[var(--surface-sunken)] text-xs uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3">NIT</th>
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Correo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {paginatedClients.map((client) => (
                  <tr key={client.id}>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-body)]">
                      {client.id}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text-body)]">
                      {client.name}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {client.email}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[client.status]}`}
                      >
                        {STATUS_LABEL[client.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void handleResend(client)}
                          className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] px-3 py-1 text-xs font-medium text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
                        >
                          Reenviar link de activación
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(client)}
                          className={
                            client.status === "disabled"
                              ? "cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] px-3 py-1 text-xs font-medium text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
                              : "cursor-pointer rounded-[var(--radius-pill)] border border-[var(--state-error)]/60 px-3 py-1 text-xs font-medium text-[var(--state-error)] transition hover:bg-[var(--state-error)] hover:text-white"
                          }
                        >
                          {client.status === "disabled"
                            ? "Habilitar"
                            : "Deshabilitar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredClients.length > PAGE_SIZE ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>
                {`Mostrando ${startIdx + 1}–${Math.min(startIdx + PAGE_SIZE, filteredClients.length)} de ${filteredClients.length}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 font-semibold text-[var(--text-body)] hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Anterior
                </button>
                <span>{`Página ${currentPage} de ${totalPages}`}</span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setPage((prev) => Math.min(totalPages, prev + 1))
                  }
                  className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 font-semibold text-[var(--text-body)] hover:border-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Siguiente
                </button>
              </div>
            </div>
          ) : null}
          </>
        )}
      </section>

      {pendingDisableClient ? (
        <ConfirmDisableClientModal
          client={pendingDisableClient}
          submitting={updatingStatus}
          onCancel={() => setPendingDisableClient(null)}
          onConfirm={() => void applyClientStatus(pendingDisableClient, "disabled")}
        />
      ) : null}
    </div>
  );
};
