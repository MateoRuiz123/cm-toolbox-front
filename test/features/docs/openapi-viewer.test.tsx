import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OpenApiViewer } from "../../../src/features/docs/openapi-viewer";

const spec = {
  openapi: "3.0.3",
  info: {
    title: "Generación de guías",
    version: "2.1.0",
    description: "Alta de guías.",
  },
  servers: [{ url: "https://api-test.coordinadora.tech" }],
  security: [{ bearerAuth: [] }],
  paths: {
    "/oauth/token": {
      post: {
        summary: "Obtener token de acceso",
        security: [{ basicAuth: [] }],
        requestBody: {
          content: {
            "application/x-www-form-urlencoded": {
              schema: {
                type: "object",
                required: ["grant_type"],
                properties: {
                  grant_type: {
                    type: "string",
                    description: "Tipo de flujo OAuth 2.0",
                  },
                },
              },
              example: { grant_type: "client_credentials" },
            },
          },
        },
        responses: {
          "200": { description: "Token emitido" },
        },
      },
    },
    "/clientes/guia": {
      post: {
        summary: "Generar una guía de envío",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["valoracion"],
                properties: {
                  valoracion: {
                    type: "string",
                    description: "Valor declarado del envío",
                  },
                },
              },
              example: { valoracion: "1000.00" },
            },
          },
        },
        responses: {
          "200": { description: "Guía generada" },
          "400": {
            description: "El body no cumple el schema",
            content: {
              "application/json": {
                example: { cause: "El campo valoracion es requerido" },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      basicAuth: { type: "http", scheme: "basic" },
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
};

describe("OpenApiViewer", () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("muestra URL base, $ACCESS_TOKEN por defecto, opt-in para token real, región accesible y fallback de copiado", async () => {
    const user = userEvent.setup();
    render(<OpenApiViewer document={spec} />);

    expect(
      screen.getByRole("heading", { name: "Generación de guías" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("https://api-test.coordinadora.tech"),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/grant_type=client_credentials/).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("valoracion").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Sí").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/El campo valoracion es requerido/),
    ).toBeInTheDocument();

    const bashRegions = screen.getAllByRole("region", { name: "Código bash" });
    expect(bashRegions[0]).toHaveAttribute("tabindex", "0");

    await user.type(screen.getByLabelText("Token de acceso"), "eyJ-prueba");
    expect(
      screen.getByText(/export ACCESS_TOKEN="\.\.\."/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Authorization: Bearer \$ACCESS_TOKEN/).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/eyJ-prueba/)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("checkbox", {
        name: /Incluir mi token en el cURL/i,
      }),
    );
    expect(
      screen.getByText(/export ACCESS_TOKEN="eyJ-prueba"/),
    ).toBeInTheDocument();

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn().mockRejectedValue(new Error("sin permiso")),
      },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    });

    await user.click(screen.getByRole("button", { name: "Copiar URL" }));
    expect(
      await screen.findByRole("button", { name: "No se pudo copiar" }),
    ).toBeInTheDocument();
  });

  it("marca activo en el nav lateral al elemento visible con menor top", () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    class FakeIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe() {}
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    }
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

    render(<OpenApiViewer document={spec} />);

    const authEl = document.getElementById("autenticacion");
    const guiaEl = document.getElementById("post-clientes-guia");
    expect(authEl).not.toBeNull();
    expect(guiaEl).not.toBeNull();

    vi.spyOn(authEl!, "getBoundingClientRect").mockReturnValue({
      top: 220,
    } as DOMRect);
    vi.spyOn(guiaEl!, "getBoundingClientRect").mockReturnValue({
      top: 40,
    } as DOMRect);

    act(() => {
      observerCallback?.(
        [
          {
            target: authEl!,
            isIntersecting: true,
          } as unknown as IntersectionObserverEntry,
          {
            target: guiaEl!,
            isIntersecting: true,
          } as unknown as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      );
    });

    const guiaLink = screen.getByRole("link", {
      name: /\/clientes\/guia/i,
    });
    expect(guiaLink).toHaveAttribute("aria-current", "location");
  });

  it("muestra parámetros path/query, autogenera ejemplo desde schema y filtra endpoints", async () => {
    const user = userEvent.setup();
    const specWithParams = {
      openapi: "3.0.3",
      info: { title: "API Guías", version: "1.0.0" },
      servers: [{ url: "https://api.coordinadora.tech" }],
      paths: {
        "/guias/{codigoRemision}": {
          get: {
            summary: "Consultar guía",
            parameters: [
              {
                name: "codigoRemision",
                in: "path",
                required: true,
                description: "Código único de la guía",
                schema: { type: "string" },
              },
              {
                name: "incluirNovedades",
                in: "query",
                required: false,
                description: "Incluye historial",
                schema: { type: "boolean", example: true },
              },
            ],
            responses: {
              "200": {
                description: "Guía encontrada",
                content: {
                  "application/json": {
                    schema: {
                      type: "object",
                      properties: {
                        estado: { type: "string", example: "ENTREGADA" },
                        peso: { type: "number" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        "/tarifas": {
          post: {
            summary: "Cotizar envío",
            responses: { "200": { description: "OK" } },
          },
        },
      },
    };

    render(<OpenApiViewer document={specWithParams} />);

    expect(screen.getByText("Parámetros de ruta")).toBeInTheDocument();
    expect(screen.getByText("codigoRemision")).toBeInTheDocument();
    expect(screen.getByText("Parámetros de consulta")).toBeInTheDocument();
    expect(screen.getByText("incluirNovedades")).toBeInTheDocument();
    expect(screen.getByText(/Guía encontrada/)).toBeInTheDocument();
    expect(screen.getByText(/"ENTREGADA"/)).toBeInTheDocument();
    expect(
      screen.getByText(/guias\/<codigoRemision>\?incluirNovedades=true/),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("Filtrar endpoints"), "tarifas");
    expect(screen.getAllByText("/tarifas").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("link", { name: /\/guias\/\{codigoRemision\}/i }),
    ).not.toBeInTheDocument();
  });

  it("cambia entre tabs de lenguaje y recuerda la preferencia en sessionStorage", async () => {
    const user = userEvent.setup();
    render(<OpenApiViewer document={spec} />);

    const pythonTabs = screen.getAllByRole("tab", { name: "Python" });
    await user.click(pythonTabs[0]);

    expect(
      screen.getAllByRole("region", { name: "Código python" }).length,
    ).toBeGreaterThan(0);
    expect(sessionStorage.getItem("cm-toolbox:docs-snippet-lang")).toBe(
      "python",
    );
  });

  it("agrupa el nav por tags colapsables, filtra por tag/descripción y muestra badge Deprecado", async () => {
    const user = userEvent.setup();
    const taggedSpec = {
      openapi: "3.0.3",
      info: { title: "API Tagged", version: "1.0.0" },
      paths: {
        "/guias": {
          post: {
            tags: ["Guías"],
            summary: "Crear guía",
            description: "Endpoint principal de alta logistica",
            responses: { "201": { description: "OK" } },
          },
        },
        "/legacy": {
          put: {
            deprecated: true,
            summary: "Operación vieja",
            responses: { "200": { description: "OK" } },
          },
        },
      },
    };

    render(<OpenApiViewer document={taggedSpec} />);

    expect(screen.getByText("Deprecado")).toBeInTheDocument();
    expect(
      screen.getByText(/Endpoint deprecado: evita usarlo/i),
    ).toBeInTheDocument();

    const guiasToggle = screen.getByRole("button", { name: /Guías/i });
    expect(guiasToggle).toHaveAttribute("aria-expanded", "true");
    await user.click(guiasToggle);
    expect(guiasToggle).toHaveAttribute("aria-expanded", "false");

    await user.type(screen.getByLabelText("Filtrar endpoints"), "logistica");
    expect(screen.getByRole("link", { name: /\/guias/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /\/legacy/i }),
    ).not.toBeInTheDocument();
  });

  it("colapsa operaciones por defecto cuando hay >15 y abre la indicada en el hash", () => {
    const manyPaths: Record<string, unknown> = {};
    for (let i = 1; i <= 18; i += 1) {
      manyPaths[`/recursos/item-${i}`] = {
        get: {
          summary: `Consultar item ${i}`,
          description: `Detalle exclusivo del recurso numero ${i}`,
          responses: { "200": { description: "OK" } },
        },
      };
    }

    window.history.replaceState({}, "", "/#get-recursos-item-5");
    render(
      <OpenApiViewer
        document={{
          openapi: "3.0.3",
          info: { title: "API Grande", version: "1.0.0" },
          paths: manyPaths,
        }}
      />,
    );

    expect(
      screen.getByText("Detalle exclusivo del recurso numero 5"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Detalle exclusivo del recurso numero 1"),
    ).not.toBeInTheDocument();
  });
});
