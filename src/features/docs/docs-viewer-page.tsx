import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { useTransitionNavigate } from "@/shared/lib/use-transition-navigate";
import { Skeleton, SkeletonRegion, SkeletonText } from "@/shared/ui/skeleton";
import { TransitionLink } from "@/shared/ui/transition-link";
import { EditApiForm } from "./admin/edit-api-form";
import { PublishSpecForm } from "./admin/publish-spec-form";
import {
  deleteAdminApi,
  DocsApiError,
  fetchApiVersions,
  fetchOpenApi,
  restoreApiVersion,
} from "./api/docs-api";
import type { DocsSpecVersion } from "./api/types";
import { DocsEmptyState } from "./empty-state";
import {
  downloadOpenApiJson,
  downloadOpenApiMarkdown,
  downloadOpenApiYaml,
  downloadPostmanCollection,
} from "./export-openapi-docs";
import { ExportPdfModal } from "./export-pdf-modal";
import { OpenApiChangelogPanel } from "./openapi-changelog-panel";
import { OpenApiViewer } from "./openapi-viewer";

const API_ID_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type ManageTab = "config" | "publish" | "versions";

type ManageApiModalProps = {
  readonly apiId: string;
  readonly basePath: string;
  readonly canManage: boolean;
  readonly showPublish: boolean;
  readonly onClose: () => void;
  readonly onPublished: (version: string) => void;
};

