import { useCallback, useEffect, useRef, useState } from 'react'

export type CopyStatus = 'idle' | 'copied' | 'error'

export interface UseCopyToClipboardResult {
  readonly status: CopyStatus
  readonly copied: boolean
  readonly failed: boolean
  readonly copy: (text: string) => Promise<boolean>
  readonly reset: () => void
}

const fallbackExecCommandCopy = (text: string): boolean => {
  if (typeof document === 'undefined' || !document.body) return false
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.setAttribute('aria-hidden', 'true')
  textarea.style.position = 'fixed'
  textarea.style.top = '0'
  textarea.style.left = '-9999px'
  textarea.style.opacity = '0'
  textarea.style.pointerEvents = 'none'
  document.body.appendChild(textarea)
  try {
    textarea.focus()
    textarea.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()
  }
}

/**
 * Copia texto al portapapeles usando Clipboard API con fallback a `execCommand`,
 * reporte temporal de error ("No se pudo copiar") y limpieza automática al desmontar.
 */
export const useCopyToClipboard = (resetMs = 1500): UseCopyToClipboardResult => {
  const [status, setStatus] = useState<CopyStatus>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      globalThis.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const reset = useCallback(() => {
    clearTimer()
    setStatus('idle')
  }, [clearTimer])

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      clearTimer()
      let ok = false

      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text)
          ok = true
        } catch {
          ok = false
        }
      }

      if (!ok) {
        ok = fallbackExecCommandCopy(text)
      }

      setStatus(ok ? 'copied' : 'error')
      timerRef.current = globalThis.setTimeout(() => {
        timerRef.current = null
        setStatus('idle')
      }, resetMs)

      return ok
    },
    [clearTimer, resetMs],
  )

  return {
    status,
    copied: status === 'copied',
    failed: status === 'error',
    copy,
    reset,
  }
}
