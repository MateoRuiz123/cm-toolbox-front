import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router";
import { ThemeProvider } from "../../../src/app/theme-provider";
import { ConfiguracionPage } from "../../../src/features/configuracion/configuracion-page";
import { PREFERENCIAS_KEYS } from "../../../src/shared/lib/ui-preferences";
import { safeStorage } from "../../../src/shared/lib/safe-storage";

const renderPagina = () =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={["/configuracion"]}>
        <ConfiguracionPage />
      </MemoryRouter>
    </ThemeProvider>,
  );

describe("ConfiguracionPage", () => {
  beforeEach(() => {
    safeStorage.removeItem(PREFERENCIAS_KEYS.SISTEMA);
    safeStorage.removeItem(PREFERENCIAS_KEYS.THEME);
    safeStorage.removeItem(PREFERENCIAS_KEYS.DESCANSO);
    safeStorage.removeItem(PREFERENCIAS_KEYS.MOVIMIENTO);
    safeStorage.removeItem(PREFERENCIAS_KEYS.GCP_ACCOUNT_MODE);
    safeStorage.removeItem(PREFERENCIAS_KEYS.GCP_ACCOUNT_EMAIL);
    delete document.documentElement.dataset.sistema;
    delete document.documentElement.dataset.descanso;
    delete document.documentElement.dataset.movimiento;
    document.documentElement.classList.remove("dark");
  });

  it("muestra controles configurables sin selector o tarjeta de temas alternativos y limpia preferencias legadas", () => {
    safeStorage.setItem(PREFERENCIAS_KEYS.SISTEMA, "visitors");
    document.documentElement.dataset.sistema = "glass";

    renderPagina();

    expect(
      screen.getByRole("heading", { name: /apariencia del toolbox/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/tema oficial activo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/visitors/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/glass spatial/i)).not.toBeInTheDocument();
    expect(document.documentElement.dataset.sistema).toBeUndefined();
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.SISTEMA)).toBe("sigo");
  });

  it("activa y desactiva el descanso visual cálido", async () => {
    const user = userEvent.setup();
    renderPagina();

    const interruptor = screen.getByRole("switch", {
      name: /descanso visual/i,
    });
    expect(interruptor).toHaveAttribute("aria-checked", "false");

    await user.click(interruptor);

    expect(interruptor).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.descanso).toBe("calido");
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.DESCANSO)).toBe("calido");

    await user.click(interruptor);

    expect(document.documentElement.dataset.descanso).toBeUndefined();
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.DESCANSO)).toBe("normal");
  });

  it("activa reducir movimiento en el documento", async () => {
    const user = userEvent.setup();
    renderPagina();

    const interruptor = screen.getByRole("switch", {
      name: /reducir movimiento/i,
    });
    expect(interruptor).toHaveAttribute("aria-checked", "false");

    await user.click(interruptor);

    expect(interruptor).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.movimiento).toBe("reducido");
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.MOVIMIENTO)).toBe("reducido");
  });

  it("permite alternar la experiencia del Hub entre Vista inmersiva y Bento y el switch de bienvenida", async () => {
    safeStorage.removeItem(PREFERENCIAS_KEYS.HUB_LAYOUT);
    const user = userEvent.setup();
    renderPagina();

    const immersiveRadio = screen.getByRole("radio", {
      name: /vista inmersiva/i,
    });
    const bentoRadio = screen.getByRole("radio", { name: /cuadrícula bento/i });
    expect(immersiveRadio).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByText(/ps5|consola/i)).not.toBeInTheDocument();

    await user.click(bentoRadio);
    expect(bentoRadio).toHaveAttribute("aria-checked", "true");
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.HUB_LAYOUT)).toBe("bento");

    expect(
      screen.getByRole("link", { name: /ver pantalla de bienvenida/i }),
    ).toHaveAttribute("href", "/bienvenida");
    expect(
      screen.getByRole("switch", { name: /mostrar pantalla de bienvenida/i }),
    ).toBeInTheDocument();
  });

  it("permite configurar la cuenta de Google para enlaces de GCP en Automático, Cuenta específica y Preguntar siempre", async () => {
    const user = userEvent.setup();
    renderPagina();

    const autoRadio = screen.getByRole("radio", { name: /^automático/i });
    const customRadio = screen.getByRole("radio", {
      name: /cuenta específica/i,
    });
    const askRadio = screen.getByRole("radio", { name: /preguntar siempre/i });

    expect(autoRadio).toHaveAttribute("aria-checked", "true");

    await user.click(customRadio);
    expect(customRadio).toHaveAttribute("aria-checked", "true");
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.GCP_ACCOUNT_MODE)).toBe(
      "custom",
    );

    const emailInput = screen.getByLabelText(
      /correo de google con permisos en el proyecto/i,
    );
    await user.type(emailInput, "Mateo@Coordinadora.com");
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.GCP_ACCOUNT_EMAIL)).toBe(
      "mateo@coordinadora.com",
    );

    await user.click(askRadio);
    expect(askRadio).toHaveAttribute("aria-checked", "true");
    expect(safeStorage.getItem(PREFERENCIAS_KEYS.GCP_ACCOUNT_MODE)).toBe("ask");
  });
});