const ManageApiModal = ({
  apiId,
  basePath,
  canManage,
  showPublish,
  onClose,
  onPublished,
}: ManageApiModalProps) => {
  const navigate = useTransitionNavigate();
  const initialTab: ManageTab = canManage
    ? "config"
    : showPublish
      ? "publish"
      : "versions";
  const [tab, setTab] = useState<ManageTab>(initialTab);
  const [versions, setVersions] = useState<readonly DocsSpecVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [restoringVersion, setRestoringVersion] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadVersions = useCallback(async () => {
    setLoadingVersions(true);
    setActionError(null);
    try {
      const list = await fetchApiVersions(apiId);
      setVersions(list);
    } catch (err) {
      setActionError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible cargar el historial de versiones.",
      );
    } finally {
      setLoadingVersions(false);
    }
  }, [apiId]);

  useEffect(() => {
    if (tab === "versions") {
      void loadVersions();
    }
  }, [tab, loadVersions]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    globalThis.addEventListener("keydown", onKeyDown);
    return () => globalThis.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleRestore = async (version: string) => {
    setRestoringVersion(version);
    setActionError(null);
    try {
      const res = await restoreApiVersion(apiId, version);
      onPublished(res.version);
      await loadVersions();
    } catch (err) {
      setActionError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible restaurar la versión seleccionada.",
      );
    } finally {
      setRestoringVersion(null);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setActionError(null);
    try {
      await deleteAdminApi(apiId);
      onClose();
      navigate(basePath, { replace: true });
    } catch (err) {
      setActionError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible eliminar la documentación.",
      );
      setDeleting(false);
    }
  };

  const tabButton = (id: ManageTab, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => {
        setActionError(null);
        setTab(id);
      }}
      className={`cursor-pointer rounded-[var(--radius-pill)] px-3.5 py-1.5 text-xs font-semibold transition ${
        tab === id
          ? "bg-[var(--color-primary)] text-[var(--color-primary-contrast)]"
          : "border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-body)] hover:border-[var(--color-primary)]"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-api-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 animate-modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <section
        style={{ boxShadow: "var(--shadow-24)" }}
        className="surface flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)] animate-modal-dialog"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[var(--border-default)] bg-[var(--surface-sunken)] px-5 py-3.5">
          <div>
            <h2
              id="manage-api-title"
              className="text-sm font-bold uppercase tracking-wider text-[var(--text-body)]"
            >
              Gestionar documentación
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
              {apiId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestión de documentación"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-[var(--radius-1)] text-[var(--text-muted)] transition-colors hover:bg-[var(--border-default)]/30 hover:text-[var(--text-body)]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-4"
              fill="none"
              stroke="currentColor"
            >
              <path
                d="M18 6 6 18M6 6l12 12"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </header>

        <div className="flex flex-wrap gap-2 border-b border-[var(--border-default)] bg-[var(--surface-bar)] px-5 py-3">
          {canManage ? tabButton("config", "Configuración y audiencias") : null}
          {showPublish ? tabButton("publish", "Publicar versión") : null}
          {canManage || showPublish
            ? tabButton("versions", "Historial de versiones")
            : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {actionError ? (
            <p
              className="mb-4 rounded-[var(--radius-1)] bg-[var(--alert-error-bg)] px-3 py-2 text-sm text-[var(--state-error)]"
              role="alert"
            >
              {actionError}
            </p>
          ) : null}

          {tab === "config" && canManage ? (
            <div className="space-y-6">
              <EditApiForm apiId={apiId} />

              <section className="rounded-[var(--radius-3)] border border-[var(--state-error)]/30 bg-[var(--alert-error-bg)] p-4">
                <h3 className="text-sm font-bold text-[var(--state-error)]">
                  Zona de riesgo
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Elimina permanentemente esta documentación y todas sus
                  versiones publicadas.
                </p>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="mt-3 cursor-pointer rounded-[var(--radius-pill)] border border-[var(--state-error)]/40 bg-[var(--surface-card)] px-4 py-1.5 text-xs font-bold text-[var(--state-error)] transition hover:bg-[var(--state-error)] hover:text-white"
                  >
                    Eliminar documentación
                  </button>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDelete()}
                      className="cursor-pointer rounded-[var(--radius-pill)] bg-[var(--state-error)] px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {deleting ? "Eliminando…" : "Confirmar eliminación"}
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmDelete(false)}
                      className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-1.5 text-xs font-semibold text-[var(--text-body)]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {tab === "publish" && showPublish ? (
            <PublishSpecForm
              apiId={apiId}
              onPublished={(version) => {
                onPublished(version);
              }}
            />
          ) : null}

          {tab === "versions" ? (
            <div className="space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                Versiones publicadas recientemente. Puedes restaurar una versión
                anterior en un clic.
              </p>
              {loadingVersions ? (
                <SkeletonRegion label="Cargando versiones…" className="space-y-2">
                  {[0, 1, 2].map((row) => (
                    <Skeleton
                      key={row}
                      className="h-12 w-full rounded-[var(--radius-2)]"
                    />
                  ))}
                </SkeletonRegion>
              ) : versions.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Aún no hay versiones registradas en el historial.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-default)] rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)]">
                  {versions.map((v, idx) => (
                    <li
                      key={`${v.version}-${v.updatedAt}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[var(--text-body)]">
                            v{v.version}
                          </span>
                          {idx === 0 ? (
                            <span className="rounded-[var(--radius-pill)] bg-[color-mix(in_srgb,var(--state-success)_16%,transparent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--state-success)]">
                              Reciente
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {new Date(v.updatedAt).toLocaleString("es-CO")}
                          {v.updatedBy ? ` · ${v.updatedBy}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={restoringVersion === v.version}
                        onClick={() => void handleRestore(v.version)}
                        className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)] disabled:opacity-50"
                      >
                        {restoringVersion === v.version
                          ? "Restaurando…"
                          : "Restaurar"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
};

type DocsViewerPageProps = {
  readonly basePath?: string;
  readonly showPublish?: boolean;
  readonly canManage?: boolean;
  /** F-F / C-G: 401 → relogin de la puerta activa (interno o /cliente). */
  readonly onUnauthorized?: () => void;
};

export const DocsViewerPage = ({
  basePath = "/docs",
  showPublish = true,
  canManage = false,
  onUnauthorized,
}: DocsViewerPageProps) => {
  const { apiId = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedVersion = searchParams.get("v")?.trim() || undefined;
  const validId = API_ID_SLUG.test(apiId);

  const [doc, setDoc] = useState<unknown>(null);
  const [versions, setVersions] = useState<readonly DocsSpecVersion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [versionHint, setVersionHint] = useState<string | null>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const [showVersionsMenu, setShowVersionsMenu] = useState(false);
  const [showDownloadsMenu, setShowDownloadsMenu] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);

  const versionsMenuRef = useRef<HTMLDivElement>(null);
  const downloadsMenuRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!validId) {
      setError("No se encontró la documentación solicitada.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const openapi = await fetchOpenApi(apiId, { version: requestedVersion });
      setDoc(openapi);
    } catch (e) {
      if (e instanceof DocsApiError && e.status === 401 && onUnauthorized) {
        onUnauthorized();
        return;
      }
      setDoc(null);
      setError(
        e instanceof DocsApiError
          ? e.message
          : "No pudimos cargar la documentación. Intenta de nuevo.",
      );
    } finally {
      setLoading(false);
    }
  }, [apiId, onUnauthorized, requestedVersion, validId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    void fetchApiVersions(apiId, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setVersions(list);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setVersions([]);
        }
      });
    return () => {
      controller.abort();
    };
  }, [apiId, validId]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        versionsMenuRef.current &&
        target &&
        !versionsMenuRef.current.contains(target)
      ) {
        setShowVersionsMenu(false);
      }
      if (
        downloadsMenuRef.current &&
        target &&
        !downloadsMenuRef.current.contains(target)
      ) {
        setShowDownloadsMenu(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowVersionsMenu(false);
        setShowDownloadsMenu(false);
      }
    };
    globalThis.addEventListener("mousedown", handleOutsideClick);
    globalThis.addEventListener("keydown", handleEscape);
    return () => {
      globalThis.removeEventListener("mousedown", handleOutsideClick);
      globalThis.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const canAdministerApi = canManage || showPublish;
  const specVersionFromDoc =
    doc &&
    typeof doc === "object" &&
    "info" in doc &&
    typeof (doc as { info?: { version?: unknown } }).info?.version === "string"
      ? (doc as { info: { version: string } }).info.version
      : "";
  const activeVersionLabel =
    requestedVersion ?? versions[0]?.version ?? specVersionFromDoc;

  const handleSelectVersion = (version: string, isLatest: boolean) => {
    setShowVersionsMenu(false);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (isLatest) {
        next.delete("v");
      } else {
        next.set("v", version);
      }
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <TransitionLink
          to={basePath}
          className="text-sm font-medium text-[var(--color-primary)] hover:underline"
        >
          Volver al catálogo
        </TransitionLink>

        {!loading && !error && doc ? (
          <div className="flex flex-wrap items-center gap-2">
            {versions.length > 0 ? (
              <div ref={versionsMenuRef} className="relative">
                <button
                  type="button"
                  aria-expanded={showVersionsMenu}
                  aria-haspopup="menu"
                  onClick={() => setShowVersionsMenu((prev) => !prev)}
                  className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
                >
                  {activeVersionLabel
                    ? `Versión ${activeVersionLabel} ▾`
                    : "Versiones ▾"}
                </button>
                {showVersionsMenu ? (
                  <div
                    role="menu"
                    aria-label="Seleccionar versión"
                    style={{ boxShadow: "var(--shadow-panel)" }}
                    className="absolute right-0 z-30 mt-2 w-64 rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2"
                  >
                    <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Versiones
                    </p>
                    <div className="mt-1 space-y-1">
                      {versions.map((v, idx) => {
                        const selected = v.version === activeVersionLabel;
                        return (
                          <button
                            key={v.version}
                            type="button"
                            role="menuitem"
                            onClick={() => handleSelectVersion(v.version, idx === 0)}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-[var(--radius-1)] px-2.5 py-1.5 text-left text-xs transition ${
                              selected
                                ? "bg-[var(--color-primary-soft)] font-bold text-[var(--color-primary)]"
                                : "text-[var(--text-body)] hover:bg-[var(--surface-sunken)]"
                            }`}
                          >
                            <span className="font-mono">{v.version}</span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {idx === 0
                                ? "actual"
                                : new Date(v.updatedAt).toLocaleDateString(
                                    "es-CO",
                                  )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {versions.length >= 2 ? (
                      <div className="mt-2 border-t border-[var(--border-default)] pt-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setShowVersionsMenu(false);
                            setShowChangelog(true);
                          }}
                          className="w-full cursor-pointer rounded-[var(--radius-1)] px-2.5 py-1.5 text-left text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
                        >
                          Comparar versiones
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div ref={downloadsMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={showDownloadsMenu}
                aria-haspopup="menu"
                onClick={() => setShowDownloadsMenu((prev) => !prev)}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
              >
                Descargar ▾
              </button>
              {showDownloadsMenu ? (
                <div
                  role="menu"
                  aria-label="Opciones de descarga"
                  style={{ boxShadow: "var(--shadow-panel)" }}
                  className="absolute right-0 z-30 mt-2 w-60 rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)] p-1.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      downloadOpenApiJson(doc);
                      setShowDownloadsMenu(false);
                    }}
                    className="w-full cursor-pointer rounded-[var(--radius-1)] px-3 py-2 text-left text-xs font-medium text-[var(--text-body)] hover:bg-[var(--surface-sunken)]"
                  >
                    Descargar OpenAPI (JSON)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      downloadOpenApiYaml(doc);
                      setShowDownloadsMenu(false);
                    }}
                    className="w-full cursor-pointer rounded-[var(--radius-1)] px-3 py-2 text-left text-xs font-medium text-[var(--text-body)] hover:bg-[var(--surface-sunken)]"
                  >
                    Descargar OpenAPI (YAML)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      downloadPostmanCollection(doc);
                      setShowDownloadsMenu(false);
                    }}
                    className="w-full cursor-pointer rounded-[var(--radius-1)] px-3 py-2 text-left text-xs font-medium text-[var(--text-body)] hover:bg-[var(--surface-sunken)]"
                  >
                    Colección Postman
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      downloadOpenApiMarkdown(doc);
                      setShowDownloadsMenu(false);
                    }}
                    className="w-full cursor-pointer rounded-[var(--radius-1)] px-3 py-2 text-left text-xs font-medium text-[var(--text-body)] hover:bg-[var(--surface-sunken)]"
                  >
                    Descargar Markdown
                  </button>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="cursor-pointer rounded-[var(--radius-pill)] bg-[var(--color-primary)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary-contrast)] transition hover:bg-[var(--color-primary-hover)]"
            >
              Exportar PDF
            </button>

            {canAdministerApi ? (
              <button
                type="button"
                onClick={() => setShowManageModal(true)}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
              >
                Gestionar API
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {versionHint ? (
        <p className="mb-4 text-xs text-[var(--text-muted)]" role="status">
          Versión publicada: {versionHint}
        </p>
      ) : null}

      {loading ? (
        <SkeletonRegion
          label="Cargando documentación…"
          className="space-y-4 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-6"
        >
          <Skeleton className="h-7 w-1/3" />
          <SkeletonText lines={3} />
          <Skeleton className="h-32 w-full rounded-[var(--radius-2)]" />
          <SkeletonText lines={2} />
        </SkeletonRegion>
      ) : null}

      {!loading && error ? (
        <DocsEmptyState
          title={error}
          actionLabel="Reintentar"
          onAction={() => void load()}
        />
      ) : null}

      {!loading && !error && doc ? (
        <>
          {showChangelog && versions.length >= 2 ? (
            <OpenApiChangelogPanel
              apiId={apiId}
              versions={versions}
              activeVersion={activeVersionLabel}
              onClose={() => setShowChangelog(false)}
            />
          ) : null}
          <OpenApiViewer document={doc} />
          {showPdfModal ? (
            <ExportPdfModal
              openApiDocument={doc}
              onClose={() => setShowPdfModal(false)}
            />
          ) : null}
          {showManageModal && canAdministerApi ? (
            <ManageApiModal
              apiId={apiId}
              basePath={basePath}
              canManage={canManage}
              showPublish={showPublish}
              onClose={() => setShowManageModal(false)}
              onPublished={(version) => {
                setVersionHint(version);
                void load();
                void fetchApiVersions(apiId)
                  .then((list) => setVersions(list))
                  .catch(() => undefined);
              }}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
};
