import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AccessContext,
  type AccessContextValue,
} from "../../../src/shared/auth/access-context";
import { buildFallbackAccessProfile } from "../../../src/shared/auth/access-types";
import { DocsPage } from "../../../src/features/docs/docs-page";
import { DocsAdminPage } from "../../../src/features/docs/admin/docs-admin-page";
import {
  DocsNewApiPage,
  NewApiForm,
} from "../../../src/features/docs/admin/new-api-form";
import { ClientsPage } from "../../../src/features/docs/admin/clients-page";
import { EditApiForm } from "../../../src/features/docs/admin/edit-api-form";
import * as docsApi from "../../../src/features/docs/api/docs-api";

const makeAccessContext = (canManage: boolean): AccessContextValue => {
  const profile = buildFallbackAccessProfile("user@coordinadora.com");
  return {
    profile: {
      ...profile,
      isSuperAdmin: canManage,
      roleId: canManage ? "admin" : "user",
    },
    roleId: canManage ? "admin" : "user",
    isSuperAdmin: canManage,
    canManageApps: canManage,
    canManageUsers: canManage,
    apps: profile.apps,
    loadingAccess: false,
    isUserBlocked: false,
    blockedMessage: null,
    devImpersonatedEmail: null,
    canAccessApp: () => true,
    canPerformAction: (_appId, action) =>
      action === "manage" ? canManage : true,
    refreshAccess: async () => undefined,
    switchDevUser: async () => undefined,
  };
};

