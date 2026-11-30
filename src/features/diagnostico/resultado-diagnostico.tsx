import { useId, useMemo, useState } from 'react'
import { useAccess } from '../../shared/auth/access-context'
import { env } from '../../shared/lib/env'
import {
  asignarEquipoDespachoTesting,
  reintentarMigracionGuia,
} from './api/diagnostico-api'
import {
  guardarPreferenciaVista,
  obtenerPreferenciaVista,
  type ModoVista,
} from '../../shared/lib/ui-preferences'
import type {
  AsignarEquipoDespachoInput,
  AsignarEquipoDespachoOutput,
  DiagnosticoOutput,
  GuiaDiagnostico,
  ItemDiagnostico,
  ReintentoItemState,
} from './api/types'
import { VeredictoBadge } from './veredicto-badge'
import { CopyButton } from '../../shared/ui/copy-button'
import { AnimatedCounter } from './animated-counter'
import { AsignarEquipoDespachoModal, type DespachoEditableTarget } from './asignar-equipo-despacho-modal'
import { CheckRow } from './check-row'
import { GuiaDetalleModal } from './guia-detalle-modal'
import { GuiaGalleryCard } from './guia-gallery-card'

const idGuia = (itemIndex: number, guia: GuiaDiagnostico) => `${itemIndex}:${guia.codigo_remision}`

const etiquetaItem = (item: ItemDiagnostico) =>
  item.origen === 'despacho' ? `Despacho ${item.codigo_despacho}` : `Remisión ${item.codigo_remision}`

/** Abre por defecto guías con falla o resultado único en la vista lista. */
const guiasAbiertasPorDefecto = (data: DiagnosticoOutput): Set<string> => {
  const total = data.items.reduce((suma, item) => suma + item.guias.length, 0)
  return new Set(
    data.items.flatMap((item, itemIndex) =>
      item.guias
        .filter((guia) => total === 1 || guia.veredicto !== 'OK')
        .map((guia) => idGuia(itemIndex, guia)),
    ),
  )
}

const Chevron = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    className="size-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-out group-open:rotate-90"
  >
    <path d="m9 6 6 6-6 6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const keyDespacho = (idCliente?: number, codigoDespacho?: number) =>
  idCliente && codigoDespacho ? `${idCliente}:${codigoDespacho}` : null

const construirTargetDespacho = (
  item: ItemDiagnostico,
  codigosOverride?: string[],
): DespachoEditableTarget | null => {
  if (!item.id_cliente || !item.codigo_despacho || item.codigo_despacho <= 0) return null
  let codigosRemision: string[]
  if (codigosOverride) {
    codigosRemision = codigosOverride
  } else {
    const pendientes = item.guias.filter((g) => g.veredicto !== 'OK').map((g) => g.codigo_remision)
    codigosRemision = pendientes.length > 0 ? pendientes : item.guias.map((g) => g.codigo_remision)
  }
  return {
    id_cliente: item.id_cliente,
    codigo_despacho: item.codigo_despacho,
    cuenta: item.cuenta,
    equipo: item.equipo,
    recibidor: item.recibidor,
    movil: item.movil,
    codigosRemision,
  }
}

const despachoTieneEquipoYRecibidor = (item: ItemDiagnostico) =>
  Boolean(item.equipo?.trim()) &&
  item.recibidor !== null &&
  item.recibidor !== undefined &&
  item.recibidor > 0

interface GuiaCardProps {
  guia: GuiaDiagnostico
  item: ItemDiagnostico
  open: boolean
  selected: boolean
  canRemigrate: boolean
  canEditDespachoTesting: boolean
  ocultarAsignarEquipoEnTarjeta?: boolean
  reintentoState?: ReintentoItemState
  onToggle: (open: boolean) => void
  onToggleSelect: (selected: boolean) => void
  onReintentar: (codigoRemision: string) => void
  onOpenAsignarEquipo: () => void
}

