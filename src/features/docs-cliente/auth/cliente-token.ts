import { esAuthBypassActivo } from "@/shared/auth/auth-bypass"
import { safeSessionStorage, safeStorage } from "@/shared/lib/safe-storage"

const LEGACY_TOKEN_KEY = "token_docs_cliente"
const LEGACY_SESION_KEY = "sesion_keycloak_docs_cliente"
const DEV_TOKEN_STORAGE_KEY = "token_docs_cliente_dev"

let inMemoryClienteToken: string | null = null

export const guardarTokenCliente = (token?: string | null): void => {
  const trimmed = token?.trim()
  if (!trimmed) return

  if (esAuthBypassActivo()) {
    inMemoryClienteToken = null
    safeSessionStorage.setItem(DEV_TOKEN_STORAGE_KEY, trimmed)
    return
  }

  inMemoryClienteToken = trimmed
}

export const obtenerTokenCliente = (): string | null => {
  if (esAuthBypassActivo()) {
    return safeSessionStorage.getItem(DEV_TOKEN_STORAGE_KEY)
  }
  return inMemoryClienteToken
}

export const limpiarTokenCliente = (): void => {
  inMemoryClienteToken = null
  safeSessionStorage.removeItem(DEV_TOKEN_STORAGE_KEY)
  safeSessionStorage.removeItem(LEGACY_SESION_KEY)
  safeStorage.removeItem(LEGACY_TOKEN_KEY)
}
