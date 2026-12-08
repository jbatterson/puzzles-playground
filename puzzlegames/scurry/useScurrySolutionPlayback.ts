import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Cadence between placements during curate Show Solution.
 * Matches the `/yesterday` + `?moves=` replay default (`replayDelay`).
 */
export const SCURRY_SOLUTION_PLAYBACK_MS = 850

/** Short beat before the first placement after pressing Show Solution. */
export const SCURRY_SOLUTION_PLAYBACK_FIRST_MS = 400

export type ScurryPlaybackStatus = 'off' | 'playing' | 'paused'

/**
 * Curate Show Solution / Pause / Resume for Scurry square-placement playback.
 *
 * Driven by placement count + settle flags (same model as URL/`/yesterday` replay)
 * so each step waits for `placeBug` animation instead of a blind interval.
 */
export function useScurrySolutionPlayback({
  active,
  stepCount,
  resetKey,
  isInitial,
  bugsPlacedCount,
  isAnimating,
  isCelebrating,
  onPlaceNext,
}: {
  active: boolean
  stepCount: number
  resetKey: string | number
  isInitial: boolean
  bugsPlacedCount: number
  isAnimating: boolean
  isCelebrating: boolean
  /** Place the square at `bugsPlacedCount` (caller owns the solution list). */
  onPlaceNext: (stepIndex: number) => void
}) {
  const [status, setStatus] = useState<ScurryPlaybackStatus>('off')
  const statusRef = useRef(status)
  statusRef.current = status

  const onPlaceNextRef = useRef(onPlaceNext)
  onPlaceNextRef.current = onPlaceNext
  const stepCountRef = useRef(stepCount)
  stepCountRef.current = Math.max(0, stepCount)

  const stopSession = useCallback(() => {
    setStatus('off')
  }, [])

  const noteManualInteraction = useCallback(() => {
    if (statusRef.current === 'off') return
    setStatus('off')
  }, [])

  const togglePlayback = useCallback(() => {
    if (!active || stepCountRef.current <= 0) return

    if (statusRef.current === 'playing') {
      setStatus('paused')
      return
    }

    if (statusRef.current === 'paused') {
      setStatus('playing')
      return
    }

    if (!isInitial) return
    setStatus('playing')
  }, [active, isInitial])

  useEffect(() => {
    stopSession()
  }, [resetKey, stopSession])

  useEffect(() => {
    if (!active) stopSession()
  }, [active, stopSession])

  useEffect(() => {
    if (status !== 'playing') return
    const total = stepCountRef.current
    if (!total) {
      setStatus('off')
      return
    }
    if (bugsPlacedCount >= total) {
      setStatus('off')
      return
    }
    if (isAnimating || isCelebrating) return

    const delay = bugsPlacedCount === 0 ? SCURRY_SOLUTION_PLAYBACK_FIRST_MS : SCURRY_SOLUTION_PLAYBACK_MS
    const stepIndex = bugsPlacedCount
    const tid = window.setTimeout(() => {
      if (statusRef.current !== 'playing') return
      onPlaceNextRef.current(stepIndex)
    }, delay)
    return () => window.clearTimeout(tid)
  }, [status, bugsPlacedCount, isAnimating, isCelebrating])

  const hasSolution = stepCountRef.current > 0
  const playbackEnabled =
    active &&
    hasSolution &&
    (status === 'playing' || status === 'paused' || (status === 'off' && isInitial))

  return {
    playbackStatus: status,
    playbackEnabled,
    togglePlayback,
    noteManualInteraction,
    stopPlayback: stopSession,
  }
}
