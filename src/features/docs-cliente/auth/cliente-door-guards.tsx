import { useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router";
import { esAuthBypassActivo } from "@/shared/auth/auth-bypass";
import { limpiarToken, obtenerToken } from "@/shared/auth/token";
import { ClienteShell } from "../cliente-shell";
import { obtenerTokenCliente } from "./cliente-token";

/**
 * CA-C04: sesión interna (Google) no usa la puerta /cliente.
 * En bypass local sí se permite (humo de /cliente/login con admin abierto).
 */
export const BlockInternalOnClienteDoor = ({
  children,
}: {
  readonly children: ReactNode;
}) => {
  const [clearedInternal, setClearedInternal] = useState(false);
  const internalToken = clearedInternal ? null : obtenerToken();
  const clienteToken = obtenerTokenCliente();

  if (clienteToken || !internalToken || esAuthBypassActivo()) {
    return children;
  }

  const handleCloseInternalSession = () => {
    limpiarToken();
    setClearedInternal(true);
  };

  return (
    <ClienteShell>
      <div className="flex min-h-[65vh] items-center justify-center px-4 py-12">
        <section
          style={{ boxShadow: "var(--shadow-panel)" }}
          className="surface w-full max-w-md rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] p-6"
        >
          <h1 className="text-xl font-bold text-[var(--text-body)]">
            Acceso solo para clientes
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Hay una sesión corporativa abierta en este navegador.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleCloseInternalSession}
              className="inline-flex cursor-pointer justify-center rounded-[var(--radius-pill)] bg-[var(--color-action)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--color-action-contrast)] shadow-sm transition hover:bg-[var(--color-action-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
            >
              Cerrar sesión interna y continuar
            </button>
            <Link
              to="/docs"
              className="inline-flex justify-center rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)]"
            >
              Ir a documentación interna
            </Link>
          </div>
        </section>
      </div>
    </ClienteShell>
  );
};

/** CA-C04: token de cliente en rutas del hub → solo /cliente/docs. */
export const RedirectClienteAwayFromHub = ({
  children,
}: {
  readonly children: ReactNode;
}) => {
  if (obtenerTokenCliente()) {
    return <Navigate to="/cliente/docs" replace />;
  }
  return children;
};
