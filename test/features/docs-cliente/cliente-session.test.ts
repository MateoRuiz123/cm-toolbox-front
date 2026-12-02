import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const esAuthBypassMock = vi.fn(() => true);
const mockCreateClienteKeycloak = vi.fn();

vi.mock("@/shared/auth/auth-bypass", () => ({
  esAuthBypassActivo: esAuthBypassMock,
}));

vi.mock("../../../src/features/docs-cliente/auth/cliente-keycloak-client", () => ({
  createClienteKeycloak: () => mockCreateClienteKeycloak(),
}));

const makeJwt = (expSeconds: number): string => {
  const header = btoa(JSON.stringify({ alg: "RS256", typ: "JWT" }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const payload = btoa(JSON.stringify({ sub: "cliente-1", exp: expSeconds }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${header}.${payload}.sig`;
};

describe("cliente-session (bypass)", () => {
  beforeEach(() => {
    vi.resetModules();
    esAuthBypassMock.mockReturnValue(true);
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loginCliente en bypass guarda token de humo en sessionStorage y nunca en localStorage", async () => {
    const { loginCliente, ensureClienteSession } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");
    const { obtenerTokenCliente, limpiarTokenCliente } =
      await import("../../../src/features/docs-cliente/auth/cliente-token");

    expect(await ensureClienteSession()).toBe("anonymous");
    await loginCliente();
    expect(obtenerTokenCliente()).toBe("dev-cliente-token");
    expect(localStorage.getItem("token_docs_cliente")).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(await ensureClienteSession()).toBe("authenticated");
    limpiarTokenCliente();
  });

  it("logoutCliente limpia token en bypass", async () => {
    const { loginCliente, logoutCliente } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");
    const { obtenerTokenCliente } =
      await import("../../../src/features/docs-cliente/auth/cliente-token");

    await loginCliente();
    await logoutCliente();
    expect(obtenerTokenCliente()).toBeNull();
  });
});

describe("cliente-session (OIDC)", () => {
  beforeEach(() => {
    vi.resetModules();
    esAuthBypassMock.mockReturnValue(false);
    sessionStorage.clear();
    localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/");
    vi.restoreAllMocks();
  });

  it("retorna 'error' si kc.init falla y resetea initPromise para permitir reintento", async () => {
    const validToken = makeJwt(Math.floor(Date.now() / 1000) + 300);
    const kc = {
      authenticated: false,
      token: undefined as string | undefined,
      init: vi
        .fn()
        .mockRejectedValueOnce(new Error("Keycloak unreachable"))
        .mockImplementationOnce(async () => {
          kc.authenticated = true;
          kc.token = validToken;
          return true;
        }),
      updateToken: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
    };
    mockCreateClienteKeycloak.mockReturnValue(kc);

    const { ensureClienteSession } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");

    expect(await ensureClienteSession()).toBe("error");
    expect(await ensureClienteSession()).toBe("authenticated");
    expect(kc.init).toHaveBeenCalledTimes(2);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("refresca si el token inicial está vencido y vuelve a 'anonymous' si updateToken falla", async () => {
    const expiredToken = makeJwt(Math.floor(Date.now() / 1000) - 60);
    const kc = {
      authenticated: true,
      token: expiredToken,
      init: vi.fn().mockResolvedValue(true),
      updateToken: vi.fn().mockRejectedValue(new Error("refresh expired")),
      login: vi.fn(),
      logout: vi.fn(),
    };
    mockCreateClienteKeycloak.mockReturnValue(kc);

    const { ensureClienteSession } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");
    const { obtenerTokenCliente } =
      await import("../../../src/features/docs-cliente/auth/cliente-token");

    expect(await ensureClienteSession()).toBe("anonymous");
    expect(kc.updateToken).toHaveBeenCalledWith(30);
    expect(obtenerTokenCliente()).toBeNull();
  });

  it("deduplica refrescos concurrentes en getClienteAccessToken", async () => {
    const validToken = makeJwt(Math.floor(Date.now() / 1000) + 300);
    const refreshedToken = makeJwt(Math.floor(Date.now() / 1000) + 600);
    let resolveUpdate!: (val: boolean) => void;

    const kc = {
      authenticated: true,
      token: validToken,
      init: vi.fn().mockResolvedValue(true),
      updateToken: vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            resolveUpdate = (val) => {
              kc.token = refreshedToken;
              resolve(val);
            };
          }),
      ),
      login: vi.fn(),
      logout: vi.fn(),
    };
    mockCreateClienteKeycloak.mockReturnValue(kc);

    const { ensureClienteSession, getClienteAccessToken } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");

    expect(await ensureClienteSession()).toBe("authenticated");

    const p1 = getClienteAccessToken();
    const p2 = getClienteAccessToken();
    resolveUpdate(true);

    const [t1, t2] = await Promise.all([p1, p2]);
    expect(t1).toBe(refreshedToken);
    expect(t2).toBe(refreshedToken);
    expect(kc.updateToken).toHaveBeenCalledTimes(1);
    expect(kc.updateToken).toHaveBeenCalledWith(30);
  });

  it("redirige a /cliente/login con returnTo y reason=expired cuando falla el refresh en getClienteAccessToken", async () => {
    const validToken = makeJwt(Math.floor(Date.now() / 1000) + 300);
    const kc = {
      authenticated: true,
      token: validToken,
      init: vi.fn().mockResolvedValue(true),
      updateToken: vi.fn().mockRejectedValue(new Error("refresh failed")),
      login: vi.fn(),
      logout: vi.fn(),
    };
    mockCreateClienteKeycloak.mockReturnValue(kc);
    window.history.replaceState({}, "", "/cliente/docs/api-guias?v=1.2.0");

    const { ensureClienteSession, getClienteAccessToken, clienteSessionNav } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");
    const assignSpy = vi
      .spyOn(clienteSessionNav, "assign")
      .mockImplementation(() => {});

    expect(await ensureClienteSession()).toBe("authenticated");
    const token = await getClienteAccessToken();

    expect(token).toBeNull();
    expect(assignSpy).toHaveBeenCalledWith(
      "/cliente/login?returnTo=%2Fcliente%2Fdocs%2Fapi-guias%3Fv%3D1.2.0&reason=expired",
    );
  });

  it("pasa redirectUri sanitizado a kc.login evitando open redirects", async () => {
    const kc = {
      authenticated: false,
      token: undefined,
      init: vi.fn().mockResolvedValue(false),
      updateToken: vi.fn(),
      login: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn(),
    };
    mockCreateClienteKeycloak.mockReturnValue(kc);

    const { loginCliente } =
      await import("../../../src/features/docs-cliente/auth/cliente-session");

    await loginCliente(undefined, "/cliente/docs/api-guias?v=2.0");
    expect(kc.login).toHaveBeenCalledWith({
      redirectUri: `${globalThis.location.origin}/cliente/docs/api-guias?v=2.0`,
    });

    await loginCliente(undefined, "https://evil.com/steal");
    expect(kc.login).toHaveBeenLastCalledWith({
      redirectUri: `${globalThis.location.origin}/cliente/docs`,
    });
  });
});
