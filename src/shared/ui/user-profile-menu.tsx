import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronRight,
  Hash,
  LogOut,
  MapPin,
  Settings,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import type { PerfilUsuarioCorporativo } from "../auth/types";
import { useMovimientoReducido } from "../lib/use-movimiento-reducido";
import { TransitionLink } from "./transition-link";

interface UserProfileMenuProps {
  readonly email: string;
  readonly terminal: string | number;
  readonly perfil?: PerfilUsuarioCorporativo;
  readonly displayName?: string | null;
  readonly roleLabel: string;
  readonly onLogout: () => void;
}

interface MetadataRow {
  readonly label: string;
  readonly value: string;
  readonly icon: LucideIcon;
  readonly spanFull: boolean;
}

const obtenerIniciales = (nombre: string, email: string): string => {
  const limpio = nombre.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const partes = limpio ? limpio.split(/\s+/).filter(Boolean) : [];
  if (partes.length >= 2) {
    return `${partes[0][0] ?? ""}${partes[1][0] ?? ""}`.toUpperCase();
  }
  if (partes.length === 1 && partes[0].length >= 2) {
    return partes[0].slice(0, 2).toUpperCase();
  }
  const baseCorreo = email.split("@")[0]?.replace(/[^a-zA-Z0-9]/g, "") ?? "";
  return (baseCorreo.slice(0, 2) || "CM").toUpperCase();
};

const isInformativeDisplayName = (
  candidate: string | null | undefined,
  email: string,
): candidate is string => {
  const trimmed = candidate?.trim() ?? "";
  if (!trimmed || trimmed.toLowerCase() === email.trim().toLowerCase()) {
    return false;
  }
  return !trimmed.includes("@");
};

interface AvatarVisualProps {
  readonly fotoUrl?: string;
  readonly mostrarFoto: boolean;
  readonly iniciales: string;
  readonly onFotoError: (url: string) => void;
  readonly sizeClass: string;
  readonly textClass: string;
  readonly ringClass: string;
  readonly dotSizeClass: string;
}

const AvatarVisual = ({
  fotoUrl,
  mostrarFoto,
  iniciales,
  onFotoError,
  sizeClass,
  textClass,
  ringClass,
  dotSizeClass,
}: AvatarVisualProps) => (
  <span aria-hidden="true" className="relative shrink-0">
    <span
      className={`flex ${sizeClass} items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[var(--color-primary)] to-[var(--azul-dark)] ${textClass} font-bold tracking-tight text-white ${ringClass}`}
    >
      {mostrarFoto && fotoUrl ? (
        <img
          src={fotoUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => onFotoError(fotoUrl)}
          className="size-full object-cover"
        />
      ) : (
        iniciales
      )}
    </span>
    <span
      className={`absolute -right-0.5 -bottom-0.5 ${dotSizeClass} rounded-full bg-[var(--state-success)] ring-2 ring-[var(--surface-card)]`}
    />
  </span>
);

/**
 * Chip de usuario en cabecera con avatar (foto Google o iniciales SIGO) y menú desplegable
 * animado con nombre, correo, cargo, compañía, terminal y cierre de sesión.
 */
