import { describe, expect, it } from "vitest";
import {
  buildClienteLoginUrl,
  DEFAULT_CLIENTE_RETURN_TO,
  sanitizeClienteReturnTo,
} from "../../../src/features/docs-cliente/auth/cliente-return-to";

describe("cliente-return-to", () => {
  it("acepta rutas internas válidas bajo /cliente/ preservando query y hash", () => {
    expect(
      sanitizeClienteReturnTo("/cliente/docs/api-guias?v=1.2.0#post-guias"),
    ).toBe("/cliente/docs/api-guias?v=1.2.0#post-guias");
    expect(sanitizeClienteReturnTo("/cliente/perfil")).toBe("/cliente/perfil");
  });

  it("rechaza open redirects, rutas externas o bucles a /cliente/login", () => {
    expect(sanitizeClienteReturnTo(null)).toBe(DEFAULT_CLIENTE_RETURN_TO);
    expect(sanitizeClienteReturnTo("")).toBe(DEFAULT_CLIENTE_RETURN_TO);
    expect(sanitizeClienteReturnTo("https://evil.com/cliente/docs")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
    expect(sanitizeClienteReturnTo("//evil.com/cliente/docs")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
    expect(sanitizeClienteReturnTo("/docs/api-guias")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
    expect(sanitizeClienteReturnTo("/cliente/login")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
    expect(sanitizeClienteReturnTo("/cliente/login?reason=expired")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
    expect(sanitizeClienteReturnTo("/cliente/../../docs")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
    expect(sanitizeClienteReturnTo("/cliente/docs\nhttps://evil.com")).toBe(
      DEFAULT_CLIENTE_RETURN_TO,
    );
  });

  it("construye la URL de login con returnTo y reason=expired según corresponda", () => {
    expect(buildClienteLoginUrl()).toBe("/cliente/login");
    expect(buildClienteLoginUrl({ returnTo: "/cliente/docs" })).toBe(
      "/cliente/login",
    );
    expect(
      buildClienteLoginUrl({ returnTo: "/cliente/docs/api-guias?v=2.0" }),
    ).toBe("/cliente/login?returnTo=%2Fcliente%2Fdocs%2Fapi-guias%3Fv%3D2.0");
    expect(
      buildClienteLoginUrl({
        returnTo: "/cliente/docs/api-guias",
        expired: true,
      }),
    ).toBe(
      "/cliente/login?returnTo=%2Fcliente%2Fdocs%2Fapi-guias&reason=expired",
    );
    expect(
      buildClienteLoginUrl({
        returnTo: "https://evil.com",
        expired: true,
      }),
    ).toBe("/cliente/login?reason=expired");
  });
});
