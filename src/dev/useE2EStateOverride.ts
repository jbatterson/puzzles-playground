import { useEffect } from 'react'

/**
 * Test seam: read `?testState=` from the URL.
 * Returns 'completed' or null. Other values are ignored.
 */
export function readE2ETestState(): 'completed' | null {
  if (typeof window === 'undefined') return null
  try {
    const v = new URLSearchParams(window.location.search).get('testState')
    return v === 'completed' ? 'completed' : null
  } catch {
    return null
  }
}

type Handlers = {
  /** Called once on mount when `?testState=completed`. */
  onCompleted?: () => void
}

/**
 * Force a game into a specific UI state for the responsive E2E suite.
 *
 * Dev-only — gated by `import.meta.env.DEV` so production bundles never
 * honor the override. Each game wires this once near its other state setup.
 */
export function useE2EStateOverride(handlers: Handlers) {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!import.meta.env.DEV) return
    const state = readE2ETestState()
    if (state === 'completed' && handlers.onCompleted) handlers.onCompleted()
    // Fire once per mount; handlers identity changes are not relevant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