describe("Docs Admin UI & CA-A07", () => {
  beforeEach(() => {
    vi.spyOn(docsApi, "fetchDocsCatalog").mockResolvedValue([]);
    vi.spyOn(docsApi, "fetchAdminClients").mockResolvedValue([
      {
        id: "demo",
        name: "Cliente Demo",
        email: "demo@cliente.com",
        status: "active",
        createdAt: "2026-10-10T00:00:00.000Z",
        updatedAt: "2026-10-10T00:00:00.000Z",
      },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("CA-A07: usuario sin manage no ve 'Nueva documentación' ni 'Clientes' en /docs ni en /docs/admin", async () => {
    render(
      <AccessContext.Provider value={makeAccessContext(false)}>
        <MemoryRouter>
          <DocsPage canManage={false} />
          <DocsAdminPage />
        </MemoryRouter>
      </AccessContext.Provider>,
    );

    await waitFor(() => {
      expect(docsApi.fetchDocsCatalog).toHaveBeenCalled();
    });

    expect(
      screen.queryByRole("link", { name: /Nueva documentación/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Clientes/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Administrar/i }),
    ).not.toBeInTheDocument();
  });

  it("usuario con manage ve accesos a 'Nueva documentación' y 'Clientes' en /docs/admin", () => {
    render(
      <AccessContext.Provider value={makeAccessContext(true)}>
        <MemoryRouter>
          <DocsAdminPage />
        </MemoryRouter>
      </AccessContext.Provider>,
    );

    expect(
      screen.getByRole("heading", { name: /Administración de documentación/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ir a Nueva documentación/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ir a Clientes/i }),
    ).toBeInTheDocument();
  });

  it("ClientsPage crea cliente y muestra activationUrl y copy de éxito", async () => {
    vi.spyOn(docsApi, "createAdminClient").mockResolvedValue({
      id: "900123456",
      name: "Cliente Prueba",
      email: "prueba@cliente.com",
      status: "pending",
      createdAt: "2026-10-23T00:00:00.000Z",
      updatedAt: "2026-10-23T00:00:00.000Z",
      activationUrl:
        "http://localhost:3000/cliente/login?client=900123456&activation_token=abc",
    });

    render(
      <AccessContext.Provider value={makeAccessContext(true)}>
        <MemoryRouter>
          <ClientsPage />
        </MemoryRouter>
      </AccessContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Cliente Demo")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("NIT"), {
      target: { value: "900123456" },
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Cliente Prueba" },
    });
    fireEvent.change(screen.getByLabelText("Correo"), {
      target: { value: "prueba@cliente.com" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Crear y enviar activación/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          /Se envió el enlace para que el cliente cree su contraseña\./i,
        ),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/activation_token=abc/i)).toBeInTheDocument();
  });

  it("EditApiForm carga metadatos y envía PATCH al guardar", async () => {
    vi.spyOn(docsApi, "fetchApiDetail").mockResolvedValue({
      id: "api-demo",
      name: "API Demo",
      description: "Desc original",
      version: "1.0.0",
      updatedAt: "2026-10-10T00:00:00.000Z",
      audiences: ["internal"],
    });
    const patchSpy = vi.spyOn(docsApi, "updateAdminApi").mockResolvedValue({
      id: "api-demo",
      name: "API Demo Renombrada",
      description: "Nueva desc",
      version: "1.0.0",
      updatedAt: "2026-10-23T00:00:00.000Z",
      audiences: ["internal", "client:demo"],
    });

    render(<EditApiForm apiId="api-demo" />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("API Demo")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByDisplayValue("API Demo"), {
      target: { value: "API Demo Renombrada" },
    });
    fireEvent.change(screen.getByDisplayValue("Desc original"), {
      target: { value: "Nueva desc" },
    });
    fireEvent.click(screen.getByLabelText(/Cliente Demo \(client:demo\)/i));
    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith("api-demo", {
        name: "API Demo Renombrada",
        description: "Nueva desc",
        audiences: ["internal", "client:demo"],
      });
    });
    expect(
      screen.getByText(/Documentación actualizada correctamente\./i),
    ).toBeInTheDocument();
  });

  it("DocsNewApiPage crea API nueva y navega a /docs/:apiId", async () => {
    const createSpy = vi.spyOn(docsApi, "createAdminApi").mockResolvedValue({
      id: "api-nueva",
      name: "API Nueva",
      version: "1.0.0",
      updatedAt: "2026-10-23T00:00:00.000Z",
      audiences: ["internal"],
    });

    render(
      <AccessContext.Provider value={makeAccessContext(true)}>
        <MemoryRouter initialEntries={["/docs/admin/nueva"]}>
          <Routes>
            <Route path="/docs/admin/nueva" element={<DocsNewApiPage />} />
            <Route
              path="/docs/:apiId"
              element={<div>Detalle API Creada</div>}
            />
          </Routes>
        </MemoryRouter>
      </AccessContext.Provider>,
    );

    fireEvent.change(screen.getByLabelText(/Nombre \*/i), {
      target: { value: "API Nueva" },
    });

    const file = new File(
      [
        '{"openapi":"3.0.3","info":{"title":"Nueva","version":"1.0.0"},"paths":{}}',
      ],
      "openapi.json",
      { type: "application/json" },
    );
    fireEvent.change(screen.getByLabelText("Archivo OpenAPI"), {
      target: { files: [file] },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Crear documentación/i }),
    );

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
      expect(screen.getByText("Detalle API Creada")).toBeInTheDocument();
    });
  });

  it("EditApiForm muestra el buscador de clientes con menos de 5 clientes y filtra por nombre, NIT o correo", async () => {
    vi.spyOn(docsApi, "fetchAdminClients").mockResolvedValue([
      {
        id: "demo",
        name: "Cliente Demo",
        email: "demo@cliente.com",
        status: "active",
        createdAt: "2026-10-10T00:00:00.000Z",
        updatedAt: "2026-10-10T00:00:00.000Z",
      },
      {
        id: "otro",
        name: "Cliente Otro",
        email: "otro@empresa.co",
        status: "active",
        createdAt: "2026-10-10T00:00:00.000Z",
        updatedAt: "2026-10-10T00:00:00.000Z",
      },
      {
        id: "1020105637",
        name: "Mateo-test",
        email: "mateo@coordinadora.com",
        status: "active",
        createdAt: "2026-10-10T00:00:00.000Z",
        updatedAt: "2026-10-10T00:00:00.000Z",
      },
    ]);
    vi.spyOn(docsApi, "fetchApiDetail").mockResolvedValue({
      id: "api-demo",
      name: "API Demo",
      description: "Desc",
      version: "1.0.0",
      updatedAt: "2026-10-10T00:00:00.000Z",
      audiences: ["internal", "client:1020105637"],
    });

    render(<EditApiForm apiId="api-demo" />);

    const searchInput = await screen.findByLabelText(
      "Filtrar clientes en audiencias",
    );
    expect(screen.getByText("3 de 3 clientes")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "102010" } });
    expect(screen.getByText("1 de 3 clientes")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Mateo-test \(client:1020105637\)/i),
    ).toBeChecked();
    expect(
      screen.queryByLabelText(/Cliente Demo \(client:demo\)/i),
    ).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "otro@empresa.co" } });
    expect(
      screen.getByLabelText(/Cliente Otro \(client:otro\)/i),
    ).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "sin-coincidencias" } });
    expect(screen.getByText("0 de 3 clientes")).toBeInTheDocument();
    expect(
      screen.getByText(/No se encontraron clientes para «sin-coincidencias»\./i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Limpiar búsqueda de clientes" }),
    );
    expect(screen.getByText("3 de 3 clientes")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Cliente Demo \(client:demo\)/i),
    ).toBeInTheDocument();
  });

  it("NewApiForm muestra el buscador de clientes con menos de 5 clientes y estado vacío", async () => {
    vi.spyOn(docsApi, "fetchAdminClients").mockResolvedValue([
      {
        id: "demo",
        name: "Cliente Demo",
        email: "demo@cliente.com",
        status: "active",
        createdAt: "2026-10-10T00:00:00.000Z",
        updatedAt: "2026-10-10T00:00:00.000Z",
      },
      {
        id: "900111222",
        name: "Logística Norte",
        email: "api@logisticanorte.com",
        status: "active",
        createdAt: "2026-10-10T00:00:00.000Z",
        updatedAt: "2026-10-10T00:00:00.000Z",
      },
    ]);

    render(
      <MemoryRouter>
        <NewApiForm />
      </MemoryRouter>,
    );

    const searchInput = await screen.findByLabelText(
      "Filtrar clientes en audiencias",
    );
    expect(screen.getByText("2 de 2 clientes")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "Logística" } });
    expect(screen.getByText("1 de 2 clientes")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Logística Norte \(client:900111222\)/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Cliente Demo \(client:demo\)/i),
    ).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "inexistente" } });
    expect(screen.getByText("0 de 2 clientes")).toBeInTheDocument();
    expect(
      screen.getByText(/No se encontraron clientes para «inexistente»\./i),
    ).toBeInTheDocument();
  });

  it("ClientsPage pide confirmación antes de deshabilitar, limpia activationUrl al crear otro y pagina de 25", async () => {
    const clientesPaginados = Array.from({ length: 30 }, (_, idx) => ({
      id: `900000${String(idx + 1).padStart(2, "0")}`,
      name: `Cliente ${idx + 1}`,
      email: `cliente${idx + 1}@empresa.com`,
      status: "active" as const,
      createdAt: "2026-10-10T00:00:00.000Z",
      updatedAt: "2026-10-10T00:00:00.000Z",
    }));
    vi.spyOn(docsApi, "fetchAdminClients").mockResolvedValue(clientesPaginados);
    const updateStatusSpy = vi
      .spyOn(docsApi, "updateAdminClientStatus")
      .mockResolvedValue({ ...clientesPaginados[0], status: "disabled" });

    let resolverSegundoCliente!: (
      value: Awaited<ReturnType<typeof docsApi.createAdminClient>>,
    ) => void;
    const createSpy = vi
      .spyOn(docsApi, "createAdminClient")
      .mockResolvedValueOnce({
        id: "900999001",
        name: "Primero",
        email: "uno@cliente.com",
        status: "pending",
        createdAt: "2026-10-23T00:00:00.000Z",
        updatedAt: "2026-10-23T00:00:00.000Z",
        activationUrl:
          "http://localhost:3000/cliente/login?client=900999001&activation_token=previo",
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolverSegundoCliente = resolve;
          }),
      );

    render(
      <AccessContext.Provider value={makeAccessContext(true)}>
        <MemoryRouter>
          <ClientsPage />
        </MemoryRouter>
      </AccessContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Cliente 1")).toBeInTheDocument();
    });
    expect(screen.getByText("Mostrando 1–25 de 30")).toBeInTheDocument();
    expect(screen.queryByText("Cliente 26")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Mostrando 26–30 de 30")).toBeInTheDocument();
    expect(screen.getByText("Cliente 26")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Deshabilitar" })[0]);
    expect(updateStatusSpy).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: /¿Deshabilitar a Cliente 26\?/i }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(updateStatusSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole("button", { name: "Deshabilitar" })[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Deshabilitar cliente" }),
    );
    await waitFor(() => {
      expect(updateStatusSpy).toHaveBeenCalledWith("90000026", "disabled");
    });

    fireEvent.change(screen.getByLabelText("NIT"), {
      target: { value: "900999001" },
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Primero" },
    });
    fireEvent.change(screen.getByLabelText("Correo"), {
      target: { value: "uno@cliente.com" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Crear y enviar activación/i }),
    );
    expect(await screen.findByText(/activation_token=previo/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("NIT"), {
      target: { value: "900999002" },
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Segundo" },
    });
    fireEvent.change(screen.getByLabelText("Correo"), {
      target: { value: "dos@cliente.com" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Crear y enviar activación/i }),
    );

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByText(/activation_token=previo/i),
      ).not.toBeInTheDocument();
    });

    resolverSegundoCliente({
      id: "900999002",
      name: "Segundo",
      email: "dos@cliente.com",
      status: "pending",
      createdAt: "2026-10-23T00:00:00.000Z",
      updatedAt: "2026-10-23T00:00:00.000Z",
      activationUrl:
        "http://localhost:3000/cliente/login?client=900999002&activation_token=nuevo",
    });

    expect(await screen.findByText(/activation_token=nuevo/i)).toBeInTheDocument();
  });
});
