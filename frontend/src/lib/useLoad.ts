import { useCallback, useEffect, useState } from 'react'

/** How often a page that shows live data asks for it again. */
export const LIVE_MS = 15_000

type Result<T> = {
  data?: T
  failed: boolean
  load?: (signal: AbortSignal) => Promise<T>
  version: number
}

/**
 * Runs `load` whenever it changes (wrap it in useCallback) or `reload` is called, and every
 * `refreshMs` while the page is visible. The previous data stays available while new data loads,
 * and also if a refresh fails: `failed` then says that it may be out of date.
 */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, refreshMs?: number) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<Result<T>>({ failed: false, version })

  useEffect(() => {
    const controller = new AbortController()
    const run = () =>
      load(controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setResult({ data, failed: false, load, version })
        })
        .catch(() => {
          if (controller.signal.aborted) return
          setResult((previous) => ({ data: previous.data, failed: true, load, version }))
        })
    void run()
    if (!refreshMs) return () => controller.abort()

    const refresh = () => {
      if (!document.hidden) void run()
    }
    const timer = setInterval(refresh, refreshMs)
    // Whoever comes back to the tab sees the present, not what it was when they left.
    document.addEventListener('visibilitychange', refresh)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load, version, refreshMs])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  /** Changes the data right away, before the server confirms it. */
  const update = useCallback(
    (change: (data: T) => T) =>
      setResult((previous) => (previous.data === undefined ? previous : { ...previous, data: change(previous.data) })),
    [],
  )
  const loading = result.load !== load || result.version !== version

  return { data: result.data, loading, failed: result.failed && !loading, reload, update }
}
