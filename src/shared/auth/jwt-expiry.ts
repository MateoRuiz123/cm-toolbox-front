const BASE64URL_PAD = 4

const decodeBase64Url = (segment: string): string | null => {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/")
    const remainder = normalized.length % BASE64URL_PAD
    const padded =
      remainder === 0
        ? normalized
        : `${normalized}${"=".repeat(BASE64URL_PAD - remainder)}`
    return atob(padded)
  } catch {
    return null
  }
}

/**
 * Decodifica el payload JWT (sin verificar firma) y determina si venció o vence
 * dentro de `skewSeconds`. Fail-closed: tokens malformados o sin `exp` retornan `true`.
 */
export const isJwtExpired = (
  token: string | null | undefined,
  skewSeconds = 30,
): boolean => {
  if (!token) return true
  const parts = token.split(".")
  if (parts.length !== 3 || !parts[1]) return true

  const decoded = decodeBase64Url(parts[1])
  if (!decoded) return true

  try {
    const payload = JSON.parse(decoded) as { readonly exp?: unknown }
    if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
      return true
    }
    const effectiveSkew = Number.isFinite(skewSeconds)
      ? Math.max(0, skewSeconds)
      : 30
    return Date.now() / 1000 >= payload.exp - effectiveSkew
  } catch {
    return true
  }
}
