import type Keycloak from "keycloak-js";
import { describe, expect, it } from "vitest";
import {
  enriquecerPerfilDesdeKeycloakProfile,
  extraerIdentidadToken,
} from "../../../src/shared/auth/use-keycloak-auth";

describe("extraerIdentidadToken — autenticación directa Keycloak", () => {
  it("autentica directamente con el email del idToken", () => {
    const keycloak = {
      idTokenParsed: { email: "mrivera@coordinadora.com", terminal: 10 },
      token: "jwt-token-valido",
    } as unknown as Keycloak;

    const resultado = extraerIdentidadToken(keycloak);

    expect(resultado.estadoAuth).toBe("autenticado");
    expect(resultado.email).toBe("mrivera@coordinadora.com");
    expect(resultado.terminal).toBe(10);
  });

  it("permite autenticar si viene preferred_username en vez de email", () => {
    const keycloak = {
      idTokenParsed: { preferred_username: "mrivera", terminal: "42" },
      token: "jwt-token-valido",
    } as unknown as Keycloak;

    const resultado = extraerIdentidadToken(keycloak);

    expect(resultado.estadoAuth).toBe("autenticado");
    expect(resultado.email).toBe("mrivera");
    expect(resultado.terminal).toBe("42");
  });

  it("deja sin_acceso si el token no tiene identidad de usuario", () => {
    const keycloak = {
      idTokenParsed: { terminal: 10 },
      token: "jwt-token-valido",
    } as unknown as Keycloak;

    const resultado = extraerIdentidadToken(keycloak);

    expect(resultado.estadoAuth).toBe("sin_acceso");
    expect(resultado.email).toBe("");
  });

  it("funciona correctamente sin claim de terminal", () => {
    const keycloak = {
      idTokenParsed: { email: "mrivera@coordinadora.com" },
      token: "jwt-token-valido",
    } as unknown as Keycloak;

    const resultado = extraerIdentidadToken(keycloak);

    expect(resultado.estadoAuth).toBe("autenticado");
    expect(resultado.terminal).toBe("");
  });

  it("extrae nombre, foto HTTPS y atributos corporativos del idToken y los enriquece con loadUserProfile/loadUserInfo", () => {
    const keycloak = {
      idTokenParsed: {
        email: "mrivera@coordinadora.com",
        email_verified: true,
        name: "Mateo Rivera",
        given_name: "Mateo",
        family_name: "Rivera",
        picture: "https://lh3.googleusercontent.com/a/avatar-123",
        codigo_empleado: "1029",
        cargo: "Ingeniero Backend",
        terminal: 1,
      },
      token: "jwt-token-valido",
    } as unknown as Keycloak;

    const base = extraerIdentidadToken(keycloak);
    expect(base.perfil).toMatchObject({
      nombreCompleto: "Mateo Rivera",
      primerNombre: "Mateo",
      apellido: "Rivera",
      fotoUrl: "https://lh3.googleusercontent.com/a/avatar-123",
      codigoEmpleado: "1029",
      cargo: "Ingeniero Backend",
      emailVerificado: true,
    });

    const enriquecido = enriquecerPerfilDesdeKeycloakProfile(
      { nombreCompleto: "Mateo Rivera" },
      {
        firstName: "Mateo",
        lastName: "Rivera",
        attributes: {
          cargo: ["Arquitecto TI"],
          compañia: ["Coordinadora Mercantil"],
          codigo_cm: ["9981"],
          codigo_ciudad: ["MDE"],
          terminal: ["10"],
        },
      },
      {
        picture: "http://inseguro.example/foto.png",
      },
    );

    expect(enriquecido.terminal).toBe("10");
    expect(enriquecido.perfil).toMatchObject({
      nombreCompleto: "Mateo Rivera",
      primerNombre: "Mateo",
      apellido: "Rivera",
      cargo: "Arquitecto TI",
      compania: "Coordinadora Mercantil",
      codigoEmpleado: "9981",
      codigoCiudad: "MDE",
      fotoUrl: undefined,
    });
  });
});
