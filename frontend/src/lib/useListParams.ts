import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

export const PAGE_SIZE = 10
const SEARCH_DELAY_MS = 300

/**
 * Filters and page of a list, kept in the URL so a filtered list survives a reload and can be shared.
 * `text` is what the person is typing; `query` follows it after a short pause.
 */
export function useListParams() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1)

  const [text, setText] = useState(query)
  const [syncedQuery, setSyncedQuery] = useState(query)
  if (query !== syncedQuery) {
    setSyncedQuery(query)
    setText(query)
  }

  const updateParams = useCallback(
    (changes: Record<string, string>, replace = false) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          // Any change other than the page itself starts again from the first page.
          next.delete('page')
          for (const [name, value] of Object.entries(changes)) {
            if (value) next.set(name, value)
            else next.delete(name)
          }
          return next
        },
        { replace },
      )
    },
    [setParams],
  )

  useEffect(() => {
    if (text === query) return
    const timer = setTimeout(() => updateParams({ q: text }, true), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text, query, updateParams])

  const setPage = useCallback(
    (next: number, replace = false) => updateParams({ page: next > 1 ? String(next) : '' }, replace),
    [updateParams],
  )

  return { params, query, text, setText, page, setPage, updateParams }
}

/** Goes back to the last page when the current one no longer exists, such as after deactivating its last row. */
export function useLastPage(
  { page, setPage }: Pick<ReturnType<typeof useListParams>, 'page' | 'setPage'>,
  { data, loading }: { data?: { totalPages: number }; loading: boolean },
) {
  useEffect(() => {
    if (!loading && data && data.totalPages > 0 && page > data.totalPages) setPage(data.totalPages, true)
  }, [data, loading, page, setPage])
}
