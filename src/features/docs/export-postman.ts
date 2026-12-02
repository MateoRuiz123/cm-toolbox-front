import { buildOpenApiDocument, type OperationView } from "./openapi-document";

export interface PostmanHeader {
  readonly key: string;
  readonly value: string;
}

export interface PostmanItem {
  readonly name: string;
  readonly request: {
    readonly method: string;
    readonly header: readonly PostmanHeader[];
    readonly auth?: {
      readonly type: "bearer";
      readonly bearer: readonly {
        readonly key: "token";
        readonly value: string;
        readonly type: "string";
      }[];
    };
    readonly url: {
      readonly raw: string;
      readonly host: readonly string[];
      readonly path: readonly string[];
      readonly query?: readonly {
        readonly key: string;
        readonly value: string;
        readonly disabled?: boolean;
      }[];
    };
    readonly body?: {
      readonly mode: "raw" | "urlencoded";
      readonly raw?: string;
      readonly urlencoded?: readonly {
        readonly key: string;
        readonly value: string;
        readonly type: "text";
      }[];
      readonly options?: {
        readonly raw: { readonly language: "json" };
      };
    };
    readonly description?: string;
  };
}

export interface PostmanFolder {
  readonly name: string;
  readonly item: readonly PostmanItem[];
}

export interface PostmanCollectionV21 {
  readonly info: {
    readonly name: string;
    readonly description?: string;
    readonly schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json";
  };
  readonly variable: readonly {
    readonly key: string;
    readonly value: string;
    readonly type: "string";
  }[];
  readonly item: readonly PostmanFolder[];
}

const toPostmanItem = (op: OperationView): PostmanItem => {
  const pathSegments = op.path
    .replace(/^\/+/, "")
    .split("/")
    .filter(Boolean)
    .map((segment) => segment.replaceAll(/\{([^}]+)\}/g, ":$1"));

  const queryItems = op.querySamples.map((q) => ({
    key: q.name,
    value: q.sample ?? `{{${q.name}}}`,
    disabled: !q.required && q.sample === undefined,
  }));

  const enabledQueries = queryItems
    .filter((q) => !q.disabled)
    .map((q) => `${encodeURIComponent(q.key)}=${q.value}`);
  const querySuffix =
    enabledQueries.length > 0 ? `?${enabledQueries.join("&")}` : "";

  const rawUrl = `{{baseUrl}}${op.path.replaceAll(/\{([^}]+)\}/g, ":$1")}${querySuffix}`;

  const header: PostmanHeader[] = op.headers
    .filter((h) => h.name.toLowerCase() !== "authorization")
    .map((h) => ({
      key: h.name,
      value: h.name.toLowerCase() === "content-type" && op.bodyMime ? op.bodyMime : "",
    }));

  const hasBody =
    op.bodyRawExample !== null &&
    op.bodyRawExample !== undefined &&
    Boolean(op.bodyMime);

  const body = hasBody
    ? op.bodyMime === "application/x-www-form-urlencoded" &&
      typeof op.bodyRawExample === "object"
      ? {
          mode: "urlencoded" as const,
          urlencoded: Object.entries(
            op.bodyRawExample as Record<string, unknown>,
          ).map(([key, val]) => ({
            key,
            value: String(val),
            type: "text" as const,
          })),
        }
      : {
          mode: "raw" as const,
          raw: op.bodyExample ?? JSON.stringify(op.bodyRawExample, null, 2),
          options: { raw: { language: "json" as const } },
        }
    : undefined;

  return {
    name: op.summary || `${op.method} ${op.path}`,
    request: {
      method: op.method,
      header,
      ...(op.usesBearer
        ? {
            auth: {
              type: "bearer" as const,
              bearer: [
                {
                  key: "token" as const,
                  value: "{{accessToken}}",
                  type: "string" as const,
                },
              ],
            },
          }
        : {}),
      url: {
        raw: rawUrl,
        host: ["{{baseUrl}}"],
        path: pathSegments,
        ...(queryItems.length > 0 ? { query: queryItems } : {}),
      },
      ...(body ? { body } : {}),
      ...(op.description ? { description: op.description } : {}),
    },
  };
};

/** Construye una colección Postman v2.1 con variables `{{baseUrl}}` y `{{accessToken}}`. */
export const buildPostmanCollection = (
  document: unknown,
): PostmanCollectionV21 => {
  const doc = buildOpenApiDocument(document);
  const grouped = new Map<string, PostmanItem[]>();

  for (const op of doc.operations) {
    const primaryTag = op.tags[0] ?? "General";
    const list = grouped.get(primaryTag) ?? [];
    list.push(toPostmanItem(op));
    grouped.set(primaryTag, list);
  }

  return {
    info: {
      name: doc.version ? `${doc.title} (v${doc.version})` : doc.title,
      ...(doc.description ? { description: doc.description } : {}),
      schema:
        "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    variable: [
      { key: "baseUrl", value: doc.serverUrl ?? "", type: "string" },
      { key: "accessToken", value: "", type: "string" },
    ],
    item: Array.from(grouped.entries()).map(([name, item]) => ({ name, item })),
  };
};
