import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computeSimpleGameStats } from '../simpleGameStats.js'

const TODAY = '2026-12-06'
const YESTERDAY = '2026-12-05'

describe('computeSimpleGameStats', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(`${TODAY}T20:00:00Z`))
  })

  it('aggregates Scurry played, streak, and stars after a full suite day', () => {
    for (const i of [0, 1, 2]) {
      localStorage.setItem(`scurry:${TODAY}:${i}`, '2')
      localStorage.setItem(`scurry:${YESTERDAY}:${i}`, '1')
    }

    const stats = computeSimpleGameStats('scurry')
    expect(stats.played).toBe(2)
    expect(stats.streak).toBe(2)
    expect(stats.stars).toBe(3)
  })

  it('includes a Bonus star for Scurry when the bonus slot is perfect', () => {
    for (const i of [0, 1, 2]) localStorage.setItem(`scurry:${TODAY}:${i}`, '2')
    localStorage.setItem(`scurry:${TODAY}:3`, '2')

    const stats = computeSimpleGameStats('scurry')
    expect(stats.played).toBe(1)
    expect(stats.stars).toBe(4)
  })
})
