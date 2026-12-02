import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { safeSessionStorage, safeStorage } from "@/shared/lib/safe-storage";
import {
  DocsApiError,
  activateClientAccount,
  claimClientActivationLink,
} from "../../docs/api/docs-api";
import { loginCliente } from "../auth/cliente-session";
import { evaluatePasswordChecks } from "../password-policy";

const USED_TOKENS_STORAGE_KEY = "cm-toolbox:used-activation-tokens";

const readUsedTokens = (): string[] => {
  safeStorage.removeItem(USED_TOKENS_STORAGE_KEY);
  try {
    const raw = safeSessionStorage.getItem(USED_TOKENS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
};

const hashActivationToken = async (token: string): Promise<string> => {
  const bytes = new Uint8Array(new TextEncoder().encode(token));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
};

const isTokenMarkedUsed = async (token: string): Promise<boolean> => {
  try {
    const hash = await hashActivationToken(token);
    return readUsedTokens().includes(hash);
  } catch {
    return false;
  }
};

const markTokenUsed = async (token: string): Promise<void> => {
  try {
    const hash = await hashActivationToken(token);
    const current = readUsedTokens();
    if (current.includes(hash)) return;
    safeSessionStorage.setItem(
      USED_TOKENS_STORAGE_KEY,
      JSON.stringify([...current.slice(-49), hash]),
    );
  } catch {
    // Si Web Crypto falla, se delega la invalidación de un solo uso al backend.
  }
};

export interface ActivationLinkInfo {
  readonly client: string;
  readonly token: string;
  readonly expiresAtRaw: string | null;
  readonly expired: boolean;
  readonly expiresLabel: string | null;
}

export const useActivationFlow = ({
  searchParams,
  returnTo,
  onActivated,
}: {
  readonly searchParams: URLSearchParams;
  readonly returnTo: string;
  readonly onActivated: (destination: string) => void;
}) => {
  const [mountNowMs] = useState(() => Date.now());
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightOpenClaimsRef = useRef(
    new Map<string, Promise<{ readonly valid: boolean; readonly claimToken?: string }>>(),
  );

  const activationState = useMemo<ActivationLinkInfo | null>(() => {
    const client = searchParams.get("client")?.trim();
    const token = searchParams.get("activation_token")?.trim();
    const expiresAtRaw = searchParams.get("expires_at")?.trim() ?? null;
    if (!client || !token) return null;
    const expiresDate = expiresAtRaw ? new Date(expiresAtRaw) : null;
    const isValidDate =
      expiresDate !== null && !Number.isNaN(expiresDate.getTime());
    const expired = isValidDate && expiresDate.getTime() < mountNowMs;
    return {
      client,
      token,
      expiresAtRaw,
      expired,
      expiresLabel: isValidDate ? expiresDate.toLocaleString("es-CO") : null,
    };
  }, [mountNowMs, searchParams]);

  const [openResult, setOpenResult] = useState<{
    readonly token: string;
    readonly valid: boolean;
    readonly claimToken: string | null;
  } | null>(null);

  const resolvedForCurrentToken =
    activationState && openResult?.token === activationState.token
      ? openResult
      : null;
  const linkUsed = Boolean(
    activationState &&
      !activationState.expired &&
      resolvedForCurrentToken !== null &&
      !resolvedForCurrentToken.valid,
  );
  const validatingLink = Boolean(
    activationState &&
      !activationState.expired &&
      resolvedForCurrentToken === null,
  );
  const claimToken = resolvedForCurrentToken?.claimToken ?? null;

  const passwordChecks = useMemo(
    () => evaluatePasswordChecks(password),
    [password],
  );

  useEffect(() => {
    if (!activationState || activationState.expired) {
      return;
    }

    const token = activationState.token;
    const cacheKey = `${activationState.client}|${token}`;
    const claimsMap = inFlightOpenClaimsRef.current;

    let cancelled = false;
    void isTokenMarkedUsed(token).then((alreadyUsed) => {
      if (cancelled) return;
      if (alreadyUsed) {
        setOpenResult({ token, valid: false, claimToken: null });
        return;
      }

      let pending = claimsMap.get(cacheKey);
      if (!pending) {
        pending = claimClientActivationLink({
          clientId: activationState.client,
          activationToken: token,
          expiresAt: activationState.expiresAtRaw,
        }).finally(() => {
          claimsMap.delete(cacheKey);
        });
        claimsMap.set(cacheKey, pending);
      }

      void pending
        .then(async (res) => {
          await markTokenUsed(token);
          if (cancelled) return;
          setOpenResult({
            token,
            valid: Boolean(res?.valid),
            claimToken: res?.claimToken ?? null,
          });
        })
        .catch(async () => {
          await markTokenUsed(token);
          if (cancelled) return;
          setOpenResult({ token, valid: false, claimToken: null });
        });
    });

    return () => {
      cancelled = true;
    };
  }, [activationState]);

  const handleActivate = async (event: FormEvent) => {
    event.preventDefault();
    if (!activationState || linkUsed) return;
    setError(null);

    const firstFailed = passwordChecks.find((c) => !c.passed);
    if (firstFailed) {
      setError(`La contraseña debe cumplir: ${firstFailed.label}.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      await activateClientAccount({
        clientId: activationState.client,
        activationToken: activationState.token,
        claimToken,
        expiresAt: activationState.expiresAtRaw,
        password,
      });
      await markTokenUsed(activationState.token);
      await loginCliente(activationState.client, returnTo);
      onActivated(returnTo);
    } catch (err) {
      setError(
        err instanceof DocsApiError
          ? err.message
          : "No fue posible activar la cuenta. Verifica el enlace.",
      );
    } finally {
      setLoading(false);
    }
  };

  return {
    activationState,
    validatingLink,
    linkUsed,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    passwordChecks,
    loading,
    error,
    clearError: () => setError(null),
    handleActivate,
  };
};