export const UserProfileMenu = ({
  email,
  terminal,
  perfil,
  displayName,
  roleLabel,
  onLogout,
}: UserProfileMenuProps) => {
  const movimientoReducido = useMovimientoReducido();
  const [open, setOpen] = useState(false);
  const [failedFotoUrl, setFailedFotoUrl] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!email) {
    return null;
  }

  const nombreVisible = isInformativeDisplayName(perfil?.nombreCompleto, email)
    ? perfil.nombreCompleto.trim()
    : isInformativeDisplayName(displayName, email)
      ? displayName.trim()
      : email;

  const iniciales = obtenerIniciales(
    isInformativeDisplayName(nombreVisible, email) ? nombreVisible : "",
    email,
  );
  const fotoUrl = perfil?.fotoUrl;
  const mostrarFoto = Boolean(fotoUrl && failedFotoUrl !== fotoUrl);

  const subtituloChip =
    perfil?.cargo ||
    (terminal ? `Terminal ${terminal}` : undefined) ||
    (nombreVisible !== email ? email : "Coordinadora Mercantil");

  const longRows: MetadataRow[] = [
    perfil?.cargo
      ? {
          label: "Cargo",
          value: perfil.cargo,
          icon: Briefcase,
          spanFull: true,
        }
      : null,
    perfil?.compania
      ? {
          label: "Compañía",
          value: perfil.compania,
          icon: Building2,
          spanFull: true,
        }
      : null,
  ].filter((item): item is MetadataRow => item !== null);

  const compactRows: MetadataRow[] = [
    terminal
      ? {
          label: "Terminal",
          value: String(terminal),
          icon: Terminal,
          spanFull: false,
        }
      : null,
    perfil?.codigoEmpleado
      ? {
          label: "Código",
          value: perfil.codigoEmpleado,
          icon: Hash,
          spanFull: false,
        }
      : null,
    perfil?.codigoCiudad
      ? {
          label: "Ciudad",
          value: perfil.codigoCiudad,
          icon: MapPin,
          spanFull: false,
        }
      : null,
  ].filter((item): item is MetadataRow => item !== null);

  const normalizedCompactRows = compactRows.map((row, index) => {
    const isLastOdd =
      compactRows.length % 2 === 1 && index === compactRows.length - 1;
    return isLastOdd ? { ...row, spanFull: true } : row;
  });

  const metadataRows = [...longRows, ...normalizedCompactRows];

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Cuenta de ${nombreVisible}`}
        title={`${nombreVisible} (${email})`}
        className={`flex cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border py-1 pr-2.5 pl-1 text-left transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] ${
          open
            ? "border-[var(--color-primary)]/60 bg-[var(--surface-sunken)] ring-2 ring-[var(--color-primary)]/15 shadow-sm"
            : "border-[var(--border-default)] bg-[var(--surface-card)]/90 shadow-xs hover:border-[var(--color-primary)]/50 hover:bg-[var(--surface-sunken)] hover:shadow-sm"
        }`}
      >
        <AvatarVisual
          fotoUrl={fotoUrl}
          mostrarFoto={mostrarFoto}
          iniciales={iniciales}
          onFotoError={setFailedFotoUrl}
          sizeClass="size-8"
          textClass="text-[11px]"
          ringClass="ring-2 ring-[var(--color-primary)]/20 shadow-xs"
          dotSizeClass="size-2.5"
        />

        <span className="hidden min-w-0 sm:flex sm:flex-col">
          <span className="flex items-center gap-1.5">
            <span className="max-w-[150px] truncate text-xs font-semibold text-[var(--text-body)]">
              {nombreVisible}
            </span>
            <span className="rounded-full border border-[var(--color-primary)]/25 bg-[var(--color-primary-soft)]/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
              {roleLabel}
            </span>
          </span>
          <span className="max-w-[205px] truncate text-[11px] text-[var(--text-muted)]">
            {subtituloChip}
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 shrink-0 transition-transform duration-200 ${
            open
              ? "rotate-180 text-[var(--color-primary)]"
              : "text-[var(--text-muted)]"
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Perfil de usuario corporativo"
            initial={
              movimientoReducido
                ? { opacity: 0 }
                : { opacity: 0, y: -10, scale: 0.96 }
            }
            animate={
              movimientoReducido
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              movimientoReducido
                ? { opacity: 0 }
                : { opacity: 0, y: -6, scale: 0.97 }
            }
            transition={
              movimientoReducido
                ? { duration: 0 }
                : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }
            }
            style={{ boxShadow: "var(--shadow-24)" }}
            className="surface absolute right-0 z-50 mt-2.5 w-[21rem] max-w-[calc(100vw-2rem)] origin-top-right overflow-hidden rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-dropdown)]/95 backdrop-blur-xl"
          >
            <div
              aria-hidden="true"
              className="h-0.5 w-full bg-gradient-to-r from-[var(--color-primary)] via-[var(--azul-light)] to-[var(--color-accent)] opacity-85"
            />

            <div
              style={{
                backgroundImage:
                  "radial-gradient(110% 110% at 0% 0%, color-mix(in srgb, var(--color-primary) 16%, transparent) 0%, transparent 62%), radial-gradient(85% 95% at 100% 0%, color-mix(in srgb, var(--color-accent) 10%, transparent) 0%, transparent 60%)",
              }}
              className={`flex items-center gap-3.5 p-4 ${
                metadataRows.length > 0
                  ? "border-b border-[var(--border-default)]/80"
                  : ""
              }`}
            >
              <AvatarVisual
                fotoUrl={fotoUrl}
                mostrarFoto={mostrarFoto}
                iniciales={iniciales}
                onFotoError={setFailedFotoUrl}
                sizeClass="size-12"
                textClass="text-sm"
                ringClass="ring-2 ring-[var(--color-primary)]/30 shadow-md"
                dotSizeClass="size-3"
              />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold tracking-tight text-[var(--text-body)]">
                  {nombreVisible}
                </p>
                <p
                  className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[var(--text-muted)]"
                  title={email}
                >
                  <span className="truncate">{email}</span>
                  {perfil?.emailVerificado && (
                    <span
                      title="Correo verificado"
                      aria-label="Correo verificado"
                      className="inline-flex shrink-0 text-[var(--state-success)]"
                    >
                      <BadgeCheck aria-hidden="true" className="size-3.5" />
                    </span>
                  )}
                </p>
                <span className="mt-2 inline-flex items-center rounded-full border border-[var(--color-primary)]/30 bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
                  {roleLabel}
                </span>
              </div>
            </div>

            {metadataRows.length > 0 && (
              <dl className="grid grid-cols-2 gap-2 p-3 text-xs">
                {metadataRows.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <motion.div
                      key={item.label}
                      initial={
                        movimientoReducido ? false : { opacity: 0, y: 4 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        movimientoReducido
                          ? { duration: 0 }
                          : { duration: 0.16, delay: 0.04 + idx * 0.025 }
                      }
                      className={`min-w-0 rounded-[var(--radius-2)] border border-[var(--border-default)]/75 bg-[var(--surface-sunken)]/75 px-3 py-2 transition-colors hover:border-[var(--color-primary)]/30 ${
                        item.spanFull ? "col-span-2" : "col-span-1"
                      }`}
                    >
                      <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <Icon
                          aria-hidden="true"
                          className="size-3 shrink-0 text-[var(--color-primary)]/80"
                        />
                        <span>{item.label}</span>
                      </dt>
                      <dd
                        className={`mt-1 text-xs font-semibold text-[var(--text-body)] ${
                          item.spanFull ? "break-words" : "truncate"
                        }`}
                        title={item.value}
                      >
                        {item.value}
                      </dd>
                    </motion.div>
                  );
                })}
              </dl>
            )}

            <div className="flex flex-col gap-1 border-t border-[var(--border-default)]/80 bg-[var(--surface-sunken)]/35 p-2">
              <TransitionLink
                to="/configuracion"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="group flex items-center gap-2.5 rounded-[var(--radius-2)] px-2.5 py-2 text-xs font-medium text-[var(--text-body)] transition hover:bg-[var(--surface-card)]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-2)] border border-[var(--border-default)]/80 bg-[var(--surface-card)] text-[var(--text-muted)] transition-colors group-hover:border-[var(--color-primary)]/35 group-hover:text-[var(--color-primary)]">
                  <Settings aria-hidden="true" className="size-3.5" />
                </span>
                <span className="flex-1">Preferencias y cuenta GCP</span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)]"
                />
              </TransitionLink>

              <button
                type="button"
                role="menuitem"
                aria-label="Cerrar sesión"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="group flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-2)] px-2.5 py-2 text-left text-xs font-semibold text-[var(--state-error)] transition hover:bg-[var(--alert-error-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-[var(--radius-2)] border border-[var(--state-error)]/20 bg-[var(--alert-error-bg)]/70 text-[var(--state-error)] transition-colors group-hover:border-[var(--state-error)]/35">
                  <LogOut aria-hidden="true" className="size-3.5" />
                </span>
                <span className="flex-1">Cerrar sesión</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
