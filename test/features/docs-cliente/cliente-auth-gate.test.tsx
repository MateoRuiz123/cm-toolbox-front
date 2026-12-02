import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClienteAuthGate } from "../../../src/features/docs-cliente/auth/cliente-auth-gate";
import * as clienteSession from "../../../src/features/docs-cliente/auth/cliente-session";

const LoginSpyPage = () => {
  const location = useLocation();
  return <p data-testid="login-url">{`${location.pathname}${location.search}`}</p>;
};

describe("ClienteAuthGate", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("en estado error muestra mensaje y botón Reintentar sin redirigir a login", async () => {
    const user = userEvent.setup();
    const sessionSpy = vi
      .spyOn(clienteSession, "ensureClienteSession")
      .mockResolvedValueOnce("error")
      .mockResolvedValueOnce("authenticated");

    render(
      <MemoryRouter initialEntries={["/cliente/docs/api-guias"]}>
        <Routes>
          <Route path="/cliente/login" element={<LoginSpyPage />} />
          <Route
            path="/cliente/*"
            element={
              <ClienteAuthGate>
                <p>contenido protegido</p>
              </ClienteAuthGate>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", {
        name: /no pudimos verificar tu acceso/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/tu sesión no se cerró/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("login-url")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /reintentar/i }));

    expect(await screen.findByText("contenido protegido")).toBeInTheDocument();
    expect(sessionSpy).toHaveBeenCalledTimes(2);
  });

  it("en estado anonymous redirige a /cliente/login preservando returnTo", async () => {
    vi.spyOn(clienteSession, "ensureClienteSession").mockResolvedValue(
      "anonymous",
    );

    render(
      <MemoryRouter initialEntries={["/cliente/docs/api-guias?v=1.2"]}>
        <Routes>
          <Route path="/cliente/login" element={<LoginSpyPage />} />
          <Route
            path="/cliente/*"
            element={
              <ClienteAuthGate>
                <p>contenido protegido</p>
              </ClienteAuthGate>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    const loginSpy = await screen.findByTestId("login-url");
    expect(loginSpy).toHaveTextContent(
      "/cliente/login?returnTo=%2Fcliente%2Fdocs%2Fapi-guias%3Fv%3D1.2",
    );
  });
});