const GuiaCard = ({
  guia,
  item,
  open,
  selected,
  canRemigrate,
  canEditDespachoTesting,
  ocultarAsignarEquipoEnTarjeta = false,
  reintentoState,
  onToggle,
  onToggleSelect,
  onReintentar,
  onOpenAsignarEquipo,
}: GuiaCardProps) => {
  const fallidos = guia.checks.filter((check) => check.resultado === 'no_cumple').length
  const resumenChecks =
    guia.checks.length === 0
      ? 'Sin checks'
      : fallidos > 0
        ? `${fallidos} de ${guia.checks.length} no cumplen`
        : `${guia.checks.length} checks cumplen`

  const faltaEquipoORecibidor = guia.checks.some(
    (check) => check.id === 'gate_equipo_recibidor' && check.resultado === 'no_cumple',
  )
  const mostrarAsignarEquipo =
    !ocultarAsignarEquipoEnTarjeta &&
    canEditDespachoTesting &&
    canRemigrate &&
    faltaEquipoORecibidor &&
    Boolean(item.id_cliente) &&
    item.codigo_despacho !== undefined &&
    item.codigo_despacho > 0

  const esNoOk = guia.veredicto !== 'OK'
  const isLoading = reintentoState?.status === 'loading'
  const isSuccess = reintentoState?.status === 'success'
  const isError = reintentoState?.status === 'error'

  return (
    <details
      open={open}
      onToggle={(event) => onToggle(event.currentTarget.open)}
      style={{ boxShadow: 'var(--shadow-1)' }}
      className={`surface group overflow-hidden rounded-[var(--radius-2)] border transition-colors ${
        selected ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]' : 'border-[var(--border-default)]'
      }`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 sm:gap-4 sm:px-5 sm:py-4 hover:bg-[var(--surface-sunken)]/40 transition-colors">
        <input
          type="checkbox"
          checked={selected}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onToggleSelect(e.target.checked)}
          aria-label={`Seleccionar remisión ${guia.codigo_remision}`}
          className="size-4 cursor-pointer rounded-[2px] border-[var(--border-default)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
        />
        <Chevron />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Remisión</span>
            <div className="flex items-center gap-1.5">
              <h3 className="font-mono text-sm font-bold tracking-tight text-[var(--text-body)] sm:text-base">
                {guia.codigo_remision}
              </h3>
              <CopyButton text={guia.codigo_remision} />
            </div>
            {item.origen === 'remision' && item.codigo_despacho !== undefined && item.codigo_despacho > 0 && (
              <span
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-body)]"
              >
                <span>Despacho {item.codigo_despacho}</span>
                <CopyButton text={String(item.codigo_despacho)} />
              </span>
            )}
          </div>
          {guia.resumen && (
            <p
              className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)] group-hover:text-[var(--text-body)] transition-colors"
              title={guia.resumen}
            >
              {guia.resumen}
            </p>
          )}
        </div>

        {/* Botón individual de reintento en naranja Coordinadora */}
        {esNoOk && (
          <button
            type="button"
            disabled={isLoading || !canRemigrate}
            title={
              !canRemigrate
                ? 'Tu perfil tiene acceso de solo lectura. No tienes permiso para re-encolar guías.'
                : undefined
            }
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onReintentar(guia.codigo_remision)
            }}
            className={`hidden cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors sm:flex ${
              isSuccess
                ? 'border border-[var(--state-success)]/40 bg-[var(--alert-success-bg)] text-[var(--state-success)]'
                : isError
                  ? 'border border-[var(--state-error)]/40 bg-[var(--alert-error-bg)] text-[var(--state-error)]'
                  : 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)] hover:bg-[var(--color-accent-hover)] shadow-sm'
            } disabled:cursor-wait disabled:opacity-60`}
          >
            {isLoading && (
              <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current/30 border-t-current" />
            )}
            {isLoading ? (
              'Reintentando…'
            ) : isSuccess ? (
              <span className="inline-flex items-center gap-1">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor">
                  <path d="M5 13l4 4L19 7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>Enviada</span>
              </span>
            ) : (
              'Reintentar'
            )}
          </button>
        )}

        <span className="hidden shrink-0 text-xs text-[var(--text-muted)] md:inline">{resumenChecks}</span>
        <VeredictoBadge veredicto={guia.veredicto} />
      </summary>

      <div className="border-t border-[var(--border-default)] px-5 pb-5 sm:px-6 sm:pb-6 animate-accordion-content">
        <p className="pt-3 text-xs sm:text-sm leading-relaxed text-[var(--text-body)]">{guia.resumen}</p>

        {mostrarAsignarEquipo && (
          <div className="mt-3">
            <button
              type="button"
              onClick={onOpenAsignarEquipo}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-primary)]/40 bg-[var(--color-primary-soft)] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary)] hover:text-[var(--color-primary-contrast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
            >
              Asignar equipo en agw_despachos (Testing)
            </button>
          </div>
        )}

        {/* Botón de reintento en móvil */}
        {esNoOk && (
          <div className="mt-3 block sm:hidden">
            <button
              type="button"
              disabled={isLoading || !canRemigrate}
              title={
                !canRemigrate
                  ? 'Tu perfil tiene acceso de solo lectura. No tienes permiso para re-encolar guías.'
                  : undefined
              }
              onClick={() => onReintentar(guia.codigo_remision)}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-accent)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--color-accent-contrast)] hover:bg-[var(--color-accent-hover)] transition-colors"
            >
              {isLoading && (
                <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current/30 border-t-current" />
              )}
              {isLoading ? (
                'Reintentando…'
              ) : isSuccess ? (
                <span className="inline-flex items-center gap-1.5">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor">
                    <path d="M5 13l4 4L19 7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Enviada a migración</span>
                </span>
              ) : (
                'Reintentar migración'
              )}
            </button>
          </div>
        )}

        {guia.solucion && guia.solucion.length > 0 && (
          <div className="mt-3 rounded-[var(--radius-2)] border border-[var(--border-default)] bg-[var(--surface-sunken)] p-4 text-xs leading-relaxed text-[var(--text-muted)]">
            <strong className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">
              Solución recomendada
            </strong>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--text-body)]">
              {guia.solucion.map((paso) => (
                <li key={paso}>{paso}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4">
          {guia.checks.length > 0 ? (
            guia.checks.map((check) => <CheckRow key={check.id} check={check} />)
          ) : (
            <p className="border-t border-[var(--border-default)] pt-4 text-xs text-[var(--text-muted)]">
              No fue posible ejecutar los checks para esta guía.
            </p>
          )}
        </div>
      </div>
    </details>
  )
}

interface ResultadoDiagnosticoProps {
  data: DiagnosticoOutput
  onRediagnosticar?: () => void
}

/** Presenta el resultado del lote agrupado por ítem y guía según SIGO Droop. */
export const ResultadoDiagnostico = ({ data, onRediagnosticar }: ResultadoDiagnosticoProps) => {
  const { canPerformAction } = useAccess()
  const canRemigrate = canPerformAction('diagnostico', 'remigrate')
  const esTesting = Boolean(data.es_testing) && env.keycloakEnv !== 'prod'
  const searchInputId = useId()
  const [searchQuery, setSearchQuery] = useState('')
  const [filtroVeredicto, setFiltroVeredicto] = useState<'ALL' | 'OK' | 'BLOQUEADA' | 'PARCIAL'>('ALL')
  const [viewMode, setViewMode] = useState<ModoVista>(obtenerPreferenciaVista)
  const [abiertas, setAbiertas] = useState(() => guiasAbiertasPorDefecto(data))
  const [selectedCodigos, setSelectedCodigos] = useState<Set<string>>(new Set())
  const [reintentosState, setReintentosState] = useState<Record<string, ReintentoItemState>>({})
  const [despachosOverrides, setDespachosOverrides] = useState<Record<string, AsignarEquipoDespachoOutput>>({})
  const [batchLoading, setBatchLoading] = useState(false)
  const [modalGuia, setModalGuia] = useState<{ guia: GuiaDiagnostico; item: ItemDiagnostico } | null>(null)
  const [modalDespacho, setModalDespacho] = useState<DespachoEditableTarget | null>(null)
  const [copiandoFallidas, setCopiandoFallidas] = useState(false)

  const itemsActualizados = useMemo(
    () =>
      data.items.map((item) => {
        const key = keyDespacho(item.id_cliente, item.codigo_despacho)
        const override = key ? despachosOverrides[key] : undefined
        if (!override) return item
        return {
          ...item,
          equipo: override.equipo,
          recibidor: override.recibidor,
          movil: override.movil,
        }
      }),
    [data.items, despachosOverrides],
  )

  const handleAsignarEquipoDespacho = async (input: AsignarEquipoDespachoInput) => {
    const actualizado = await asignarEquipoDespachoTesting(input)
    const key = keyDespacho(actualizado.id_cliente, actualizado.codigo_despacho)
    if (key) {
      setDespachosOverrides((prev) => ({
        ...prev,
        [key]: actualizado,
      }))
    }
    setModalGuia((prev) => {
      if (
        !prev ||
        prev.item.id_cliente !== actualizado.id_cliente ||
        prev.item.codigo_despacho !== actualizado.codigo_despacho
      ) {
        return prev
      }
      return {
        ...prev,
        item: {
          ...prev.item,
          equipo: actualizado.equipo,
          recibidor: actualizado.recibidor,
          movil: actualizado.movil,
        },
      }
    })
  }

  const handleViewChange = (mode: ModoVista) => {
    setViewMode(mode)
    guardarPreferenciaVista(mode)
  }

  // Filtrado reactivo en tiempo real por remisión, despacho y veredicto
  const itemsFiltrados = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const matchesVeredicto = (veredicto: GuiaDiagnostico['veredicto']) => {
      if (filtroVeredicto === 'ALL') return true
      if (filtroVeredicto === 'OK') return veredicto === 'OK'
      if (filtroVeredicto === 'BLOQUEADA') return veredicto === 'BLOQUEADA'
      return veredicto !== 'OK' && veredicto !== 'BLOQUEADA'
    }

    return itemsActualizados
      .map((item) => {
        const despachoCoincide =
          Boolean(query) &&
          item.codigo_despacho !== undefined &&
          String(item.codigo_despacho).toLowerCase().includes(query)

        const guiasCoincidentes = item.guias.filter((guia) => {
          if (!matchesVeredicto(guia.veredicto)) return false
          if (!query || despachoCoincide) return true
          return guia.codigo_remision.toLowerCase().includes(query)
        })
        if (guiasCoincidentes.length === 0) return null
        return { ...item, guias: guiasCoincidentes }
      })
      .filter((item): item is ItemDiagnostico => item !== null)
  }, [itemsActualizados, searchQuery, filtroVeredicto])

  const despachoComunBarra = useMemo((): DespachoEditableTarget | null => {
    const pares = itemsFiltrados.flatMap((item) => item.guias.map((guia) => ({ item, guia })))
    if (selectedCodigos.size > 0) {
      const seleccionados = pares.filter((p) => selectedCodigos.has(p.guia.codigo_remision))
      if (seleccionados.length === 0) return null
      const keys = new Set(seleccionados.map((p) => keyDespacho(p.item.id_cliente, p.item.codigo_despacho)))
      if (keys.size !== 1 || keys.has(null)) return null
      return construirTargetDespacho(
        seleccionados[0].item,
        seleccionados.map((p) => p.guia.codigo_remision),
      )
    }

    const remisionesSueltas = pares.filter((p) => p.item.origen === 'remision')
    if (remisionesSueltas.length < 2) return null
    const keys = new Set(remisionesSueltas.map((p) => keyDespacho(p.item.id_cliente, p.item.codigo_despacho)))
    if (keys.size !== 1 || keys.has(null)) return null
    const pendientes = remisionesSueltas
      .filter((p) => p.guia.veredicto !== 'OK')
      .map((p) => p.guia.codigo_remision)
    const codigos =
      pendientes.length > 0 ? pendientes : remisionesSueltas.map((p) => p.guia.codigo_remision)
    return construirTargetDespacho(remisionesSueltas[0].item, codigos)
  }, [itemsFiltrados, selectedCodigos])

  const modalDespachoActual = useMemo((): DespachoEditableTarget | null => {
    if (!modalDespacho) return null
    const key = keyDespacho(modalDespacho.id_cliente, modalDespacho.codigo_despacho)
    const override = key ? despachosOverrides[key] : undefined
    if (!override) return modalDespacho
    return {
      ...modalDespacho,
      equipo: override.equipo,
      recibidor: override.recibidor,
      movil: override.movil,
    }
  }, [modalDespacho, despachosOverrides])

  const todasLasGuiasVisibles = useMemo(
    () => itemsFiltrados.flatMap((it) => it.guias),
    [itemsFiltrados],
  )
  const totalGuias = useMemo(() => data.items.reduce((suma, item) => suma + item.guias.length, 0), [data])
  const totalFiltradas = todasLasGuiasVisibles.length

  const alternarAcordeon = (id: string, open: boolean) =>
    setAbiertas((actuales) => {
      if (actuales.has(id) === open) return actuales
      const siguientes = new Set(actuales)
      if (open) siguientes.add(id)
      else siguientes.delete(id)
      return siguientes
    })

  const expandirTodo = () =>
    setAbiertas(new Set(itemsFiltrados.flatMap((item, itemIndex) => item.guias.map((guia) => idGuia(itemIndex, guia)))))

  const contraerTodo = () => setAbiertas(new Set())

  // Selección individual
  const toggleSelectGuia = (codigoRemision: string, isSelected: boolean) => {
    setSelectedCodigos((actuales) => {
      const siguientes = new Set(actuales)
      if (isSelected) siguientes.add(codigoRemision)
      else siguientes.delete(codigoRemision)
      return siguientes
    })
  }

  // Selección masiva
  const allVisibleSelected =
    totalFiltradas > 0 && todasLasGuiasVisibles.every((g) => selectedCodigos.has(g.codigo_remision))

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedCodigos(new Set())
    } else {
      setSelectedCodigos(new Set(todasLasGuiasVisibles.map((g) => g.codigo_remision)))
    }
  }

  const guiasFallidas = useMemo(
    () => todasLasGuiasVisibles.filter((g) => g.veredicto !== 'OK'),
    [todasLasGuiasVisibles],
  )

  const handleCopiarFallidas = async () => {
    if (guiasFallidas.length === 0) return
    const reporte = guiasFallidas
      .map(
        (g) =>
          `• Remisión: ${g.codigo_remision} | Veredicto: ${g.veredicto}\n  Resumen: ${g.resumen || 'Sin resumen'}`,
      )
      .join('\n\n')

    try {
      await navigator.clipboard.writeText(reporte)
      setCopiandoFallidas(true)
      globalThis.setTimeout(() => setCopiandoFallidas(false), 2000)
    } catch {
      // Ignorar fallo de portapapeles
    }
  }

  const handleExportarCsv = () => {
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replaceAll('"', '""')}"`
    const header = [
      'Remision',
      'Origen',
      'Despacho',
      'Cuenta',
      'Veredicto',
      'Checks_Cumplen',
      'Checks_Fallidos',
      'Resumen',
    ]
    const rows = itemsFiltrados.flatMap((item) =>
      item.guias.map((g) => {
        const cumplen = g.checks.filter((c) => c.resultado === 'cumple').length
        const fallidos = g.checks.filter((c) => c.resultado === 'no_cumple').length
        return [
          g.codigo_remision,
          item.origen,
          item.codigo_despacho ?? '',
          item.cuenta ?? '',
          g.veredicto,
          cumplen,
          fallidos,
          g.resumen ?? '',
        ]
          .map(escapeCsv)
          .join(',')
      }),
    )
    const csvContent = `\uFEFF${[header.join(','), ...rows].join('\n')}`
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `diagnostico-migracion-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  // Reintento individual
  const handleReintentarIndividual = async (codigoRemision: string) => {
    setReintentosState((prev) => ({
      ...prev,
      [codigoRemision]: { status: 'loading' },
    }))

    const resultado = await reintentarMigracionGuia(codigoRemision)

    setReintentosState((prev) => ({
      ...prev,
      [codigoRemision]: {
        status: resultado.success ? 'success' : 'error',
        error: resultado.message,
      },
    }))
  }

  // Reintento masivo en lotes concurrentes de 3
  const reintentarLote = async (codigosAProcesar: string[]) => {
    if (codigosAProcesar.length === 0 || batchLoading) return

    setBatchLoading(true)

    setReintentosState((prev) => {
      const next = { ...prev }
      for (const cod of codigosAProcesar) {
        next[cod] = { status: 'loading' }
      }
      return next
    })

    const BATCH_SIZE = 3
    for (let i = 0; i < codigosAProcesar.length; i += BATCH_SIZE) {
      const lote = codigosAProcesar.slice(i, i + BATCH_SIZE)
      await Promise.all(
        lote.map(async (codigoRemision) => {
          const res = await reintentarMigracionGuia(codigoRemision)
          setReintentosState((prev) => ({
            ...prev,
            [codigoRemision]: {
              status: res.success ? 'success' : 'error',
              error: res.message,
            },
          }))
        }),
      )
    }

    setBatchLoading(false)
  }

  const handleReintentarSeleccionadas = async () => {
    await reintentarLote(Array.from(selectedCodigos))
  }

  const exitoTotalCount = Object.values(reintentosState).filter((s) => s.status === 'success').length

  const stats = useMemo(() => {
    let total = 0
    let ok = 0
    let bloqueadas = 0
    let parciales = 0

    for (const item of data.items) {
      for (const g of item.guias) {
        total++
        if (g.veredicto === 'OK') ok++
        else if (g.veredicto === 'BLOQUEADA') bloqueadas++
        else parciales++
      }
    }
    return { total, ok, bloqueadas, parciales }
  }, [data])

  const renderCabeceraDespacho = (item: ItemDiagnostico) => {
    const target = construirTargetDespacho(item)
    const yaAsignado = despachoTieneEquipoYRecibidor(item)
    const faltaEnChecks = item.guias.some((g) =>
      g.checks.some((c) => c.id === 'gate_equipo_recibidor' && c.resultado === 'no_cumple'),
    )
    const mostrarBotonDespacho = esTesting && canRemigrate && target !== null
    const etiquetaBoton =
      yaAsignado || !faltaEnChecks
        ? 'Editar equipo del despacho (Testing)'
        : 'Asignar equipo al despacho (Testing)'

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-bold uppercase tracking-wider text-[var(--text-body)]">
            {etiquetaItem(item)}
          </span>
          {item.codigo_despacho !== undefined && item.codigo_despacho > 0 && (
            <CopyButton text={String(item.codigo_despacho)} />
          )}
          {item.cuenta && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate" title={item.cuenta}>
                {item.cuenta}
              </span>
            </>
          )}
          {(item.equipo || item.recibidor || item.movil) && (
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-body)]">
              {`Eq: ${item.equipo ?? '—'} · Rec: ${item.recibidor ?? '—'}`}
              {item.movil ? ` · Móvil: ${item.movil}` : ''}
            </span>
          )}
        </div>

        {mostrarBotonDespacho && (
          <button
            type="button"
            onClick={() => setModalDespacho(target)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-primary)]/40 bg-[var(--color-primary-soft)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary)] hover:text-[var(--color-primary-contrast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
          >
            {etiquetaBoton}
          </button>
        )}
      </div>
    )
  }

  return (
    <section aria-live="polite" className="space-y-2.5 sm:space-y-3">
      {/* Título de la sección y veredicto general */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Resultado del Lote
          </span>
          <h2 className="text-lg font-bold leading-tight tracking-tight text-[var(--text-body)] sm:text-xl">
            Diagnóstico Finalizado
          </h2>
        </div>
        <VeredictoBadge veredicto={data.veredicto} />
      </div>

      {/* Tarjetas de Estadísticas Interactivas (filtran por veredicto) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setFiltroVeredicto('ALL')}
          aria-pressed={filtroVeredicto === 'ALL'}
          style={{ boxShadow: 'var(--shadow-panel)' }}
          className={`surface flex cursor-pointer flex-col justify-between rounded-[var(--radius-2)] border px-3 py-2 text-left transition ${
            filtroVeredicto === 'ALL'
              ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/40'
              : 'border-[var(--border-default)] hover:border-[var(--color-primary)]'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Total Evaluadas
          </span>
          <div className="mt-0.5 flex items-baseline gap-1 text-lg font-extrabold text-[var(--text-body)] sm:text-xl">
            <AnimatedCounter value={stats.total} />
            <span className="text-[11px] font-normal text-[var(--text-muted)]">guías</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFiltroVeredicto((prev) => (prev === 'OK' ? 'ALL' : 'OK'))}
          aria-pressed={filtroVeredicto === 'OK'}
          style={{ boxShadow: 'var(--shadow-panel)' }}
          className={`surface flex cursor-pointer flex-col justify-between rounded-[var(--radius-2)] border bg-[var(--alert-success-bg)]/40 px-3 py-2 text-left transition ${
            filtroVeredicto === 'OK'
              ? 'border-[var(--state-success)] ring-2 ring-[var(--state-success)]/40'
              : 'border-[var(--state-success)]/30 hover:border-[var(--state-success)]'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--state-success)]">
            Conformes (OK)
          </span>
          <div className="mt-0.5 flex items-baseline gap-1 text-lg font-extrabold text-[var(--state-success)] sm:text-xl">
            <AnimatedCounter value={stats.ok} />
            <span className="text-[11px] font-normal opacity-80">listas</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFiltroVeredicto((prev) => (prev === 'BLOQUEADA' ? 'ALL' : 'BLOQUEADA'))}
          aria-pressed={filtroVeredicto === 'BLOQUEADA'}
          style={{ boxShadow: 'var(--shadow-panel)' }}
          className={`surface flex cursor-pointer flex-col justify-between rounded-[var(--radius-2)] border bg-[var(--alert-error-bg)]/40 px-3 py-2 text-left transition ${
            filtroVeredicto === 'BLOQUEADA'
              ? 'border-[var(--state-error)] ring-2 ring-[var(--state-error)]/40'
              : 'border-[var(--state-error)]/30 hover:border-[var(--state-error)]'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--state-error)]">
            Bloqueadas
          </span>
          <div className="mt-0.5 flex items-baseline gap-1 text-lg font-extrabold text-[var(--state-error)] sm:text-xl">
            <AnimatedCounter value={stats.bloqueadas} />
            <span className="text-[11px] font-normal opacity-80">fallos</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFiltroVeredicto((prev) => (prev === 'PARCIAL' ? 'ALL' : 'PARCIAL'))}
          aria-pressed={filtroVeredicto === 'PARCIAL'}
          style={{ boxShadow: 'var(--shadow-panel)' }}
          className={`surface flex cursor-pointer flex-col justify-between rounded-[var(--radius-2)] border bg-[var(--alert-warning-bg)]/40 px-3 py-2 text-left transition ${
            filtroVeredicto === 'PARCIAL'
              ? 'border-[var(--state-warning)] ring-2 ring-[var(--state-warning)]/40'
              : 'border-[var(--state-warning)]/30 hover:border-[var(--state-warning)]'
          }`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--state-warning)]">
            Parciales / Obs.
          </span>
          <div className="mt-0.5 flex items-baseline gap-1 text-lg font-extrabold text-[var(--state-warning)] sm:text-xl">
            <AnimatedCounter value={stats.parciales} />
            <span className="text-[11px] font-normal opacity-80">atención</span>
          </div>
        </button>
      </div>

      {/* Barra de Búsqueda estilo SearchField y Alternador de Vista */}
      <div
        style={{ boxShadow: 'var(--shadow-panel)' }}
        className="surface flex flex-col gap-2 rounded-[var(--radius-2)] border border-[var(--border-default)] p-2 sm:flex-row sm:items-center sm:justify-between sm:px-3 sm:py-2"
      >
        {/* Barra de búsqueda (SearchField) */}
        <div className="relative flex-1">
          <label htmlFor={searchInputId} className="sr-only">
            Buscar por remisión o despacho
          </label>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            fill="none"
            stroke="currentColor"
          >
            <circle cx="11" cy="11" r="7" strokeWidth="2" />
            <path d="m20 20-3.5-3.5" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            id={searchInputId}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por remisión o despacho…"
            className="h-8 w-full rounded-[var(--radius-3)] border border-[var(--border-default)] bg-[var(--surface-card)] py-1.5 pl-8 pr-8 text-xs text-[var(--text-body)] placeholder:text-[var(--text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] sm:h-9"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-xs text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text-body)]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor">
                <path d="M18 6 6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>

        {/* Alternador de Vista (Segmented Button) */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
          <span className="text-xs text-[var(--text-muted)]">
            {searchQuery ? `${totalFiltradas} de ${totalGuias} guías` : `${totalGuias} guías`}
          </span>

          <div
            role="group"
            aria-label="Selector de vista"
            className="inline-flex rounded-[var(--radius-1)] border border-[var(--border-default)] bg-[var(--surface-sunken)] p-0.5"
          >
            <button
              type="button"
              onClick={() => handleViewChange('list')}
              aria-pressed={viewMode === 'list'}
              title="Vista de lista (acordeón)"
              className={`flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-1)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--surface-card)] text-[var(--color-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-body)]'
              }`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor">
                <path d="M4 6h16M4 12h16M4 18h16" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span>Lista</span>
            </button>
            <button
              type="button"
              onClick={() => handleViewChange('grid')}
              aria-pressed={viewMode === 'grid'}
              title="Vista de cuadrícula"
              className={`flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-1)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--surface-card)] text-[var(--color-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-body)]'
              }`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor">
                <rect x="4" y="4" width="6" height="6" rx="1.5" strokeWidth="2" />
                <rect x="14" y="4" width="6" height="6" rx="1.5" strokeWidth="2" />
                <rect x="4" y="14" width="6" height="6" rx="1.5" strokeWidth="2" />
                <rect x="14" y="14" width="6" height="6" rx="1.5" strokeWidth="2" />
              </svg>
              <span>Cuadros</span>
            </button>
          </div>
        </div>
      </div>

      {/* Barra de Selección Masiva y Reintentos */}
      <div
        style={{ boxShadow: 'var(--shadow-panel)' }}
        className="surface flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-2)] border border-[var(--border-default)] px-3 py-2 text-xs"
      >
        <div className="flex items-center gap-2.5">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAll}
              className="size-4 cursor-pointer rounded-[2px] border-[var(--border-default)] text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
            />
            <span className="font-semibold text-[var(--text-body)]">
              {allVisibleSelected ? 'Deseleccionar todas' : 'Seleccionar todas'}
            </span>
          </label>
          <span className="text-[var(--text-muted)]">({selectedCodigos.size} seleccionadas)</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Botón copiar guías fallidas para soporte */}
          {guiasFallidas.length > 0 && (
            <button
              type="button"
              onClick={handleCopiarFallidas}
              title="Copia el reporte de texto de las guías con inconsistencias"
              className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-body)] transition-colors hover:bg-[var(--surface-sunken)]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3 text-[var(--text-muted)]" fill="none" stroke="currentColor">
                <rect x="9" y="9" width="13" height="13" rx="2" strokeWidth="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" strokeWidth="2" />
              </svg>
              <span>{copiandoFallidas ? '¡Copiadas!' : `Copiar fallidas (${guiasFallidas.length})`}</span>
            </button>
          )}

          {totalFiltradas > 0 && (
            <button
              type="button"
              onClick={handleExportarCsv}
              title="Descargar las guías visibles en formato CSV"
              className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-body)] transition-colors hover:bg-[var(--surface-sunken)]"
            >
              <span>Exportar CSV</span>
            </button>
          )}

          {/* Botón para asignar equipo a despacho común (solo Testing) */}
          {esTesting && canRemigrate && despachoComunBarra && (
            <button
              type="button"
              onClick={() => setModalDespacho(despachoComunBarra)}
              title="Asignar equipo, recibidor y móvil en agw_despachos para el despacho compartido"
              className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-primary)]/40 bg-[var(--color-primary-soft)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary)] hover:text-[var(--color-primary-contrast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)]"
            >
              <span>{`Asignar equipo despacho ${despachoComunBarra.codigo_despacho} (Testing)`}</span>
            </button>
          )}

          {/* Botón de reintento masivo en naranja Coordinadora */}
          <button
            type="button"
            disabled={selectedCodigos.size === 0 || batchLoading || !canRemigrate}
            title={
              !canRemigrate
                ? 'Tu perfil tiene acceso de solo lectura. No tienes permiso para re-encolar guías.'
                : undefined
            }
            onClick={handleReintentarSeleccionadas}
            className={`flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1 text-[11px] font-bold uppercase tracking-wider transition-colors ${
              selectedCodigos.size === 0 || batchLoading || !canRemigrate
                ? 'border border-[var(--border-default)] bg-[var(--surface-sunken)] text-[var(--text-disabled)] opacity-50 cursor-not-allowed'
                : 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)] hover:bg-[var(--color-accent-hover)] shadow-sm'
            }`}
          >
            {batchLoading && (
              <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current/30 border-t-current" />
            )}
            {batchLoading ? 'Reintentando…' : `Reintentar seleccionadas (${selectedCodigos.size})`}
          </button>

          {/* Botón de re-diagnóstico si hubo reintentos exitosos */}
          {exitoTotalCount > 0 && onRediagnosticar && (
            <button
              type="button"
              onClick={onRediagnosticar}
              className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--state-success)]/40 bg-[var(--alert-success-bg)] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--state-success)] transition-colors hover:bg-[var(--state-success)]/15"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor">
                <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>Re-diagnosticar lote ({exitoTotalCount} enviados)</span>
            </button>
          )}

          {/* En vista de lista: controles de expandir/contraer */}
          {viewMode === 'list' && totalFiltradas > 1 && (
            <div className="hidden items-center gap-1 border-l border-[var(--border-default)] pl-2 sm:flex">
              <button
                type="button"
                onClick={expandirTodo}
                className="cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] transition-colors"
              >
                Expandir
              </button>
              <button
                type="button"
                onClick={contraerTodo}
                className="cursor-pointer rounded-[var(--radius-pill)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] transition-colors"
              >
                Contraer
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Estado vacío si no hay coincidencias de búsqueda */}
      {totalFiltradas === 0 && (
        <div
          style={{ boxShadow: 'var(--shadow-panel)' }}
          className="surface rounded-[var(--radius-2)] border border-[var(--border-default)] p-8 text-center"
        >
          <p className="text-sm font-bold text-[var(--text-body)]">No se encontraron coincidencias</p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {searchQuery
              ? `No hay remisiones ni despachos que coincidan con “${searchQuery}”.`
              : 'No hay guías que coincidan con el filtro de veredicto seleccionado.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('')
              setFiltroVeredicto('ALL')
            }}
            className="mt-3 cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] hover:bg-[var(--surface-sunken)] transition-colors"
          >
            Limpiar filtros
          </button>
        </div>
      )}

      {/* Renderizado de items según el modo de vista */}
      {viewMode === 'list' ? (
        <div className="space-y-5 animate-view-fade">
          {itemsFiltrados.map((item, itemIndex) => (
            <section
              key={
                item.origen === 'despacho'
                  ? `despacho-${item.codigo_despacho ?? itemIndex}`
                  : `remision-${item.codigo_remision ?? itemIndex}`
              }
              className="space-y-2.5"
            >
              {item.origen === 'despacho' ? (
                renderCabeceraDespacho(item)
              ) : (
                <div className="flex items-center gap-2 px-1 text-xs text-[var(--text-muted)]">
                  <span className="font-bold uppercase tracking-wider text-[var(--text-body)]">{etiquetaItem(item)}</span>
                  {item.cuenta && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate" title={item.cuenta}>{item.cuenta}</span>
                    </>
                  )}
                </div>
              )}
              <div className="space-y-2.5">
                {item.guias.map((guia) => {
                  const id = idGuia(itemIndex, guia)
                  return (
                      <GuiaCard
                        key={id}
                        guia={guia}
                        item={item}
                        open={abiertas.has(id)}
                        selected={selectedCodigos.has(guia.codigo_remision)}
                        canRemigrate={canRemigrate}
                        canEditDespachoTesting={esTesting}
                        ocultarAsignarEquipoEnTarjeta={item.origen === 'despacho'}
                        reintentoState={reintentosState[guia.codigo_remision]}
                        onToggle={(open) => alternarAcordeon(id, open)}
                        onToggleSelect={(sel) => toggleSelectGuia(guia.codigo_remision, sel)}
                        onReintentar={handleReintentarIndividual}
                        onOpenAsignarEquipo={() => setModalGuia({ guia, item })}
                      />
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        /* Vista de Cuadrícula (Galería) */
        <div className="space-y-6 animate-view-fade">
          {(() => {
            const despachos = itemsFiltrados.filter((it) => it.origen === 'despacho')
            const remisionesSueltas = itemsFiltrados
              .filter((it) => it.origen === 'remision')
              .flatMap((it) => it.guias.map((guia) => ({ guia, item: it })))

            return (
              <>
                {/* Despachos agrupados con su título */}
                {despachos.map((item, itemIndex) => (
                  <section
                    key={`despacho-${item.codigo_despacho ?? itemIndex}`}
                    className="space-y-2.5"
                  >
                    {renderCabeceraDespacho(item)}
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                      {item.guias.map((guia) => (
                        <GuiaGalleryCard
                          key={guia.codigo_remision}
                          guia={guia}
                          item={item}
                          selected={selectedCodigos.has(guia.codigo_remision)}
                          canRemigrate={canRemigrate}
                          canEditDespachoTesting={esTesting}
                          ocultarAsignarEquipoEnTarjeta
                          reintentoState={reintentosState[guia.codigo_remision]}
                          onToggleSelect={(sel) => toggleSelectGuia(guia.codigo_remision, sel)}
                          onReintentar={handleReintentarIndividual}
                          onOpenDetalle={() => setModalGuia({ guia, item })}
                        />
                      ))}
                    </div>
                  </section>
                ))}

                {/* Todas las remisiones sueltas en una sola cuadrícula uniforme */}
                {remisionesSueltas.length > 0 && (
                  <section className="space-y-2.5">
                    {despachos.length > 0 && (
                      <div className="flex items-center gap-2 px-1 text-xs text-[var(--text-muted)]">
                        <span className="font-bold uppercase tracking-wider text-[var(--text-body)]">Remisiones</span>
                        <span aria-hidden="true">·</span>
                        <span>{remisionesSueltas.length} guías</span>
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                      {remisionesSueltas.map(({ guia, item }) => (
                        <GuiaGalleryCard
                          key={guia.codigo_remision}
                          guia={guia}
                          item={item}
                          selected={selectedCodigos.has(guia.codigo_remision)}
                          canRemigrate={canRemigrate}
                          canEditDespachoTesting={esTesting}
                          reintentoState={reintentosState[guia.codigo_remision]}
                          onToggleSelect={(sel) => toggleSelectGuia(guia.codigo_remision, sel)}
                          onReintentar={handleReintentarIndividual}
                          onOpenDetalle={() => setModalGuia({ guia, item })}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )
          })()}
        </div>
      )}

      {/* Modal para asignar equipo/recibidor/movil a nivel de despacho (solo Testing) */}
      {modalDespachoActual && (
        <AsignarEquipoDespachoModal
          target={modalDespachoActual}
          reintentosState={reintentosState}
          onGuardar={handleAsignarEquipoDespacho}
          onReintentarLote={reintentarLote}
          onRediagnosticar={
            onRediagnosticar
              ? () => {
                  setModalDespacho(null)
                  onRediagnosticar()
                }
              : undefined
          }
          onClose={() => setModalDespacho(null)}
        />
      )}

      {/* Modal Dialog detallado al hacer clic en tarjeta de cuadrícula */}
      {modalGuia && (
        <GuiaDetalleModal
          guia={modalGuia.guia}
          item={modalGuia.item}
          canRemigrate={canRemigrate}
          canEditDespachoTesting={esTesting}
          reintentoState={reintentosState[modalGuia.guia.codigo_remision]}
          onReintentar={handleReintentarIndividual}
          onAsignarEquipoDespacho={handleAsignarEquipoDespacho}
          onRediagnosticar={
            onRediagnosticar
              ? () => {
                  setModalGuia(null)
                  onRediagnosticar()
                }
              : undefined
          }
          onClose={() => setModalGuia(null)}
        />
      )}
    </section>
  )
}
