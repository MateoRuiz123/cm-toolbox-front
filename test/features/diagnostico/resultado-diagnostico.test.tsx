import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DiagnosticoOutput } from '../../../src/features/diagnostico/api/types'
import { ResultadoDiagnostico } from '../../../src/features/diagnostico/resultado-diagnostico'
import { diagnosticoOutputConGuiaParcial } from '../../fixtures/diagnostico'

vi.mock('../../../src/features/diagnostico/api/diagnostico-api', () => ({
  reintentarMigracionGuia: vi.fn(),
  asignarEquipoDespachoTesting: vi.fn(),
}))

const { reintentarMigracionGuia, asignarEquipoDespachoTesting } = await import(
  '../../../src/features/diagnostico/api/diagnostico-api'
)

const buildRemisionConDespacho = (esTesting: boolean): DiagnosticoOutput => ({
  veredicto: 'PARCIAL',
  es_testing: esTesting,
  items: [
    {
      origen: 'remision',
      codigo_remision: '73941472494',
      codigo_despacho: 56727471,
      id_cliente: 123,
      equipo: null,
      recibidor: null,
      movil: null,
      cuenta: 'Cuenta Corriente',
      veredicto: 'PARCIAL',
      resumen: 'Falta equipo y recibidor.',
      solucion: [],
      guias: [
        {
          codigo_remision: '73941472494',
          veredicto: 'PARCIAL',
          resumen: 'El despacho necesita equipo y recibidor para que func_agaremesas se ejecute.',
          solucion: ['Actualizar despacho en AGW'],
          checks: [
            {
              id: 'gate_equipo_recibidor',
              nombre: 'Equipo y recibidor válidos',
              resultado: 'no_cumple',
            },
          ],
        },
      ],
    },
  ],
})

