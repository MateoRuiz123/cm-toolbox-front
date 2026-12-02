import { buildOpenApiDocument, type OperationView } from "./openapi-document";

export type OpenApiDiffKind = "added" | "modified" | "deprecated" | "removed";

export interface OpenApiDiffEntry {
  readonly kind: OpenApiDiffKind;
  readonly method: string;
  readonly path: string;
  readonly summary: string;
  readonly details: readonly string[];
}

export interface OpenApiSpecDiff {
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly entries: readonly OpenApiDiffEntry[];
}

const operationKey = (op: Pick<OperationView, "method" | "path">): string =>
  `${op.method} ${op.path}`;

const collectBodyFields = (op: OperationView): Set<string> =>
  new Set(
    op.bodySections.flatMap((section) => section.rows.map((row) => row.name)),
  );

const collectParamNames = (op: OperationView): Set<string> =>
  new Set([
    ...op.pathParams.map((p) => `path:${p.name}`),
    ...op.queryParams.map((p) => `query:${p.name}`),
  ]);

const describeChanges = (
  prev: OperationView,
  next: OperationView,
): string[] => {
  const details: string[] = [];

  const prevFields = collectBodyFields(prev);
  const nextFields = collectBodyFields(next);
  for (const field of nextFields) {
    if (!prevFields.has(field)) {
      details.push(`campo nuevo ${field}`);
    }
  }
  for (const field of prevFields) {
    if (!nextFields.has(field)) {
      details.push(`campo eliminado ${field}`);
    }
  }

  const prevParams = collectParamNames(prev);
  const nextParams = collectParamNames(next);
  for (const param of nextParams) {
    if (!prevParams.has(param)) {
      details.push(`parámetro nuevo ${param.split(":")[1]}`);
    }
  }
  for (const param of prevParams) {
    if (!nextParams.has(param)) {
      details.push(`parámetro eliminado ${param.split(":")[1]}`);
    }
  }

  if (prev.successStatus !== next.successStatus) {
    details.push(
      `respuesta exitosa ${prev.successStatus ?? "—"} → ${next.successStatus ?? "—"}`,
    );
  }

  const prevErrors = new Set(prev.errors.map((e) => e.status));
  const nextErrors = new Set(next.errors.map((e) => e.status));
  for (const errStatus of nextErrors) {
    if (!prevErrors.has(errStatus)) {
      details.push(`error nuevo ${errStatus}`);
    }
  }

  if (
    details.length === 0 &&
    (prev.summary !== next.summary ||
      prev.description !== next.description ||
      prev.bodyExample !== next.bodyExample)
  ) {
    details.push("contrato o descripción actualizada");
  }

  return details;
};

/** Calcula el changelog entre dos versiones OpenAPI en el cliente. */
export const diffOpenApiSpecs = (
  oldDoc: unknown,
  newDoc: unknown,
  fromVersion: string,
  toVersion: string,
): OpenApiSpecDiff => {
  const oldView = buildOpenApiDocument(oldDoc);
  const newView = buildOpenApiDocument(newDoc);

  const oldMap = new Map(oldView.operations.map((op) => [operationKey(op), op]));
  const newMap = new Map(newView.operations.map((op) => [operationKey(op), op]));

  const entries: OpenApiDiffEntry[] = [];

  for (const [key, nextOp] of newMap) {
    const prevOp = oldMap.get(key);
    if (!prevOp) {
      entries.push({
        kind: "added",
        method: nextOp.method,
        path: nextOp.path,
        summary: nextOp.summary,
        details: [],
      });
      continue;
    }

    if (!prevOp.deprecated && nextOp.deprecated) {
      entries.push({
        kind: "deprecated",
        method: nextOp.method,
        path: nextOp.path,
        summary: nextOp.summary,
        details: describeChanges(prevOp, nextOp),
      });
      continue;
    }

    const changes = describeChanges(prevOp, nextOp);
    if (changes.length > 0) {
      entries.push({
        kind: "modified",
        method: nextOp.method,
        path: nextOp.path,
        summary: nextOp.summary,
        details: changes,
      });
    }
  }

  for (const [key, prevOp] of oldMap) {
    if (!newMap.has(key)) {
      entries.push({
        kind: "removed",
        method: prevOp.method,
        path: prevOp.path,
        summary: prevOp.summary,
        details: [],
      });
    }
  }

  return { fromVersion, toVersion, entries };
};
