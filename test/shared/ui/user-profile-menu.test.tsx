import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { UserProfileMenu } from "../../../src/shared/ui/user-profile-menu";

describe("UserProfileMenu", () => {
  it("muestra iniciales, nombre y rol, abre el menú con atributos y dispara logout", async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <MemoryRouter>
        <UserProfileMenu
          email="mrivera@coordinadora.com"
          terminal={1}
          roleLabel="Administrador"
          perfil={{
            nombreCompleto: "Mateo Rivera",
            cargo: "Líder Técnico TI",
            compania: "Coordinadora Mercantil",
            codigoEmpleado: "1029",
            codigoCiudad: "05001",
            emailVerificado: true,
          }}
          onLogout={onLogout}
        />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole("button", {
      name: /cuenta de mateo rivera/i,
    });
    expect(trigger).toHaveTextContent("MR");
    expect(trigger).toHaveTextContent("Mateo Rivera");
    expect(trigger).toHaveTextContent("Administrador");

    await user.click(trigger);

    const menu = screen.getByRole("menu", {
      name: /perfil de usuario corporativo/i,
    });
    expect(menu).toHaveTextContent("mrivera@coordinadora.com");
    expect(menu).toHaveTextContent("Líder Técnico TI");
    expect(menu).toHaveTextContent("Coordinadora Mercantil");
    expect(menu).toHaveTextContent("1029");
    expect(menu).toHaveTextContent("05001");
    expect(screen.getByLabelText(/correo verificado/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: /cerrar sesión/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("cambia a iniciales si la foto de Google falla al cargar", () => {
    render(
      <MemoryRouter>
        <UserProfileMenu
          email="ana@coordinadora.com"
          terminal=""
          roleLabel="Operador"
          perfil={{
            nombreCompleto: "Ana Gómez",
            fotoUrl: "https://lh3.googleusercontent.com/a/broken-avatar",
          }}
          onLogout={vi.fn()}
        />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole("button", {
      name: /cuenta de ana g[oó]mez/i,
    });
    const img = trigger.querySelector("img");
    expect(img).not.toBeNull();
    if (img) {
      fireEvent.error(img);
    }
    expect(trigger.querySelector("img")).toBeNull();
    expect(trigger).toHaveTextContent("AG");
  });
});
