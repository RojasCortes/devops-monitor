import { useState } from 'react'

/** State of a dialog that edits `item`, or creates one when it is null. Pass `key` to it so its form starts clean. */
export function useDialog<T>() {
  const [state, setState] = useState<{ open: boolean; item: T | null; key: number }>({
    open: false,
    item: null,
    key: 0,
  })
  return {
    ...state,
    show: (item: T | null) => setState(({ key }) => ({ open: true, item, key: key + 1 })),
    close: () => setState((current) => ({ ...current, open: false })),
  }
}
