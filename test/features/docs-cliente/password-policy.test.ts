import { describe, expect, it } from "vitest";
import {
  evaluatePasswordChecks,
  isPasswordValid,
  PASSWORD_MIN_LENGTH,
} from "../../../src/features/docs-cliente/password-policy";

describe("password-policy (contrato con AdminClientsService.assertStrongPassword)", () => {
  it("mantiene exactamente las 5 reglas mínimas requeridas por cm-docs-ms", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    const emptyChecks = evaluatePasswordChecks("");
    expect(emptyChecks.map((c) => c.id)).toEqual([
      "minLength",
      "uppercase",
      "lowercase",
      "number",
      "special",
    ]);
    expect(emptyChecks.every((c) => !c.passed)).toBe(true);
  });

  it("valida contraseñas fuertes y rechaza cada regla faltante por separado", () => {
    expect(isPasswordValid("ClaveSegura1!")).toBe(true);
    expect(isPasswordValid("Abc1!")).toBe(false);
    expect(isPasswordValid("clavesegura1!")).toBe(false);
    expect(isPasswordValid("CLAVESEGURA1!")).toBe(false);
    expect(isPasswordValid("ClaveSegura!")).toBe(false);
    expect(isPasswordValid("ClaveSegura12")).toBe(false);
  });
});
