export const DEFAULT_CLIENTE_RETURN_TO = "/cliente/docs"

const DUMMY_ORIGIN = "https://return-to.invalid"
const UNSAFE_CHARS_RE = /[\r\n\t\\]/

/**
 * Valida que `returnTo` sea una ruta interna de la puerta `/cliente/` (distinta de `/cliente/login`)
 * para evitar open redirects. Retorna `fallback` ante cualquier valor inválido o malicioso.
 */
export const sanitizeClienteReturnTo = (
  raw: string | null | undefined,
  fallback = DEFAULT_CLIENTE_RETURN_TO,
): string => {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (
    !trimmed ||
    UNSAFE_CHARS_RE.test(trimmed) ||
    trimmed.startsWith("//") ||
    !trimmed.startsWith("/cliente/")
  ) {
    return fallback
  }

  try {
    const parsed = new URL(trimmed, DUMMY_ORIGIN)
    if (parsed.origin !== DUMMY_ORIGIN) return fallback
    if (!parsed.pathname.startsWith("/cliente/")) return fallback
    if (
      parsed.pathname === "/cliente/login" ||
      parsed.pathname.startsWith("/cliente/login/")
    ) {
      return fallback
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}

export interface BuildClienteLoginUrlOptions {
  readonly returnTo?: string | null
  readonly expired?: boolean
}

/** Construye la URL de `/cliente/login` preservando `returnTo` validado y motivo de expiración. */
export const buildClienteLoginUrl = (
  options?: BuildClienteLoginUrlOptions,
): string => {
  const params = new URLSearchParams()
  const safeReturnTo = sanitizeClienteReturnTo(options?.returnTo)

  if (safeReturnTo !== DEFAULT_CLIENTE_RETURN_TO) {
    params.set("returnTo", safeReturnTo)
  }
  if (options?.expired) {
    params.set("reason", "expired")
  }

  const query = params.toString()
  return query ? `/cliente/login?${query}` : "/cliente/login"
}
