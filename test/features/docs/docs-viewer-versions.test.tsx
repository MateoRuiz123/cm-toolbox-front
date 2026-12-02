import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as docsApi from "../../../src/features/docs/api/docs-api";
import { DocsViewerPage } from "../../../src/features/docs/docs-viewer-page";

const spec240 = {
  openapi: "3.0.3",
  info: { title: "API de Guías", version: "2.4.0" },
  paths: {
    "/guias": {
      post: { summary: "Crear guía", responses: { "201": { description: "OK" } } },
    },
    "/tracking/eventos": {
      get: { summary: "Eventos", responses: { "200": { description: "OK" } } },
    },
  },
};

const spec231 = {
  openapi: "3.0.3",
  info: { title: "API de Guías", version: "2.3.1" },
  paths: {
    "/guias": {
      post: { summary: "Crear guía", responses: { "201": { description: "OK" } } },
    },
  },
};

const SearchSpy = () => {
  const location = useLocation();
  return <span data-testid="viewer-search">{location.search}</span>;
};

describe("DocsViewerPage (versiones, descargas y changelog)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("permite seleccionar versión con ?v=, desplegar descargas y comparar cambios entre versiones", async () => {
    const user = userEvent.setup();
    vi.spyOn(docsApi, "fetchApiVersions").mockResolvedValue([
      { version: "2.4.0", updatedAt: "2026-10-20T00:00:00.000Z" },
      { version: "2.3.1", updatedAt: "2026-10-12T00:00:00.000Z" },
    ]);
    const fetchOpenApiSpy = vi
      .spyOn(docsApi, "fetchOpenApi")
      .mockImplementation(async (_id, opts) => {
        if (opts && !("aborted" in opts) && opts.version === "2.3.1") {
          return spec231;
        }
        return spec240;
      });

    render(
      <MemoryRouter initialEntries={["/cliente/docs/api-guias"]}>
        <Routes>
          <Route
            path="/cliente/docs/:apiId"
            element={
              <>
                <DocsViewerPage basePath="/cliente/docs" showPublish={false} />
                <SearchSpy />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    const versionButton = await screen.findByRole("button", {
      name: /Versión 2\.4\.0/i,
    });
    await user.click(versionButton);
    await user.click(screen.getByRole("menuitem", { name: /2\.3\.1/i }));

    await waitFor(() => {
      expect(screen.getByTestId("viewer-search")).toHaveTextContent("?v=2.3.1");
    });
    expect(fetchOpenApiSpy).toHaveBeenCalledWith("api-guias", {
      version: "2.3.1",
    });

    // Menú de descargas JSON / YAML / Postman / Markdown
    await user.click(screen.getByRole("button", { name: /Descargar/i }));
    expect(
      screen.getByRole("menuitem", { name: "Descargar OpenAPI (JSON)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Descargar OpenAPI (YAML)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Colección Postman" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Descargar Markdown" }),
    ).toBeInTheDocument();

    // Comparador de changelog
    await user.click(screen.getByRole("button", { name: /Versión 2\.3\.1/i }));
    await user.click(
      screen.getByRole("menuitem", { name: /Comparar versiones/i }),
    );

    expect(
      await screen.findByText(/GET \/tracking\/eventos/),
    ).toBeInTheDocument();
  });
});
