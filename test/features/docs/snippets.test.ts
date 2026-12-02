import { beforeEach, describe, expect, it } from "vitest";
import { buildOpenApiDocument } from "../../../src/features/docs/openapi-document";
import {
  generateSnippet,
  readSnippetLanguagePreference,
  writeSnippetLanguagePreference,
} from "../../../src/features/docs/snippets";

const doc = buildOpenApiDocument({
  openapi: "3.0.3",
  info: { title: "Guías", version: "1.0.0" },
  servers: [{ url: "https://api.coordinadora.tech/v2" }],
  security: [{ bearerAuth: [] }],
  paths: {
    "/guias/{id}": {
      post: {
        summary: "Crear guía",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          {
            name: "formato",
            in: "query",
            required: true,
            schema: { type: "string", example: "pdf" },
          },
        ],
        requestBody: {
          content: {
            "application/json": {
              example: { peso: 5, destino: "05001000" },
            },
          },
        },
        responses: { "201": { description: "Creada" } },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
});

const op = doc.operations[0];

describe("snippets generators", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("genera cURL con $ACCESS_TOKEN por defecto y permite opt-in explícito", () => {
    const safeCurl = generateSnippet("curl", {
      operation: op,
      serverUrl: doc.serverUrl,
      token: "secreto-123",
      includeToken: false,
    });
    expect(safeCurl).toContain('export ACCESS_TOKEN="..."');
    expect(safeCurl).toContain("Bearer $ACCESS_TOKEN");
    expect(safeCurl).not.toContain("secreto-123");

    const unsafeOptIn = generateSnippet("curl", {
      operation: op,
      serverUrl: doc.serverUrl,
      token: "secreto-123",
      includeToken: true,
    });
    expect(unsafeOptIn).toContain('export ACCESS_TOKEN="secreto-123"');
  });

  it("genera JavaScript (fetch) con process.env.ACCESS_TOKEN y cuerpo JSON", () => {
    const js = generateSnippet("javascript", {
      operation: op,
      serverUrl: doc.serverUrl,
    });
    expect(js).toContain("await fetch(");
    expect(js).toContain("https://api.coordinadora.tech/v2/guias/<id>?formato=pdf");
    expect(js).toContain("process.env.ACCESS_TOKEN");
    expect(js).toContain('"peso": 5');
  });

  it("genera Python (requests) con os.environ y timeout", () => {
    const py = generateSnippet("python", {
      operation: op,
      serverUrl: doc.serverUrl,
    });
    expect(py).toContain("import requests");
    expect(py).toContain('os.environ.get("ACCESS_TOKEN"');
    expect(py).toContain("requests.post(url, headers=headers, json=payload, timeout=30)");
  });

  it("genera C# (HttpClient) con Environment.GetEnvironmentVariable", () => {
    const cs = generateSnippet("csharp", {
      operation: op,
      serverUrl: doc.serverUrl,
    });
    expect(cs).toContain("using var client = new HttpClient();");
    expect(cs).toContain('Environment.GetEnvironmentVariable("ACCESS_TOKEN")');
    expect(cs).toContain("new StringContent(");
  });

  it("genera Java (HttpClient) con System.getenv", () => {
    const java = generateSnippet("java", {
      operation: op,
      serverUrl: doc.serverUrl,
    });
    expect(java).toContain("HttpClient client = HttpClient.newHttpClient();");
    expect(java).toContain('System.getenv("ACCESS_TOKEN")');
    expect(java).toContain("HttpRequest.BodyPublishers.ofString(");
  });

  it("recuerda el lenguaje preferido en sessionStorage sin lanzar si hay corrupción", () => {
    expect(readSnippetLanguagePreference()).toBe("curl");
    writeSnippetLanguagePreference("python");
    expect(readSnippetLanguagePreference()).toBe("python");
    sessionStorage.setItem("cm-toolbox:docs-snippet-lang", "invalido");
    expect(readSnippetLanguagePreference()).toBe("curl");
  });
});
