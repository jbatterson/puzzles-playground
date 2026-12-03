import { useCallback } from 'react'

/** Navigate from a standalone game page back to the playground hub. */
export function useHubNavigate() {
  return useCallback(() => {
    window.location.href = import.meta.env.BASE_URL
  }, [])
}
