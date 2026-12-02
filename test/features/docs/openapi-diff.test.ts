import { describe, expect, it } from "vitest";
import { diffOpenApiSpecs } from "../../../src/features/docs/openapi-diff";

const specOld = {
  openapi: "3.0.3",
  info: { title: "Guías", version: "2.3.1" },
  paths: {
    "/guias": {
      post: {
        summary: "Crear guía",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: { remitente: { type: "string" } },
              },
            },
          },
        },
        responses: { "201": { description: "OK" } },
      },
    },
    "/guias/{id}/estado": {
      put: {
        summary: "Actualizar estado",
        responses: { "200": { description: "OK" } },
      },
    },
    "/guias/lote": {
      get: {
        summary: "Consultar lote",
        responses: { "200": { description: "OK" } },
      },
    },
  },
};

const specNew = {
  openapi: "3.0.3",
  info: { title: "Guías", version: "2.4.0" },
  paths: {
    "/guias": {
      post: {
        summary: "Crear guía",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  remitente: { type: "string" },
                  peso_kg: { type: "number" },
                },
              },
            },
          },
        },
        responses: { "201": { description: "OK" } },
      },
    },
    "/guias/{id}/estado": {
      put: {
        deprecated: true,
        summary: "Actualizar estado",
        responses: { "200": { description: "OK" } },
      },
    },
    "/tracking/eventos": {
      get: {
        summary: "Eventos de tracking",
        responses: { "200": { description: "OK" } },
      },
    },
  },
};

describe("diffOpenApiSpecs", () => {
  it("detecta endpoints agregados, modificados, deprecados y eliminados", () => {
    const diff = diffOpenApiSpecs(specOld, specNew, "2.3.1", "2.4.0");
    expect(diff.fromVersion).toBe("2.3.1");
    expect(diff.toVersion).toBe("2.4.0");

    expect(diff.entries).toContainEqual({
      kind: "modified",
      method: "POST",
      path: "/guias",
      summary: "Crear guía",
      details: ["campo nuevo peso_kg"],
    });
    expect(diff.entries).toContainEqual({
      kind: "deprecated",
      method: "PUT",
      path: "/guias/{id}/estado",
      summary: "Actualizar estado",
      details: [],
    });
    expect(diff.entries).toContainEqual({
      kind: "added",
      method: "GET",
      path: "/tracking/eventos",
      summary: "Eventos de tracking",
      details: [],
    });
    expect(diff.entries).toContainEqual({
      kind: "removed",
      method: "GET",
      path: "/guias/lote",
      summary: "Consultar lote",
      details: [],
    });
  });
});
