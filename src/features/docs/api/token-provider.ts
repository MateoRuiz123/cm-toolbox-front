import { obtenerToken } from "@/shared/auth/token";

type TokenProvider = () => string | null | Promise<string | null>;

let provider: TokenProvider = obtenerToken;

/** Permite a la puerta /cliente inyectar su Bearer (incluso con refresh async) sin mezclar sesiones. */
export const setDocsAuthTokenProvider = (next: TokenProvider): void => {
  provider = next;
};

export const resetDocsAuthTokenProvider = (): void => {
  provider = obtenerToken;
};

export const getDocsAuthToken = async (): Promise<string | null> => provider();
