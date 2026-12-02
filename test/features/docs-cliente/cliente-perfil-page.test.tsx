import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClientePerfilPage } from "../../../src/features/docs-cliente/cliente-perfil-page";
import { ClienteProfileProvider } from "../../../src/features/docs-cliente/cliente-profile-context";
import { ClienteShell } from "../../../src/features/docs-cliente/cliente-shell";
import * as docsApi from "../../../src/features/docs/api/docs-api";

const DEMO_PROFILE = {
  id: "demo",
  name: "Cliente Demo",
  email: "integraciones@clientedemo.com",
  status: "active" as const,
  createdAt: "2026-10-10T00:00:00.000Z",
  updatedAt: "2026-10-10T00:00:00.000Z",
};

describe("ClientePerfilPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("deshabilita Guardar sin cambios, muestra badge traducido, permite Descartar y exige confirmar al cambiar correo", async () => {
    const user = userEvent.setup();
    vi.spyOn(docsApi, "fetchClienteProfile").mockResolvedValue(DEMO_PROFILE);
    const updateSpy = vi
      .spyOn(docsApi, "updateClienteProfile")
      .mockResolvedValue({
        ...DEMO_PROFILE,
        name: "Cliente Demo Editado",
        email: "nuevo@clientedemo.com",
        updatedAt: "2026-10-27T00:00:00.000Z",
      });

    render(
      <MemoryRouter>
        <ClienteProfileProvider>
          <ClienteShell onLogout={() => undefined}>
            <ClientePerfilPage />
          </ClienteShell>
        </ClienteProfileProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /Mi perfil/i }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText("Activo")).toBeInTheDocument();

    const saveButton = screen.getByRole("button", { name: /Guardar cambios/i });
    const discardButton = screen.getByRole("button", { name: /Descartar/i });
    expect(saveButton).toBeDisabled();
    expect(discardButton).toBeDisabled();

    const nameInput = screen.getByLabelText(/^Nombre$/i) as HTMLInputElement;
    const emailInput = screen.getByLabelText(/^Correo$/i) as HTMLInputElement;

    await user.clear(nameInput);
    await user.type(nameInput, "Temporal");
    expect(saveButton).toBeEnabled();
    expect(discardButton).toBeEnabled();

    await user.click(discardButton);
    expect(nameInput.value).toBe("Cliente Demo");
    expect(saveButton).toBeDisabled();

    await user.clear(nameInput);
    await user.type(nameInput, "Cliente Demo Editado");
    await user.clear(emailInput);
    await user.type(emailInput, "nuevo@clientedemo.com");

    expect(
      screen.getByText(
        /Este correo se usa para contacto y acceso\. Se te pedirá confirmar el cambio\./i,
      ),
    ).toBeInTheDocument();

    await user.click(saveButton);
    expect(updateSpy).not.toHaveBeenCalled();

    const confirmBtn = await screen.findByRole("button", {
      name: /Confirmar cambio de correo/i,
    });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({
        name: "Cliente Demo Editado",
        email: "nuevo@clientedemo.com",
      });
    });

    expect(screen.getByRole("status")).toHaveTextContent(/Perfil actualizado/i);
    // Verifica propagación reactiva al header de ClienteShell sin CustomEvent
    expect(screen.getByText("nuevo@clientedemo.com")).toBeInTheDocument();
    expect(saveButton).toBeDisabled();
  }, 10_000);
});
