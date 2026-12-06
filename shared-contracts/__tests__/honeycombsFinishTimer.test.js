/**
 * Regression: the Honeycombs finish screen must show the time spent on the daily puzzles,
 * not 0:00. Plays the real page for 10 seconds, then reopens it with the finish screen
 * (`?testState=completed`) and checks the recorded time.
 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Honeycombs from '../../puzzlegames/honeycombs/honeycombs.tsx'

const DAY = '2026-12-05'

describe('Honeycombs finish-screen timer', () => {
  let container

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: false })
    vi.setSystemTime(new Date(`${DAY}T18:00:00Z`))
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('shows the played time on the finish screen after all daily puzzles are solved', () => {
    // Play for 10 seconds on the first daily puzzle.
    let root = createRoot(container)
    act(() => root.render(createElement(Honeycombs)))
    act(() => vi.advanceTimersByTime(10_000))
    act(() => root.unmount())
    expect(localStorage.getItem(`honeycombs:${DAY}:suiteTimerBankMs`)).toBe('10000')

    // Mark the three daily puzzles solved (what markSolved writes), then open the finish screen.
    for (const i of [0, 1, 2]) localStorage.setItem(`honeycombs:${DAY}:${i}`, '2')
    window.history.replaceState(null, '', '/?testState=completed')
    root = createRoot(container)
    act(() => root.render(createElement(Honeycombs)))
    act(() => vi.advanceTimersByTime(1_000))

    expect(localStorage.getItem(`honeycombs:${DAY}:suiteElapsedMs`)).toBe('10000')
    expect(container.textContent).toContain('0:10')
    expect(container.textContent).not.toMatch(/\b0:00\b/)
    act(() => root.unmount())
  })
})
