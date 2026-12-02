/**
 * Reglas de complejidad de contraseña para activación de clientes.
 *
 * Fuente de verdad: `cm-docs-ms/src/application/services/AdminClientsService.ts`
 * (`assertStrongPassword`). Ni `cm-docs-ms` ni Keycloak exponen actualmente un endpoint
 * público con esta política, por lo que cualquier ajuste allá debe replicarse aquí y
 * validarse con `test/features/docs-cliente/password-policy.test.ts`.
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_SPECIAL_CHAR_RE = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/;

export interface PasswordCheckItem {
  readonly id: "minLength" | "uppercase" | "lowercase" | "number" | "special";
  readonly label: string;
  readonly passed: boolean;
}

export const evaluatePasswordChecks = (
  password: string,
): PasswordCheckItem[] => [
  {
    id: "minLength",
    label: `Mínimo ${PASSWORD_MIN_LENGTH} caracteres`,
    passed: password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: "uppercase",
    label: "Una letra mayúscula (A-Z)",
    passed: /[A-Z]/.test(password),
  },
  {
    id: "lowercase",
    label: "Una letra minúscula (a-z)",
    passed: /[a-z]/.test(password),
  },
  {
    id: "number",
    label: "Un número (0-9)",
    passed: /[0-9]/.test(password),
  },
  {
    id: "special",
    label: "Un carácter especial (!@#$%...)",
    passed: PASSWORD_SPECIAL_CHAR_RE.test(password),
  },
];

export const isPasswordValid = (password: string): boolean =>
  evaluatePasswordChecks(password).every((item) => item.passed);
