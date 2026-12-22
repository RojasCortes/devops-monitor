import { useEffect, useState } from 'react'

const SLOW_AFTER_MS = 4000

/** True once `waiting` has lasted long enough to deserve an explanation. */
export function useSlow(waiting: boolean) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [waiting])
  return slow
}