describe('ResultadoDiagnostico', () => {
  afterEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
  })

  it('marca éxito tras reintentar una guía con veredicto distinto de OK', async () => {
    vi.mocked(reintentarMigracionGuia).mockResolvedValue({
      codigo_remision: '20018012531',
      success: true,
      message: 'Migración solicitada correctamente.',
    })

    const user = userEvent.setup()
    render(
      <ResultadoDiagnostico
        data={diagnosticoOutputConGuiaParcial}
        onRediagnosticar={() => undefined}
      />,
    )

    await user.click(screen.getByRole('button', { name: /^reintentar$/i }))

    await waitFor(() => {
      expect(screen.getByText('Enviada')).toBeInTheDocument()
    })
    expect(reintentarMigracionGuia).toHaveBeenCalledWith('20018012531')
  })

  it('muestra error cuando el reintento falla', async () => {
    vi.mocked(reintentarMigracionGuia).mockResolvedValue({
      codigo_remision: '20018012531',
      success: false,
      message: 'Error interno en BD',
    })

    const user = userEvent.setup()
    render(
      <ResultadoDiagnostico
        data={diagnosticoOutputConGuiaParcial}
        onRediagnosticar={() => undefined}
      />,
    )

    await user.click(screen.getByRole('button', { name: /^reintentar$/i }))

    await waitFor(() => {
      expect(reintentarMigracionGuia).toHaveBeenCalled()
    })
  })

  it('muestra el codigo_despacho al consultar por remisión y permite asignar equipo/recibidor/movil en testing para luego reintentar', async () => {
    vi.mocked(asignarEquipoDespachoTesting).mockResolvedValue({
      id_cliente: 123,
      codigo_despacho: 56727471,
      equipo: 'EQ09',
      recibidor: 45,
      movil: 'MOV09',
    })
    vi.mocked(reintentarMigracionGuia).mockResolvedValue({
      codigo_remision: '73941472494',
      success: true,
      message: 'Migración solicitada correctamente.',
    })

    const user = userEvent.setup()
    render(
      <ResultadoDiagnostico
        data={buildRemisionConDespacho(true)}
        onRediagnosticar={() => undefined}
      />,
    )

    expect(screen.getAllByText('Despacho 56727471').length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: /asignar equipo en agw_despachos \(testing\)/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /cuadros/i }))
    await user.click(screen.getByRole('button', { name: /asignar equipo \(testing\)/i }))

    await user.type(screen.getByLabelText(/equipo \*/i), 'EQ09')
    await user.type(screen.getByLabelText(/recibidor \*/i), '45')
    await user.type(screen.getByLabelText(/móvil/i), 'MOV09')

    await user.click(screen.getByRole('button', { name: /guardar y reintentar migración/i }))

    await waitFor(() => {
      expect(asignarEquipoDespachoTesting).toHaveBeenCalledWith({
        id_cliente: 123,
        codigo_despacho: 56727471,
        equipo: 'EQ09',
        recibidor: 45,
        movil: 'MOV09',
      })
    })

    await waitFor(() => {
      expect(reintentarMigracionGuia).toHaveBeenCalledWith('73941472494')
    })

    expect(await screen.findByText(/migración solicitada correctamente/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /guardar y reintentar migración/i })).toBeEnabled()
    expect(screen.getByRole('button', { name: /cerrar y re-diagnosticar/i })).toBeInTheDocument()
  })

  it('no muestra el formulario de asignación de equipo cuando es_testing es false', async () => {
    const user = userEvent.setup()
    render(<ResultadoDiagnostico data={buildRemisionConDespacho(false)} />)

    await user.click(screen.getByRole('button', { name: /cuadros/i }))

    expect(screen.getAllByText('Despacho 56727471').length).toBeGreaterThan(0)
    expect(
      screen.queryByRole('button', { name: /asignar equipo \(testing\)/i }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /detalle/i }))
    expect(screen.queryByLabelText(/equipo \*/i)).not.toBeInTheDocument()
  })

  it('permite asignar equipo, recibidor y móvil a nivel de despacho en testing y reintenta todo el lote sin duplicar botones por tarjeta', async () => {
    const despachoBatch: DiagnosticoOutput = {
      veredicto: 'PARCIAL',
      es_testing: true,
      items: [
        {
          origen: 'despacho',
          codigo_despacho: 4556481,
          id_cliente: 26200,
          equipo: null,
          recibidor: null,
          movil: null,
          cuenta: 'Cuenta Corriente',
          veredicto: 'PARCIAL',
          guias: [
            {
              codigo_remision: '73941472431',
              veredicto: 'PARCIAL',
              resumen: 'Falta equipo y recibidor.',
              solucion: ['Actualizar despacho en AGW'],
              checks: [
                {
                  id: 'gate_equipo_recibidor',
                  nombre: 'Equipo y recibidor válidos',
                  resultado: 'no_cumple',
                },
              ],
            },
            {
              codigo_remision: '73941472430',
              veredicto: 'PARCIAL',
              resumen: 'Falta equipo y recibidor.',
              solucion: ['Actualizar despacho en AGW'],
              checks: [
                {
                  id: 'gate_equipo_recibidor',
                  nombre: 'Equipo y recibidor válidos',
                  resultado: 'no_cumple',
                },
              ],
            },
          ],
        },
      ],
    }

    vi.mocked(asignarEquipoDespachoTesting).mockResolvedValue({
      id_cliente: 26200,
      codigo_despacho: 4556481,
      equipo: '87',
      recibidor: 36921,
      movil: '87',
    })
    vi.mocked(reintentarMigracionGuia).mockImplementation(async (codigo) => ({
      codigo_remision: codigo,
      success: true,
      message: 'Migración solicitada correctamente.',
    }))

    const user = userEvent.setup()
    render(<ResultadoDiagnostico data={despachoBatch} onRediagnosticar={() => undefined} />)

    expect(
      screen.getByRole('button', { name: /asignar equipo al despacho \(testing\)/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /cuadros/i }))
    expect(
      screen.getByRole('button', { name: /asignar equipo al despacho \(testing\)/i }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /asignar equipo \(testing\)/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /asignar equipo al despacho \(testing\)/i }))
    await user.type(screen.getByLabelText(/equipo \*/i), '87')
    await user.type(screen.getByLabelText(/recibidor \*/i), '36921')
    await user.type(screen.getByLabelText(/móvil/i), '87')

    await user.click(screen.getByRole('button', { name: /guardar y reintentar lote \(2\)/i }))

    await waitFor(() => {
      expect(asignarEquipoDespachoTesting).toHaveBeenCalledTimes(1)
      expect(asignarEquipoDespachoTesting).toHaveBeenCalledWith({
        id_cliente: 26200,
        codigo_despacho: 4556481,
        equipo: '87',
        recibidor: 36921,
        movil: '87',
      })
    })

    await waitFor(() => {
      expect(reintentarMigracionGuia).toHaveBeenCalledWith('73941472431')
      expect(reintentarMigracionGuia).toHaveBeenCalledWith('73941472430')
    })

    expect(await screen.findByText(/2 enviadas/i)).toBeInTheDocument()
    expect(screen.getByText(/Eq: 87 · Rec: 36921 · Móvil: 87/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /editar equipo del despacho \(testing\)/i }),
    ).toBeInTheDocument()
  })

  it('habilita asignación de despacho común en la barra cuando múltiples remisiones sueltas comparten despacho', async () => {
    const remisionesMismoDespacho: DiagnosticoOutput = {
      veredicto: 'PARCIAL',
      es_testing: true,
      items: [
        {
          origen: 'remision',
          codigo_remision: '73941472431',
          codigo_despacho: 4556481,
          id_cliente: 26200,
          equipo: null,
          recibidor: null,
          movil: null,
          cuenta: 'Cuenta Corriente',
          veredicto: 'PARCIAL',
          guias: [
            {
              codigo_remision: '73941472431',
              veredicto: 'PARCIAL',
              resumen: 'Falta equipo.',
              solucion: [],
              checks: [{ id: 'gate_equipo_recibidor', nombre: 'Equipo', resultado: 'no_cumple' }],
            },
          ],
        },
        {
          origen: 'remision',
          codigo_remision: '73941472430',
          codigo_despacho: 4556481,
          id_cliente: 26200,
          equipo: null,
          recibidor: null,
          movil: null,
          cuenta: 'Cuenta Corriente',
          veredicto: 'PARCIAL',
          guias: [
            {
              codigo_remision: '73941472430',
              veredicto: 'PARCIAL',
              resumen: 'Falta equipo.',
              solucion: [],
              checks: [{ id: 'gate_equipo_recibidor', nombre: 'Equipo', resultado: 'no_cumple' }],
            },
          ],
        },
      ],
    }

    vi.mocked(asignarEquipoDespachoTesting).mockResolvedValue({
      id_cliente: 26200,
      codigo_despacho: 4556481,
      equipo: '99',
      recibidor: 555,
      movil: null,
    })

    const user = userEvent.setup()
    render(<ResultadoDiagnostico data={remisionesMismoDespacho} />)

    const botonBarra = screen.getByRole('button', {
      name: /asignar equipo despacho 4556481 \(testing\)/i,
    })
    await user.click(botonBarra)

    await user.type(screen.getByLabelText(/equipo \*/i), '99')
    await user.type(screen.getByLabelText(/recibidor \*/i), '555')
    await user.click(screen.getByRole('button', { name: /solo guardar/i }))

    await waitFor(() => {
      expect(asignarEquipoDespachoTesting).toHaveBeenCalledTimes(1)
      expect(asignarEquipoDespachoTesting).toHaveBeenCalledWith({
        id_cliente: 26200,
        codigo_despacho: 4556481,
        equipo: '99',
        recibidor: 555,
        movil: null,
      })
    })
  })

  it('no muestra botones de asignación de despacho cuando es_testing es false', () => {
    const despachoNoTesting: DiagnosticoOutput = {
      veredicto: 'PARCIAL',
      es_testing: false,
      items: [
        {
          origen: 'despacho',
          codigo_despacho: 4556481,
          id_cliente: 26200,
          equipo: null,
          recibidor: null,
          movil: null,
          cuenta: 'Cuenta Corriente',
          veredicto: 'PARCIAL',
          guias: [
            {
              codigo_remision: '73941472431',
              veredicto: 'PARCIAL',
              resumen: 'Falta equipo.',
              solucion: [],
              checks: [{ id: 'gate_equipo_recibidor', nombre: 'Equipo', resultado: 'no_cumple' }],
            },
          ],
        },
      ],
    }

    render(<ResultadoDiagnostico data={despachoNoTesting} />)

    expect(
      screen.queryByRole('button', { name: /asignar equipo al despacho \(testing\)/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /asignar equipo despacho 4556481 \(testing\)/i }),
    ).not.toBeInTheDocument()
  })
})
