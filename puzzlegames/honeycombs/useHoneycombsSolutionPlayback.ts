import { useCallback, useEffect, useRef, useState } from 'react'

/** Cadence between number placements during curate Show Solution. */
export const HONEYCOMBS_SOLUTION_PLAYBACK_MS = 280

export type HoneycombsPlaybackStatus = 'off' | 'playing' | 'paused'

/**
 * Curate-mode Show Solution / Pause / Resume for Honeycombs number-step playback.
 *
 * - Enabled on a pristine board (or while paused mid-fill).
 * - Pause only applies during number placement; when the last number lands the
 *   board commits a normal win and this session ends (bee trace is not pausable).
 * - Manual board interaction ends the session until Reset returns to initial.
 */
export function useHoneycombsSolutionPlayback({
  active,
  stepCount,
  resetKey,
  isInitial,
  onStep,
  intervalMs = HONEYCOMBS_SOLUTION_PLAYBACK_MS,
}: {
  active: boolean
  stepCount: number
  resetKey: string | number
  isInitial: boolean
  onStep: () => { ok: boolean; done?: boolean }
  intervalMs?: number
}) {
  const [status, setStatus] = useState<HoneycombsPlaybackStatus>('off')
  const statusRef = useRef(status)
  statusRef.current = status

  const stepRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const onStepRef = useRef(onStep)
  onStepRef.current = onStep
  const stepCountRef = useRef(stepCount)
  stepCountRef.current = Math.max(0, stepCount)
  const intervalRef = useRef(intervalMs)
  intervalRef.current =
    Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : HONEYCOMBS_SOLUTION_PLAYBACK_MS

  const clearTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const stopSession = useCallback(() => {
    clearTimer()
    setStatus('off')
    stepRef.current = 0
  }, [clearTimer])

  const noteManualInteraction = useCallback(() => {
    if (statusRef.current === 'off') return
    clearTimer()
    setStatus('off')
    stepRef.current = 0
  }, [clearTimer])

  const tick = useCallback(() => {
    const total = stepCountRef.current
    const i = stepRef.current
    if (!total || i >= total) {
      clearTimer()
      setStatus('off')
      stepRef.current = 0
      return
    }
    const result = onStepRef.current()
    if (!result?.ok) {
      clearTimer()
      setStatus('off')
      stepRef.current = 0
      return
    }
    stepRef.current = i + 1
    if (result.done || stepRef.current >= total) {
      clearTimer()
      setStatus('off')
      stepRef.current = 0
    }
  }, [clearTimer])

  const startTimer = useCallback(() => {
    clearTimer()
    timerRef.current = window.setInterval(tick, intervalRef.current)
  }, [clearTimer, tick])

  const togglePlayback = useCallback(() => {
    if (!active || stepCountRef.current <= 0) return

    if (statusRef.current === 'playing') {
      clearTimer()
      setStatus('paused')
      return
    }

    if (statusRef.current === 'paused') {
      setStatus('playing')
      startTimer()
      return
    }

    if (!isInitial) return
    stepRef.current = 0
    setStatus('playing')
    startTimer()
  }, [active, isInitial, clearTimer, startTimer])

  useEffect(() => {
    stopSession()
  }, [resetKey, stopSession])

  useEffect(() => {
    if (!active) stopSession()
  }, [active, stopSession])

  useEffect(() => () => clearTimer(), [clearTimer])

  useEffect(() => {
    if (isInitial && status === 'off') stepRef.current = 0
  }, [isInitial, status])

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
