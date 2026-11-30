import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { AsignarEquipoDespachoInput, ReintentoItemState } from './api/types'
import { CopyButton } from '../../shared/ui/copy-button'

export interface DespachoEditableTarget {
  id_cliente: number
  codigo_despacho: number
  cuenta?: string
  equipo?: string | null
  recibidor?: number | null
  movil?: string | null
  codigosRemision: string[]
}

interface AsignarEquipoDespachoModalProps {
  target: DespachoEditableTarget
  reintentosState: Record<string, ReintentoItemState>
  onGuardar: (input: AsignarEquipoDespachoInput) => Promise<void>
  onReintentarLote: (codigosRemision: string[]) => Promise<void>
  onRediagnosticar?: () => void
  onClose: () => void
}

/** Modal para asignar equipo, recibidor y móvil a nivel de despacho en agw_despachos (solo testing). */
export const AsignarEquipoDespachoModal = ({
  target,
  reintentosState,
  onGuardar,
  onReintentarLote,
  onRediagnosticar,
  onClose,
}: AsignarEquipoDespachoModalProps) => {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const equipoInputId = useId()
  const recibidorInputId = useId()
  const movilInputId = useId()

  const [equipo, setEquipo] = useState(target.equipo ?? '')
  const [recibidor, setRecibidor] = useState(
    target.recibidor !== null && target.recibidor !== undefined ? String(target.recibidor) : '',
  )
  const [movil, setMovil] = useState(target.movil ?? '')
  const [guardandoEquipo, setGuardandoEquipo] = useState(false)
  const [errorEquipo, setErrorEquipo] = useState<string | null>(null)
  const [exitoEquipo, setExitoEquipo] = useState<string | null>(null)
  const [loteIniciado, setLoteIniciado] = useState(false)

  useEffect(() => {
    setEquipo(target.equipo ?? '')
    setRecibidor(
      target.recibidor !== null && target.recibidor !== undefined ? String(target.recibidor) : '',
    )
    setMovil(target.movil ?? '')
    setErrorEquipo(null)
    setExitoEquipo(null)
  }, [target.codigo_despacho, target.id_cliente, target.equipo, target.recibidor, target.movil])

  useEffect(() => {
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [])

  useEffect(() => {
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusableElements = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        )
        if (focusableElements.length === 0) return

        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }

    globalThis.addEventListener('keydown', handleKeyDown)
    return () => globalThis.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const totalGuias = target.codigosRemision.length
  const loadingCount = target.codigosRemision.filter((c) => reintentosState[c]?.status === 'loading').length
  const successCount = target.codigosRemision.filter((c) => reintentosState[c]?.status === 'success').length
  const errorCount = target.codigosRemision.filter((c) => reintentosState[c]?.status === 'error').length
  const procesadasCount = successCount + errorCount
  const estaReintentando = loadingCount > 0

  const handleGuardar = async (e: FormEvent, reintentarLuego: boolean) => {
    e.preventDefault()
    const equipoTrim = equipo.trim()
    const recibidorNum = Number(recibidor.trim())
    if (!equipoTrim) {
      setErrorEquipo('Ingresa un código de equipo válido.')
      return
    }
    if (!Number.isInteger(recibidorNum) || recibidorNum <= 0) {
      setErrorEquipo('El recibidor debe ser un número entero positivo.')
      return
    }

    setGuardandoEquipo(true)
    setErrorEquipo(null)
    setExitoEquipo(null)
    let guardado = false
    try {
      await onGuardar({
        id_cliente: target.id_cliente,
        codigo_despacho: target.codigo_despacho,
        equipo: equipoTrim,
        recibidor: recibidorNum,
        movil: movil.trim() || null,
      })
      guardado = true
      setExitoEquipo('Equipo, recibidor y móvil guardados en agw_despachos.')
    } catch (err) {
      setErrorEquipo(err instanceof Error ? err.message : 'No fue posible actualizar el despacho.')
    } finally {
      setGuardandoEquipo(false)
    }

    if (guardado && reintentarLuego && totalGuias > 0) {
      setLoteIniciado(true)
      void onReintentarLote(target.codigosRemision)
    }
  }

  const labelReintento =
    totalGuias === 1 ? 'Guardar y reintentar guía' : `Guardar y reintentar lote (${totalGuias})`

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-despacho-equipo-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 animate-modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <section
        ref={dialogRef}
        style={{ boxShadow: 'var(--shadow-24)' }}
        className="surface flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius-2)] border border-[var(--border-default)] animate-modal-dialog"
      >
        <header className="flex items-start justify-between border-b border-[var(--border-default)] bg-[var(--surface-sunken)] p-4 sm:px-6 sm:py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
                Solo ambiente Testing
              </span>
              <span className="rounded-[var(--radius-pill)] border border-[var(--color-primary)]/35 bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
                Testing
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <h2
                id="modal-despacho-equipo-title"
                className="font-mono text-xl font-bold tracking-tight text-[var(--text-body)] sm:text-2xl"
              >
                Despacho {target.codigo_despacho}
              </h2>
              <CopyButton text={String(target.codigo_despacho)} className="size-6" />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              CI {target.id_cliente}
              {target.cuenta ? ` · ${target.cuenta}` : ''}
              {` · ${totalGuias} ${totalGuias === 1 ? 'guía' : 'guías'} en este lote`}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar asignación de despacho"
            className="grid size-8 cursor-pointer place-items-center rounded-[var(--radius-1)] text-[var(--text-muted)] transition-colors hover:bg-[var(--border-default)]/30 hover:text-[var(--text-body)]"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor">
              <path d="M18 6 6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </header>

        <form onSubmit={(e) => void handleGuardar(e, true)} className="overflow-y-auto p-4 sm:p-6 space-y-4">
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Actualiza <code className="font-mono text-[var(--text-body)]">agw_despachos</code> una sola vez para
            todas las guías del despacho y, si deseas, re-encola el lote completo a migración.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={equipoInputId} className="block text-[11px] font-bold text-[var(--text-body)]">
                Equipo *
              </label>
              <input
                id={equipoInputId}
                type="text"
                value={equipo}
                onChange={(e) => setEquipo(e.target.value)}
                placeholder="Ej. E001"
                disabled={guardandoEquipo}
                className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1.5 font-mono text-xs text-[var(--text-body)] focus:border-[var(--color-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
              />
            </div>
            <div>
              <label htmlFor={recibidorInputId} className="block text-[11px] font-bold text-[var(--text-body)]">
                Recibidor *
              </label>
              <input
                id={recibidorInputId}
                type="number"
                min={1}
                step={1}
                value={recibidor}
                onChange={(e) => setRecibidor(e.target.value)}
                placeholder="Ej. 1234"
                disabled={guardandoEquipo}
                className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1.5 font-mono text-xs text-[var(--text-body)] focus:border-[var(--color-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
              />
            </div>
            <div>
              <label htmlFor={movilInputId} className="block text-[11px] font-bold text-[var(--text-body)]">
                Móvil
              </label>
              <input
                id={movilInputId}
                type="text"
                value={movil}
                onChange={(e) => setMovil(e.target.value)}
                placeholder="Opcional"
                disabled={guardandoEquipo}
                className="mt-1 w-full rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1.5 font-mono text-xs text-[var(--text-body)] focus:border-[var(--color-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
              />
            </div>
          </div>

          {errorEquipo && (
            <p
              role="alert"
              className="rounded-[var(--radius-1)] border border-[var(--state-error)]/30 bg-[var(--alert-error-bg)] px-3 py-2 text-xs text-[var(--state-error)]"
            >
              {errorEquipo}
            </p>
          )}
          {exitoEquipo && (
            <p
              role="status"
              className="rounded-[var(--radius-1)] border border-[var(--state-success)]/30 bg-[var(--alert-success-bg)] px-3 py-2 text-xs text-[var(--state-success)]"
            >
              {exitoEquipo}
            </p>
          )}

          {estaReintentando && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-[var(--radius-1)] border border-[var(--color-primary)]/30 bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--text-body)]"
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 animate-spin rounded-full border-2 border-[var(--color-primary)]/30 border-t-[var(--color-primary)]"
              />
              Reintentando lote: {procesadasCount}/{totalGuias} guías…
            </p>
          )}

          {!estaReintentando && loteIniciado && procesadasCount > 0 && (
            <div
              role="status"
              className={`space-y-2 rounded-[var(--radius-1)] border px-3 py-2 text-xs ${
                errorCount > 0 && successCount === 0
                  ? 'border-[var(--state-error)]/30 bg-[var(--alert-error-bg)] text-[var(--state-error)]'
                  : 'border-[var(--state-success)]/30 bg-[var(--alert-success-bg)] text-[var(--state-success)]'
              }`}
            >
              <p>
                {`${successCount} ${successCount === 1 ? 'enviada' : 'enviadas'}`}
                {errorCount > 0 ? ` · ${errorCount} con error` : ''}
                {'. Re-diagnostica para confirmar el nuevo estado.'}
              </p>
              {onRediagnosticar && successCount > 0 && (
                <button
                  type="button"
                  onClick={onRediagnosticar}
                  className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--state-success)]/40 bg-[var(--surface-card)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--state-success)] transition hover:bg-[var(--state-success)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
                >
                  Cerrar y re-diagnosticar
                </button>
              )}
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-default)] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {totalGuias > 0 && (
                <button
                  type="submit"
                  disabled={guardandoEquipo || estaReintentando}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--color-accent)] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-accent-contrast)] shadow-xs transition hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] disabled:cursor-wait disabled:opacity-60"
                >
                  {guardandoEquipo
                    ? 'Guardando…'
                    : estaReintentando
                      ? 'Reintentando lote…'
                      : labelReintento}
                </button>
              )}
              <button
                type="button"
                disabled={guardandoEquipo || estaReintentando}
                onClick={(e) => void handleGuardar(e, false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-body)] transition hover:border-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] disabled:cursor-wait disabled:opacity-60"
              >
                Solo guardar
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-body)] transition hover:bg-[var(--surface-sunken)]"
            >
              Cerrar
            </button>
          </footer>
        </form>
      </section>
    </div>,
    document.body,
  )
}
