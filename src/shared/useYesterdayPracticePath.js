import { useCallback, useEffect, useRef, useState } from 'react'
import {
  isYesterdayPracticePath,
  pushTodayPuzzleUrl,
  pushYesterdayPracticeUrl,
} from '@shared-contracts/yesterdayPractice.js'

/**
 * URL-driven Yesterday practice: path `/…/yesterday` ↔ viewingYesterday.
 * Menu / completion CTAs call enter/exit; browser Back/Forward sync via popstate.
 *
 * @param {object} [opts]
 * @param {() => void} [opts.onEnter] — set mode/slot when entering practice (menu, link, or Back)
 * @param {() => void} [opts.onExit] — set mode/slot when returning to today
 */
export function useYesterdayPracticePath({ onEnter, onExit } = {}) {
  const [viewingYesterday, setViewingYesterday] = useState(() =>
    typeof window !== 'undefined' ? isYesterdayPracticePath() : false
  )

  const enterYesterday = useCallback(() => {
    onEnter?.()
    pushYesterdayPracticeUrl()
    setViewingYesterday(true)
  }, [onEnter])

  const exitToToday = useCallback(() => {
    onExit?.()
    pushTodayPuzzleUrl()
    setViewingYesterday(false)
  }, [onExit])

  const toggleYesterday = useCallback(() => {
    if (viewingYesterday) exitToToday()
    else enterYesterday()
  }, [viewingYesterday, enterYesterday, exitToToday])

  const viewingYesterdayRef = useRef(viewingYesterday)
  useEffect(() => {
    viewingYesterdayRef.current = viewingYesterday
  }, [viewingYesterday])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const syncFromPath = () => {
      const next = isYesterdayPracticePath()
      if (next === viewingYesterdayRef.current) return
      viewingYesterdayRef.current = next
      if (next) onEnter?.()
      else onExit?.()
      setViewingYesterday(next)
    }
    window.addEventListener('popstate', syncFromPath)
    return () => window.removeEventListener('popstate', syncFromPath)
  }, [onEnter, onExit])

  return {
    viewingYesterday,
    enterYesterday,
    exitToToday,
    toggleYesterday,
  }
}
