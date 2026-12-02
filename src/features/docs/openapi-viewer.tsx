import { useEffect, useMemo, useState } from "react";
import { safeSessionStorage } from "@/shared/lib/safe-storage";
import { useCopyToClipboard } from "@/shared/lib/use-copy-to-clipboard";
import {
  buildOpenApiDocument,
  type FieldSection,
  type HeaderRow,
  type OperationView,
} from "./openapi-document";
import {
  generateSnippet,
  readSnippetLanguagePreference,
  SNIPPET_LANGUAGES,
  writeSnippetLanguagePreference,
  type SnippetLanguage,
} from "./snippets";

const ACCORDION_COLLAPSE_THRESHOLD = 15;
const COLLAPSED_TAGS_KEY = "cm-toolbox:docs-collapsed-tags";

const readCollapsedTags = (): ReadonlySet<string> => {
  try {
    const raw = safeSessionStorage.getItem(COLLAPSED_TAGS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
};

const writeCollapsedTags = (tags: ReadonlySet<string>): void => {
  try {
    safeSessionStorage.setItem(COLLAPSED_TAGS_KEY, JSON.stringify([...tags]));
  } catch {
    // Preferencia de UI no crítica.
  }
};

type OpenApiViewerProps = {
  readonly document: unknown;
};

const CopyButton = ({
  text,
  label,
}: {
  readonly text: string;
  readonly label: string;
}) => {
  const { copied, failed, copy } = useCopyToClipboard();

  const textLabel = copied ? "Copiado" : failed ? "No se pudo copiar" : label;

  return (
    <button
      type="button"
      onClick={() => void copy(text)}
      className={`cursor-pointer rounded-[var(--radius-pill)] border px-3 py-1 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] ${
        failed
          ? "border-[var(--state-error)]/40 bg-[var(--alert-error-bg)] text-[var(--state-error)]"
          : "border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-body)] hover:bg-[var(--surface-sunken)]"
      }`}
    >
      {textLabel}
    </button>
  );
};

const METHOD_STYLES: Readonly<Record<string, string>> = {
  GET: "bg-[color-mix(in_srgb,var(--state-success)_16%,transparent)] text-[var(--state-success)]",
  POST: "bg-[color-mix(in_srgb,var(--color-primary)_16%,transparent)] text-[var(--color-primary)]",
  PUT: "bg-[color-mix(in_srgb,var(--state-warning)_16%,transparent)] text-[var(--state-warning)]",
  PATCH:
    "bg-[color-mix(in_srgb,var(--color-accent)_16%,transparent)] text-[var(--color-accent)]",
  DELETE:
    "bg-[color-mix(in_srgb,var(--state-error)_16%,transparent)] text-[var(--state-error)]",
};

const MethodBadge = ({
  method,
  small = false,
}: {
  readonly method: string;
  readonly small?: boolean;
}) => {
  const key = method.toUpperCase();
  const tone =
    METHOD_STYLES[key] ??
    "bg-[var(--surface-sunken)] text-[var(--text-muted)]";
  return (
    <span
      className={`inline-block shrink-0 rounded-[var(--radius-1)] text-center font-mono font-bold uppercase tracking-wide ${tone} ${
        small
          ? "min-w-[3.25rem] px-1.5 py-0.5 text-[10px]"
          : "px-2.5 py-1 text-xs"
      }`}
    >
      {key}
    </span>
  );
};

const DeprecatedBadge = () => (
  <span className="inline-block shrink-0 rounded-[var(--radius-pill)] border border-[var(--state-warning)]/40 bg-[color-mix(in_srgb,var(--state-warning)_16%,transparent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--state-warning)]">
    Deprecado
  </span>
);

const statusTone = (status: string): string => {
  if (status.startsWith("2")) {
    return "bg-[color-mix(in_srgb,var(--state-success)_16%,transparent)] text-[var(--state-success)]";
  }
  if (status.startsWith("5")) {
    return "bg-[color-mix(in_srgb,var(--state-error)_16%,transparent)] text-[var(--state-error)]";
  }
  return "bg-[color-mix(in_srgb,var(--state-warning)_18%,transparent)] text-[var(--state-warning)]";
};

const StatusChip = ({ status }: { readonly status: string }) => (
  <span
    className={`inline-block rounded-[var(--radius-pill)] px-2.5 py-0.5 font-mono text-xs font-bold ${statusTone(status)}`}
  >
    {status}
  </span>
);

const CodeBlock = ({
  text,
  label,
  lang = "json",
}: {
  readonly text: string;
  readonly label: string;
  readonly lang?: string;
}) => (
  <div className="overflow-hidden rounded-[var(--radius-3)] border border-[var(--code-border)] shadow-[var(--shadow-panel)]">
    <div className="flex items-center justify-between border-b border-[var(--code-border)] bg-[var(--surface-bar)] px-3 py-2">
      <span className="flex items-center gap-1.5">
        <span className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-[var(--state-error)] opacity-70" />
          <span className="size-2.5 rounded-full bg-[var(--state-warning)] opacity-70" />
          <span className="size-2.5 rounded-full bg-[var(--state-success)] opacity-70" />
        </span>
        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] sm:ml-2">
          {lang}
        </span>
      </span>
      <CopyButton text={text} label={label} />
    </div>
    <pre
      tabIndex={0}
      role="region"
      aria-label={`Código ${lang}`}
      className="overflow-x-auto bg-[var(--code-bg)] p-4 font-mono text-xs leading-relaxed text-[var(--code-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--border-focus)]"
    >
      {text}
    </pre>
  </div>
);

const RequestSnippetBlock = ({
  operation,
  serverUrl,
  language,
  onSelectLanguage,
  token,
  includeTokenInCurl,
  onToggleIncludeToken,
}: {
  readonly operation: OperationView;
  readonly serverUrl: string | null;
  readonly language: SnippetLanguage;
  readonly onSelectLanguage: (next: SnippetLanguage) => void;
  readonly token: string;
  readonly includeTokenInCurl: boolean;
  readonly onToggleIncludeToken: (next: boolean) => void;
}) => {
  const activeMeta =
    SNIPPET_LANGUAGES.find((item) => item.id === language) ??
    SNIPPET_LANGUAGES[0];
  const snippet = generateSnippet(language, {
    operation,
    serverUrl,
    token,
    includeToken: includeTokenInCurl,
  });

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-[var(--radius-3)] border border-[var(--code-border)] shadow-[var(--shadow-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--code-border)] bg-[var(--surface-bar)] px-3 py-2">
          <div
            role="tablist"
            aria-label="Lenguaje del ejemplo de petición"
            className="flex flex-wrap items-center gap-1"
          >
            {SNIPPET_LANGUAGES.map((item) => {
              const selected = item.id === language;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  title={item.label}
                  onClick={() => onSelectLanguage(item.id)}
                  className={`cursor-pointer rounded-[var(--radius-1)] px-2 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] ${
                    selected
                      ? "bg-[var(--surface-card)] text-[var(--color-primary)] shadow-xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-body)]"
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>
          <CopyButton text={snippet} label={`Copiar ${activeMeta.shortLabel}`} />
        </div>
        <pre
          tabIndex={0}
          role="region"
          aria-label={`Código ${activeMeta.codeLang}`}
          className="overflow-x-auto bg-[var(--code-bg)] p-4 font-mono text-xs leading-relaxed text-[var(--code-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--border-focus)]"
        >
          {snippet}
        </pre>
      </div>
      {language === "curl" && operation.usesBearer ? (
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
          <input
            type="checkbox"
            checked={includeTokenInCurl}
            onChange={(event) => onToggleIncludeToken(event.target.checked)}
            className="size-3.5 cursor-pointer rounded-[2px] border-[var(--border-default)] text-[var(--color-primary)] focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          />
          <span>Incluir mi token en el cURL (no recomendado)</span>
        </label>
      ) : null}
    </div>
  );
};

const ResponseExamplesPanel = ({
  operation,
}: {
  readonly operation: OperationView;
}) => {
  const tabs = useMemo(() => {
    const items: Array<{
      readonly status: string;
      readonly json: string;
    }> = [];
    if (operation.successStatus && operation.successExample) {
      items.push({
        status: operation.successStatus,
        json: operation.successExample,
      });
    }
    for (const err of operation.errors) {
      if (err.json) {
        items.push({
          status: err.status,
          json: err.json,
        });
      }
    }
    return items;
  }, [operation.errors, operation.successExample, operation.successStatus]);

  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  if (tabs.length === 0) return null;

  const activeTab =
    tabs.find((tab) => tab.status === selectedStatus) ?? tabs[0];

  return (
    <div className="overflow-hidden rounded-[var(--radius-3)] border border-[var(--code-border)] shadow-[var(--shadow-panel)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--code-border)] bg-[var(--surface-bar)] px-3 py-2">
        <div
          role="tablist"
          aria-label="Ejemplos de respuesta por código HTTP"
          className="flex flex-wrap items-center gap-1"
        >
          {tabs.map((tab) => {
            const active = tab.status === activeTab.status;
            return (
              <button
                key={tab.status}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedStatus(tab.status)}
                className={`cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-0.5 font-mono text-[11px] font-bold transition ${
                  active
                    ? statusTone(tab.status)
                    : "text-[var(--text-muted)] hover:text-[var(--text-body)]"
                }`}
              >
                {tab.status}
              </button>
            );
          })}
        </div>
        <CopyButton text={activeTab.json} label="Copiar JSON" />
      </div>
      <pre
        tabIndex={0}
        role="region"
        aria-label={`Respuesta HTTP ${activeTab.status}`}
        className="overflow-x-auto bg-[var(--code-bg)] p-4 font-mono text-xs leading-relaxed text-[var(--code-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--border-focus)]"
      >
        {activeTab.json}
      </pre>
    </div>
  );
};

const YesNo = ({ value }: { readonly value: boolean }) =>
  value ? (
    <span className="rounded-[var(--radius-pill)] bg-[color-mix(in_srgb,var(--color-primary)_14%,transparent)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
      Sí
    </span>
  ) : (
    <span className="text-[var(--text-muted)]">No</span>
  );

const ParamTable = ({
  title,
  columnLabel,
  rows,
}: {
  readonly title: string;
  readonly columnLabel: string;
  readonly rows: readonly HeaderRow[];
}) => {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-bold text-[var(--text-body)]">{title}</h4>
      <div className="rounded-[var(--radius-2)] md:overflow-x-auto md:border md:border-[var(--border-default)]">
        <table className="block w-full border-collapse text-left text-xs md:table">
          <thead className="hidden bg-[var(--surface-sunken)] text-[11px] font-bold text-[var(--text-muted)] md:table-header-group">
            <tr>
              <th className="px-3 py-2">{columnLabel}</th>
              <th className="px-3 py-2">Tipo</th>
              <th className="px-3 py-2">Requerido</th>
              <th className="px-3 py-2">Descripción</th>
            </tr>
          </thead>
          <tbody className="block space-y-2.5 md:table-row-group md:space-y-0 md:divide-y md:divide-[var(--border-default)] md:bg-[var(--surface-card)]">
            {rows.map((row) => (
              <tr
                key={`${columnLabel}-${row.name}`}
                className="block rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)] p-3 md:table-row md:rounded-none md:border-0 md:bg-transparent md:p-0"
              >
                <td className="block font-mono font-bold text-[var(--text-body)] md:table-cell md:px-3 md:py-2 md:font-normal">
                  {row.name}
                </td>
                <td className="inline-block pt-1 text-[var(--text-muted)] md:table-cell md:px-3 md:py-2">
                  {row.type}
                </td>
                <td className="inline-block pl-2 pt-1 text-[var(--text-body)] before:mr-2 before:text-[var(--text-muted)] before:content-['·'] md:table-cell md:px-3 md:py-2 md:before:content-none">
                  <span
                    className={`md:hidden ${
                      row.required
                        ? "font-semibold text-[var(--color-primary)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {row.required ? "Requerido" : "Opcional"}
                  </span>
                  <span className="hidden md:inline">
                    <YesNo value={row.required} />
                  </span>
                </td>
                <td
                  className={`${row.description ? "block pt-1" : "hidden"} text-[var(--text-muted)] md:table-cell md:px-3 md:py-2`}
                >
                  {row.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const FieldTables = ({
  sections,
}: {
  readonly sections: readonly FieldSection[];
}) => (
  <>
    {sections.map((section) => (
      <div key={section.title} className="space-y-2">
        <h4 className="text-sm font-bold text-[var(--text-body)]">
          {section.title}
        </h4>
        <div className="rounded-[var(--radius-2)] md:overflow-x-auto md:border md:border-[var(--border-default)]">
          <table className="block w-full border-collapse text-left text-xs md:table">
            <thead className="hidden bg-[var(--surface-sunken)] text-[11px] font-bold text-[var(--text-muted)] md:table-header-group">
              <tr>
                <th className="px-3 py-2">Campo</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Obligatorio</th>
                <th className="px-3 py-2">Validaciones</th>
                <th className="px-3 py-2">Descripción</th>
              </tr>
            </thead>
            <tbody className="block space-y-2.5 md:table-row-group md:space-y-0 md:divide-y md:divide-[var(--border-default)] md:bg-[var(--surface-card)]">
              {section.rows.map((row) => (
                <tr
                  key={`${section.title}-${row.name}`}
                  className="block rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-card)] p-3 md:table-row md:rounded-none md:border-0 md:bg-transparent md:p-0"
                >
                  <td className="block font-mono font-bold text-[var(--text-body)] md:table-cell md:px-3 md:py-2 md:font-normal">
                    {row.name}
                  </td>
                  <td className="inline-block pt-1 text-[var(--text-muted)] md:table-cell md:px-3 md:py-2">
                    {row.type}
                  </td>
                  <td className="inline-block pl-2 pt-1 text-[var(--text-body)] before:mr-2 before:text-[var(--text-muted)] before:content-['·'] md:table-cell md:px-3 md:py-2 md:before:content-none">
                    <span
                      className={`md:hidden ${
                        row.required
                          ? "font-semibold text-[var(--color-primary)]"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      {row.required ? "Requerido" : "Opcional"}
                    </span>
                    <span className="hidden md:inline">
                      <YesNo value={row.required} />
                    </span>
                  </td>
                  <td
                    className={`${row.validations ? "block pt-1 text-[11px]" : "hidden"} text-[var(--text-muted)] md:table-cell md:px-3 md:py-2 md:text-xs`}
                  >
                    {row.validations}
                  </td>
                  <td
                    className={`${row.description ? "block pt-1" : "hidden"} text-[var(--text-muted)] md:table-cell md:px-3 md:py-2`}
                  >
                    {row.description}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    ))}
  </>
);

const OperationSection = ({
  operation,
  expanded,
  onToggleExpand,
  serverUrl,
  snippetLanguage,
  onSelectSnippetLanguage,
  token,
  includeTokenInCurl,
  onToggleIncludeToken,
}: {
  readonly operation: OperationView;
  readonly expanded: boolean;
  readonly onToggleExpand: () => void;
  readonly serverUrl: string | null;
  readonly snippetLanguage: SnippetLanguage;
  readonly onSelectSnippetLanguage: (next: SnippetLanguage) => void;
  readonly token: string;
  readonly includeTokenInCurl: boolean;
  readonly onToggleIncludeToken: (next: boolean) => void;
}) => (
  <section
    id={operation.id}
    className="scroll-mt-24 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] shadow-[var(--shadow-panel)]"
  >
    <button
      type="button"
      aria-expanded={expanded}
      onClick={onToggleExpand}
      className={`flex w-full cursor-pointer items-center justify-between gap-3 px-6 py-4 text-left transition hover:bg-[var(--surface-sunken)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--border-focus)] ${
        expanded ? "border-b border-[var(--border-default)]" : ""
      }`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <MethodBadge method={operation.method} />
        <h3
          className={`break-all font-mono text-base font-bold ${
            operation.deprecated
              ? "text-[var(--text-muted)] line-through"
              : "text-[var(--text-body)]"
          }`}
        >
          {operation.path}
        </h3>
        {operation.deprecated ? <DeprecatedBadge /> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden text-xs font-medium text-[var(--text-muted)] sm:inline">
          {operation.summary}
        </span>
        <span
          aria-hidden="true"
          className="text-xs font-bold text-[var(--text-muted)]"
        >
          {expanded ? "▾" : "▸"}
        </span>
      </div>
    </button>

    {expanded ? (
      <div className="p-6 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(340px,430px)] xl:items-start xl:gap-6">
        <div className="min-w-0 space-y-6">
          {operation.deprecated ? (
            <div
              role="note"
              className="rounded-[var(--radius-2)] border border-[var(--state-warning)]/40 bg-[color-mix(in_srgb,var(--state-warning)_10%,transparent)] px-3 py-2 text-xs text-[var(--text-body)]"
            >
              Endpoint deprecado: evita usarlo en integraciones nuevas.
            </div>
          ) : null}

          <p className="text-sm font-medium text-[var(--text-body)] sm:hidden">
            {operation.summary}
          </p>
          {operation.description ? (
            <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-muted)]">
              {operation.description}
            </p>
          ) : null}

          <ParamTable
            title="Parámetros de ruta"
            columnLabel="Parámetro"
            rows={operation.pathParams}
          />
          <ParamTable
            title="Parámetros de consulta"
            columnLabel="Parámetro"
            rows={operation.queryParams}
          />
          <ParamTable
            title="Headers requeridos"
            columnLabel="Header"
            rows={operation.headers}
          />

          {operation.bodyExample ? (
            <div className="space-y-2">
              <h4 className="text-sm font-bold text-[var(--text-body)]">
                Cuerpo de la solicitud
              </h4>
              <CodeBlock text={operation.bodyExample} label="Copiar JSON" />
            </div>
          ) : null}
          <FieldTables sections={operation.bodySections} />

          {operation.successStatus ||
          operation.successDescription ||
          operation.successSections.length > 0 ? (
            <div className="space-y-2">
              <h4 className="flex flex-wrap items-center gap-2 text-sm font-bold text-[var(--text-body)]">
                <span>Respuesta exitosa</span>
                {operation.successStatus ? (
                  <StatusChip status={operation.successStatus} />
                ) : null}
                {operation.successDescription ? (
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    — {operation.successDescription}
                  </span>
                ) : null}
              </h4>
            </div>
          ) : null}
          <FieldTables sections={operation.successSections} />

          {operation.errors.length > 0 ? (
            <div className="space-y-2.5">
              <h4 className="text-sm font-bold text-[var(--text-body)]">
                Errores posibles
              </h4>
              {operation.errors.map((error) => (
                <p
                  key={error.status}
                  className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-body)]"
                >
                  <StatusChip status={error.status} />
                  <span>{error.description}</span>
                </p>
              ))}
            </div>
          ) : null}
        </div>

        <div className="mt-6 min-w-0 space-y-4 xl:sticky xl:top-20 xl:mt-0">
          <RequestSnippetBlock
            operation={operation}
            serverUrl={serverUrl}
            language={snippetLanguage}
            onSelectLanguage={onSelectSnippetLanguage}
            token={token}
            includeTokenInCurl={includeTokenInCurl}
            onToggleIncludeToken={onToggleIncludeToken}
          />
          <ResponseExamplesPanel operation={operation} />
        </div>
      </div>
    ) : null}
  </section>
);

/**
 * Documento de integración OpenAPI:
 * - Layout 3 zonas en desktop (nav por tags | contrato | snippets multi-lenguaje sticky)
 * - Acordeón con render diferido si hay >15 operaciones + apertura y scroll por hash `#id`
 */
export const OpenApiViewer = ({ document }: OpenApiViewerProps) => {
  const doc = useMemo(() => buildOpenApiDocument(document), [document]);
  const [token, setToken] = useState("");
  const [includeTokenInCurl, setIncludeTokenInCurl] = useState(false);
  const [snippetLanguage, setSnippetLanguage] = useState<SnippetLanguage>(() =>
    readSnippetLanguagePreference(),
  );
  const [endpointQuery, setEndpointQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<ReadonlySet<string>>(() =>
    readCollapsedTags(),
  );

  const shouldCollapseByDefault =
    doc.operations.length > ACCORDION_COLLAPSE_THRESHOLD;

  const [toggledIds, setToggledIds] = useState<ReadonlyMap<string, boolean>>(
    () => new Map(),
  );

  const initialHashId = useMemo(() => {
    const rawHash = globalThis.location?.hash?.slice(1) ?? "";
    if (!rawHash) return null;
    try {
      const decoded = decodeURIComponent(rawHash);
      return doc.operations.some((op) => op.id === decoded) ? decoded : null;
    } catch {
      return null;
    }
  }, [doc.operations]);

  const [hashOpenId, setHashOpenId] = useState<string | null>(initialHashId);

  useEffect(() => {
    const openFromHash = () => {
      const rawHash = globalThis.location?.hash?.slice(1) ?? "";
      if (!rawHash) return;
      try {
        const decoded = decodeURIComponent(rawHash);
        if (!doc.operations.some((op) => op.id === decoded)) return;
        setHashOpenId(decoded);
        setActiveId(decoded);
        requestAnimationFrame(() => {
          const el = globalThis.document.getElementById(decoded);
          if (el && typeof el.scrollIntoView === "function") {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      } catch {
        // Ignorar hashes malformados.
      }
    };

    if (initialHashId) {
      requestAnimationFrame(() => {
        const el = globalThis.document.getElementById(initialHashId);
        if (el && typeof el.scrollIntoView === "function") {
          el.scrollIntoView({ block: "start" });
        }
      });
    }

    globalThis.addEventListener("hashchange", openFromHash);
    return () => globalThis.removeEventListener("hashchange", openFromHash);
  }, [doc.operations, initialHashId]);

  const handleSelectSnippetLanguage = (next: SnippetLanguage) => {
    setSnippetLanguage(next);
    writeSnippetLanguagePreference(next);
  };

  const isOperationExpanded = (opId: string): boolean => {
    const manual = toggledIds.get(opId);
    if (manual !== undefined) return manual;
    if (!shouldCollapseByDefault) return true;
    return hashOpenId === opId;
  };

  const toggleOperation = (opId: string) => {
    const current = isOperationExpanded(opId);
    setToggledIds((prev) => {
      const next = new Map(prev);
      next.set(opId, !current);
      return next;
    });
  };

  const openOperationFromNav = (opId: string) => {
    setActiveId(opId);
    setToggledIds((prev) => {
      const next = new Map(prev);
      next.set(opId, true);
      return next;
    });
    requestAnimationFrame(() => {
      const el = globalThis.document.getElementById(opId);
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "start" });
      }
    });
  };

  const filteredOperations = useMemo(() => {
    const q = endpointQuery.trim().toLowerCase();
    if (!q) return doc.operations;
    return doc.operations.filter(
      (op) =>
        op.path.toLowerCase().includes(q) ||
        op.method.toLowerCase().includes(q) ||
        op.summary.toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q) ||
        op.tags.some((tag) => tag.toLowerCase().includes(q)),
    );
  }, [doc.operations, endpointQuery]);

  const groupedByTag = useMemo(() => {
    const groups = new Map<string, OperationView[]>();
    for (const op of filteredOperations) {
      const tag = op.tags[0] ?? "General";
      const list = groups.get(tag) ?? [];
      list.push(op);
      groups.set(tag, list);
    }
    return Array.from(groups.entries()).map(([tag, operations]) => ({
      tag,
      operations,
    }));
  }, [filteredOperations]);

  const toggleTagGroup = (tag: string) => {
    setCollapsedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) {
        next.delete(tag);
      } else {
        next.add(tag);
      }
      writeCollapsedTags(next);
      return next;
    });
  };

  const observedIds = useMemo(
    () => [
      ...(doc.auth ? ["autenticacion"] : []),
      ...filteredOperations.map((operation) => operation.id),
    ],
    [doc.auth, filteredOperations],
  );

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const visibleIds = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleIds.add(entry.target.id);
          } else {
            visibleIds.delete(entry.target.id);
          }
        }
        if (visibleIds.size === 0) return;

        let topMostId: string | null = null;
        let smallestTop = Number.POSITIVE_INFINITY;
        for (const id of visibleIds) {
          const el = globalThis.document.getElementById(id);
          if (!el) continue;
          const { top } = el.getBoundingClientRect();
          if (top < smallestTop) {
            smallestTop = top;
            topMostId = id;
          }
        }
        if (topMostId) {
          setActiveId(topMostId);
        }
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    for (const id of observedIds) {
      const node = globalThis.document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [observedIds]);

  const navLink = (active: boolean) =>
    `flex shrink-0 items-center gap-2 rounded-[var(--radius-2)] px-2.5 py-2 text-xs transition lg:w-full ${
      active
        ? "bg-[var(--color-primary-soft)] font-semibold text-[var(--color-primary)]"
        : "text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-body)]"
    }`;

  const searching = endpointQuery.trim().length > 0;

  return (
    <div className="lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <nav
        aria-label="Contenido de la especificación"
        className="mb-6 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2 shadow-[var(--shadow-panel)] lg:sticky lg:top-20 lg:mb-0 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
      >
        {doc.operations.length > 1 ? (
          <div className="mb-2 border-b border-[var(--border-default)] pb-2">
            <input
              type="search"
              value={endpointQuery}
              onChange={(event) => setEndpointQuery(event.target.value)}
              placeholder="Filtrar por ruta, tag o descripción..."
              aria-label="Filtrar endpoints"
              className="w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-2.5 py-1.5 text-xs text-[var(--text-body)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
            />
          </div>
        ) : null}

        <div className="space-y-2">
          {doc.auth ? (
            <a
              href="#autenticacion"
              aria-current={
                activeId === "autenticacion" ? "location" : undefined
              }
              className={navLink(activeId === "autenticacion")}
            >
              Autenticación
            </a>
          ) : null}

          {groupedByTag.map((group) => {
            const groupOpen = searching || !collapsedTags.has(group.tag);
            return (
              <div key={group.tag} className="space-y-1">
                <button
                  type="button"
                  aria-expanded={groupOpen}
                  onClick={() => toggleTagGroup(group.tag)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-[var(--radius-1)] px-2.5 py-1 text-left text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] transition hover:bg-[var(--surface-sunken)] hover:text-[var(--text-body)]"
                >
                  <span className="truncate">{group.tag}</span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                    <span>{group.operations.length}</span>
                    <span aria-hidden="true">{groupOpen ? "▾" : "▸"}</span>
                  </span>
                </button>
                {groupOpen ? (
                  <div className="flex gap-1 overflow-x-auto lg:block lg:space-y-1">
                    {group.operations.map((operation) => (
                      <a
                        key={operation.id}
                        href={`#${operation.id}`}
                        onClick={() => openOperationFromNav(operation.id)}
                        title={`${operation.method} ${operation.path} — ${operation.summary}`}
                        aria-current={
                          activeId === operation.id ? "location" : undefined
                        }
                        className={navLink(activeId === operation.id)}
                      >
                        <MethodBadge method={operation.method} small />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate font-mono ${
                              operation.deprecated ? "line-through" : ""
                            }`}
                          >
                            {operation.path}
                          </span>
                          {operation.summary &&
                          operation.summary !==
                            `${operation.method} ${operation.path}` ? (
                            <span className="hidden truncate text-[11px] font-normal text-[var(--text-muted)] lg:block">
                              {operation.summary}
                            </span>
                          ) : null}
                        </span>
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}

          {filteredOperations.length === 0 ? (
            <p className="px-3 py-2 text-xs text-[var(--text-muted)]">
              Sin coincidencias
            </p>
          ) : null}
        </div>
      </nav>

      <article className="min-w-0 space-y-6">
        <header className="space-y-3 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-gradient-to-br from-[var(--color-primary-soft)] to-[var(--surface-card)] p-6 shadow-[var(--shadow-panel)]">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-3xl font-bold tracking-tight text-[var(--text-body)]">
              {doc.title}
            </h2>
            {doc.version ? (
              <span className="rounded-[var(--radius-pill)] bg-[var(--color-primary)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--color-primary-contrast)]">
                v{doc.version}
              </span>
            ) : null}
          </div>
          {doc.description ? (
            <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-muted)]">
              {doc.description}
            </p>
          ) : null}
          {doc.serverUrl ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-body)]">
              <span className="font-bold">URL base</span>
              <span className="rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 py-1 font-mono text-xs text-[var(--color-primary)]">
                {doc.serverUrl}
              </span>
              <CopyButton text={doc.serverUrl} label="Copiar URL" />
            </div>
          ) : null}
        </header>

        {doc.auth ? (
          <section
            id="autenticacion"
            className="scroll-mt-24 space-y-4 rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-6 shadow-[var(--shadow-panel)]"
          >
            <h3 className="text-lg font-bold text-[var(--text-body)]">
              Autenticación
            </h3>
            <p className="max-w-3xl text-sm text-[var(--text-muted)]">
              {doc.auth.description}
            </p>
            {doc.auth.curl ? (
              <CodeBlock lang="bash" text={doc.auth.curl} label="Copiar cURL" />
            ) : null}
            {doc.auth.bearerHint ? (
              <div className="space-y-2">
                <p className="font-mono text-xs text-[var(--text-body)]">
                  {doc.auth.bearerHint}
                </p>
                <label className="block max-w-xl text-xs font-bold text-[var(--text-body)]">
                  Token de acceso
                  <input
                    type="password"
                    autoComplete="off"
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                    placeholder="Pega el access_token para armar el cURL"
                    className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-3 py-2 text-sm font-normal text-[var(--text-body)]"
                  />
                </label>
                <p className="text-xs text-[var(--text-muted)]">
                  El token solo vive en esta pantalla. Por defecto los ejemplos usan{" "}
                  <code className="font-mono">$ACCESS_TOKEN</code> para evitar
                  exponer secretos al copiar.
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

        {filteredOperations.map((operation) => (
          <OperationSection
            key={operation.id}
            operation={operation}
            expanded={isOperationExpanded(operation.id)}
            onToggleExpand={() => toggleOperation(operation.id)}
            serverUrl={doc.serverUrl}
            snippetLanguage={snippetLanguage}
            onSelectSnippetLanguage={handleSelectSnippetLanguage}
            token={token}
            includeTokenInCurl={includeTokenInCurl}
            onToggleIncludeToken={setIncludeTokenInCurl}
          />
        ))}
      </article>
    </div>
  );
};
