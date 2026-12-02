import { describe, expect, it } from "vitest";
import { isJwtExpired } from "../../../src/shared/auth/jwt-expiry";

const encodeBase64Url = (value: string): string =>
  btoa(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const createJwtWithPayload = (payload: Record<string, unknown>): string => {
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = encodeBase64Url(JSON.stringify(payload));
  return `${header}.${body}.signature`;
};

describe("isJwtExpired", () => {
  it("retorna false para un token vigente fuera de la ventana de holgura", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const token = createJwtWithPayload({ exp: nowSec + 120, sub: "demo" });
    expect(isJwtExpired(token, 30)).toBe(false);
  });

  it("retorna true para un token ya vencido", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const token = createJwtWithPayload({ exp: nowSec - 10 });
    expect(isJwtExpired(token, 30)).toBe(true);
  });

  it("retorna true cuando falta menos que skewSeconds para vencer", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const token = createJwtWithPayload({ exp: nowSec + 20 });
    expect(isJwtExpired(token, 30)).toBe(true);
  });

  it("respeta skewSeconds = 0 cuando faltan segundos para vencer", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const token = createJwtWithPayload({ exp: nowSec + 5 });
    expect(isJwtExpired(token, 0)).toBe(false);
  });

  it("retorna true (fail-closed) ante tokens nulos, malformados o sin exp", () => {
    expect(isJwtExpired(null)).toBe(true);
    expect(isJwtExpired(undefined)).toBe(true);
    expect(isJwtExpired("")).toBe(true);
    expect(isJwtExpired("not-a-jwt")).toBe(true);
    expect(isJwtExpired("a.b")).toBe(true);
    expect(isJwtExpired("a.!!!.c")).toBe(true);
    expect(isJwtExpired(createJwtWithPayload({ sub: "no-exp" }))).toBe(true);
    expect(isJwtExpired(createJwtWithPayload({ exp: "1700000000" }))).toBe(
      true,
    );
  });

  it("decodifica payloads base64url con '-' y '_'", () => {
    const nowSec = Math.floor(Date.now() / 1000);
    // Caracteres '?' y '>' producen diferencias en base64url (- y _)
    const token = createJwtWithPayload({
      exp: nowSec + 300,
      note: "???>???>???>",
    });
    expect(isJwtExpired(token)).toBe(false);
  });
});
