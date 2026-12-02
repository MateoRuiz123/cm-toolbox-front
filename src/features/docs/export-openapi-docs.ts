import { buildPostmanCollection } from "./export-postman";
import { toYaml } from "./export-yaml";
import { openApiToMarkdown } from "./openapi-to-markdown";

const slugFileName = (title: string, ext: string): string => {
  const base = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 80);
  return `${base || "api_documentacion"}.${ext}`;
};

const triggerDownload = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const resolveTitle = (document: unknown, titleHint?: string): string =>
  titleHint ??
  (typeof document === "object" &&
  document !== null &&
  "info" in document &&
  typeof (document as { info?: { title?: unknown } }).info?.title === "string"
    ? (document as { info: { title: string } }).info.title
    : "api_documentacion");

/** Descarga Markdown al estilo `api_documentacion.md`. */
export const downloadOpenApiMarkdown = (
  document: unknown,
  titleHint?: string,
): void => {
  const markdown = openApiToMarkdown(document);
  triggerDownload(
    new Blob([markdown], { type: "text/markdown;charset=utf-8" }),
    slugFileName(resolveTitle(document, titleHint), "md"),
  );
};

/** Descarga especificación OpenAPI en JSON. */
export const downloadOpenApiJson = (
  document: unknown,
  titleHint?: string,
): void => {
  const json = JSON.stringify(document, null, 2);
  triggerDownload(
    new Blob([json], { type: "application/json;charset=utf-8" }),
    slugFileName(resolveTitle(document, titleHint), "openapi.json"),
  );
};

/** Descarga especificación OpenAPI en YAML. */
export const downloadOpenApiYaml = (
  document: unknown,
  titleHint?: string,
): void => {
  const yaml = toYaml(document);
  triggerDownload(
    new Blob([yaml], { type: "application/yaml;charset=utf-8" }),
    slugFileName(resolveTitle(document, titleHint), "openapi.yaml"),
  );
};

/** Descarga colección Postman v2.1 generada desde el spec OpenAPI. */
export const downloadPostmanCollection = (
  document: unknown,
  titleHint?: string,
): void => {
  const collection = buildPostmanCollection(document);
  triggerDownload(
    new Blob([JSON.stringify(collection, null, 2)], {
      type: "application/json;charset=utf-8",
    }),
    slugFileName(resolveTitle(document, titleHint), "postman_collection.json"),
  );
};
