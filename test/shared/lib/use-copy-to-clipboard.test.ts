import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCopyToClipboard } from '../../../src/shared/lib/use-copy-to-clipboard'

describe('useCopyToClipboard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('copia usando navigator.clipboard.writeText y restablece el estado tras 1500 ms', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const { result } = renderHook(() => useCopyToClipboard())

    let ok = false
    await act(async () => {
      ok = await result.current.copy('hola mundo')
    })

    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('hola mundo')
    expect(result.current.copied).toBe(true)
    expect(result.current.failed).toBe(false)

    act(() => {
      vi.advanceTimersByTime(1500)
    })

    expect(result.current.status).toBe('idle')
    expect(result.current.copied).toBe(false)
  })

  it('usa execCommand como respaldo cuando navigator.clipboard.writeText rechaza', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const execCommandMock = vi.fn().mockReturnValue(true)
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommandMock,
    })

    const { result } = renderHook(() => useCopyToClipboard())

    let ok = false
    await act(async () => {
      ok = await result.current.copy('fallback-text')
    })

    expect(ok).toBe(true)
    expect(execCommandMock).toHaveBeenCalledWith('copy')
    expect(result.current.copied).toBe(true)
  })

  it('reporta error temporal cuando fallan clipboard API y execCommand', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    })

    const { result } = renderHook(() => useCopyToClipboard())

    let ok = true
    await act(async () => {
      ok = await result.current.copy('no-copia')
    })

    expect(ok).toBe(false)
    expect(result.current.failed).toBe(true)
    expect(result.current.copied).toBe(false)

    act(() => {
      vi.advanceTimersByTime(1500)
    })

    expect(result.current.status).toBe('idle')
  })

  it('limpia el timeout pendiente al desmontar sin errores', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout')

    const { result, unmount } = renderHook(() => useCopyToClipboard())
    await act(async () => {
      await result.current.copy('cleanup')
    })

    unmount()
    expect(clearSpy).toHaveBeenCalled()
  })
})
