import { useEffect, useState } from "react";
import { DocsApiError, fetchOpenApi } from "./api/docs-api";
import type { DocsSpecVersion } from "./api/types";
import { diffOpenApiSpecs, type OpenApiDiffKind, type OpenApiSpecDiff } from "./openapi-diff";

const KIND_LABELS: Readonly<Record<OpenApiDiffKind, string>> = {
  added: "Agregado",
  modified: "Modificado",
  deprecated: "Deprecado",
  removed: "Eliminado",
};

const KIND_STYLES: Readonly<Record<OpenApiDiffKind, string>> = {
  added:
    "bg-[color-mix(in_srgb,var(--state-success)_16%,transparent)] text-[var(--state-success)]",
  modified:
    "bg-[color-mix(in_srgb,var(--state-warning)_18%,transparent)] text-[var(--state-warning)]",
  deprecated:
    "bg-[color-mix(in_srgb,var(--state-warning)_18%,transparent)] text-[var(--state-warning)]",
  removed: "bg-[var(--alert-error-bg)] text-[var(--state-error)]",
};

interface OpenApiChangelogPanelProps {
  readonly apiId: string;
  readonly versions: readonly DocsSpecVersion[];
  readonly activeVersion: string;
  readonly onClose: () => void;
}

export const OpenApiChangelogPanel = ({
  apiId,
  versions,
  activeVersion,
  onClose,
}: OpenApiChangelogPanelProps) => {
  const defaultBase =
    versions.find((v) => v.version !== activeVersion)?.version ??
    versions[1]?.version ??
    versions[0]?.version ??
    "";
  const [fromVersion, setFromVersion] = useState(defaultBase);
  const initialTo = activeVersion || versions[0]?.version || "";
  const [toVersion, setToVersion] = useState(initialTo);
  const [loading, setLoading] = useState(() =>
    Boolean(defaultBase && initialTo && defaultBase !== initialTo),
  );
  const [error, setError] = useState<string | null>(null);
  const [diff, setDiff] = useState<OpenApiSpecDiff | null>(null);

  const sameVersion = !fromVersion || !toVersion || fromVersion === toVersion;

  useEffect(() => {
    if (sameVersion) {
      return;
    }

    const controller = new AbortController();

    void Promise.all([
      fetchOpenApi(apiId, { signal: controller.signal, version: fromVersion }),
      fetchOpenApi(apiId, { signal: controller.signal, version: toVersion }),
    ])
      .then(([oldSpec, newSpec]) => {
        if (controller.signal.aborted) return;
        setDiff(diffOpenApiSpecs(oldSpec, newSpec, fromVersion, toVersion));
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setDiff(null);
        setError(
          err instanceof DocsApiError
            ? err.message
            : "No fue posible comparar las versiones seleccionadas.",
        );
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [apiId, fromVersion, sameVersion, toVersion]);

  const handleFromVersionChange = (next: string) => {
    setFromVersion(next);
    if (next && toVersion && next !== toVersion) {
      setLoading(true);
      setError(null);
    }
  };

  const handleToVersionChange = (next: string) => {
    setToVersion(next);
    if (fromVersion && next && fromVersion !== next) {
      setLoading(true);
      setError(null);
    }
  };

  return (
    <section
      aria-label="Comparación de versiones"
      className="mb-6 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-5 shadow-[var(--shadow-panel)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--text-body)]">
            Cambios de {fromVersion || "—"} a {toVersion || "—"}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Compara dos versiones antes de actualizar tu integración.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
        >
          Cerrar comparador
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-body)]">
          <span>Desde</span>
          <select
            aria-label="Versión base para comparar"
            value={fromVersion}
            onChange={(e) => handleFromVersionChange(e.target.value)}
            className="rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-body)]"
          >
            {versions.map((v) => (
              <option key={`from-${v.version}`} value={v.version}>
                {v.version}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-body)]">
          <span>Hasta</span>
          <select
            aria-label="Versión objetivo para comparar"
            value={toVersion}
            onChange={(e) => handleToVersionChange(e.target.value)}
            className="rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-body)]"
          >
            {versions.map((v) => (
              <option key={`to-${v.version}`} value={v.version}>
                {v.version}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4">
        {sameVersion ? (
          <p className="text-xs text-[var(--text-muted)]">
            Selecciona dos versiones distintas para ver diferencias.
          </p>
        ) : loading ? (
          <p className="text-xs text-[var(--text-muted)]">Comparando specs…</p>
        ) : error ? (
          <p className="text-xs text-[var(--state-error)]" role="alert">
            {error}
          </p>
        ) : !diff || diff.entries.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No se detectaron diferencias estructurales entre estas versiones.
          </p>
        ) : (
          <ul className="space-y-2">
            {diff.entries.map((entry) => (
              <li
                key={`${entry.kind}-${entry.method}-${entry.path}`}
                className="flex flex-wrap items-center gap-2.5 rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-sunken)]/60 px-3 py-2 text-xs"
              >
                <span
                  className={`inline-block rounded-[var(--radius-1)] px-2 py-0.5 text-[11px] font-bold ${KIND_STYLES[entry.kind]}`}
                >
                  {KIND_LABELS[entry.kind]}
                </span>
                <span className="font-mono font-semibold text-[var(--text-body)]">
                  {entry.method} {entry.path}
                </span>
                {entry.details.length > 0 ? (
                  <span className="text-[var(--text-muted)]">
                    · {entry.details.join(", ")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
