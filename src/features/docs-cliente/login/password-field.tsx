import { useState } from "react";

interface PasswordFieldProps {
  readonly id: string;
  readonly label: string;
  readonly toggleFieldLabel: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly placeholder?: string;
  readonly minLength?: number;
  readonly required?: boolean;
}

const AnimatedEyeButton = ({
  visible,
  onToggle,
  fieldLabel,
}: {
  readonly visible: boolean;
  readonly onToggle: () => void;
  readonly fieldLabel: string;
}) => (
  <button
    type="button"
    aria-label={visible ? `Ocultar ${fieldLabel}` : `Mostrar ${fieldLabel}`}
    aria-pressed={visible}
    onClick={onToggle}
    className="absolute inset-y-0 right-1.5 my-auto flex size-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-card)] hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4.5 overflow-visible"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
        className="transition-all duration-200 ease-out"
      />
      <circle
        cx="12"
        cy="12"
        r="3"
        className={`origin-center transition-all duration-200 ease-out ${
          visible ? "scale-100 opacity-100" : "scale-75 opacity-60"
        }`}
      />
      <path
        d="M3 3l18 18"
        strokeDasharray="26"
        strokeDashoffset={visible ? 26 : 0}
        className="transition-all duration-200 ease-out"
      />
    </svg>
  </button>
);

export const PasswordField = ({
  id,
  label,
  toggleFieldLabel,
  value,
  onChange,
  placeholder,
  minLength,
  required = true,
}: PasswordFieldProps) => {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-bold text-[var(--text-body)]"
      >
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          minLength={minLength}
          required={required}
          placeholder={placeholder}
          className="w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] py-2 pl-3 pr-11 text-sm text-[var(--text-body)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
        />
        <AnimatedEyeButton
          visible={visible}
          fieldLabel={toggleFieldLabel}
          onToggle={() => setVisible((prev) => !prev)}
        />
      </div>
    </div>
  );
};
