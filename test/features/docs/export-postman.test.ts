import { describe, expect, it } from "vitest";
import { buildPostmanCollection } from "../../../src/features/docs/export-postman";
import { toYaml } from "../../../src/features/docs/export-yaml";

const spec = {
  openapi: "3.0.3",
  info: {
    title: "API Guías",
    version: "2.4.0",
    description: "Servicios de guías",
  },
  servers: [{ url: "https://api.coordinadora.com/guias/v2" }],
  security: [{ bearerAuth: [] }],
  paths: {
    "/guias": {
      post: {
        tags: ["Guías"],
        summary: "Crear guía",
        requestBody: {
          content: {
            "application/json": {
              example: { peso_kg: 2.5 },
            },
          },
        },
        responses: { "201": { description: "OK" } },
      },
    },
    "/health": {
      get: {
        summary: "Salud",
        security: [],
        responses: { "200": { description: "OK" } },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
};

describe("export-postman y export-yaml", () => {
  it("construye colección Postman v2.1 con variables {{baseUrl}} y {{accessToken}} agrupada por tags", () => {
    const col = buildPostmanCollection(spec);
    expect(col.info.schema).toBe(
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    );
    expect(col.info.name).toBe("API Guías (v2.4.0)");
    expect(col.variable).toEqual([
      {
        key: "baseUrl",
        value: "https://api.coordinadora.com/guias/v2",
        type: "string",
      },
      { key: "accessToken", value: "", type: "string" },
    ]);

    expect(col.item.map((folder) => folder.name)).toEqual(["Guías", "General"]);
    const postGuias = col.item[0].item[0];
    expect(postGuias.request.method).toBe("POST");
    expect(postGuias.request.url.raw).toBe("{{baseUrl}}/guias");
    expect(postGuias.request.auth?.bearer[0].value).toBe("{{accessToken}}");
    expect(postGuias.request.body?.raw).toContain('"peso_kg": 2.5');
  });

  it("serializa OpenAPI a YAML legible con listas, objetos y booleanos", () => {
    const yaml = toYaml(spec);
    expect(yaml).toContain("openapi: 3.0.3");
    expect(yaml).toContain('title: "API Guías"');
    expect(yaml).toContain("peso_kg: 2.5");
    expect(yaml).toContain('- "Guías"');
  });
});
