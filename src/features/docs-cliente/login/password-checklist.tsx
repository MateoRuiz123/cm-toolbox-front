import type { PasswordCheckItem } from "../password-policy";

export const PasswordChecklist = ({
  checks,
}: {
  readonly checks: readonly PasswordCheckItem[];
}) => {
  const passedCount = checks.filter((c) => c.passed).length;
  const allPassed = passedCount === checks.length;

  return (
    <div className="mt-2.5 rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-sunken)]/70 p-3">
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[var(--text-muted)]">
          Seguridad de contraseña
        </span>
        <span
          className={`font-bold ${
            allPassed
              ? "text-[var(--state-success)]"
              : passedCount >= 3
                ? "text-[var(--state-warning)]"
                : "text-[var(--text-muted)]"
          }`}
        >
          {passedCount}/{checks.length} requisitos
        </span>
      </div>

      <div aria-hidden="true" className="mb-2.5 grid grid-cols-5 gap-1">
        {checks.map((check, idx) => {
          const active = idx < passedCount;
          const barColor = !active
            ? "bg-[var(--border-default)]"
            : allPassed
              ? "bg-[var(--state-success)]"
              : passedCount >= 3
                ? "bg-[var(--state-warning)]"
                : "bg-[var(--state-error)]";
          return (
            <span
              key={check.id}
              className={`h-1.5 rounded-full transition-colors duration-200 ${barColor}`}
            />
          );
        })}
      </div>

      <ul aria-label="Requisitos de contraseña" className="space-y-1 text-[11px]">
        {checks.map((check) => (
          <li
            key={check.id}
            data-passed={check.passed ? "true" : "false"}
            className={`flex items-center gap-1.5 transition-colors ${
              check.passed
                ? "font-medium text-[var(--state-success)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="size-3.5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {check.passed ? (
                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
              ) : (
                <circle cx="8" cy="8" r="5" />
              )}
            </svg>
            <span>{check.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
