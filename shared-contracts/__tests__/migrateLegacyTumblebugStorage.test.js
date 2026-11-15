import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { migrateLegacyTumblebugStorage } from '../migrateLegacyTumblebugStorage.js'
import { STORAGE_CLEANUP_REPORT_KEY } from '../migrateLegacyGameSlug.js'
import { SUITE_DASHBOARD_PREFS_KEY } from '../suiteDashboardPreferences.js'

const TODAY = '2026-11-15'
const OLD_DAY = '2026-11-14'

describe('migrateLegacyTumblebugStorage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-15T20:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('moves dungbeetle progress, hub slot, prefs, and tutorial resume', () => {
    localStorage.setItem(`dungbeetle:${OLD_DAY}:0`, '2')
    localStorage.setItem(`dungbeetle:${OLD_DAY}:0:moves`, '7')
    localStorage.setItem(`hubDailySlot:dungbeetle:${OLD_DAY}`, '1')
    localStorage.setItem(
      SUITE_DASHBOARD_PREFS_KEY,
      JSON.stringify({
        v: 1,
        puzzleOn: { dungbeetle: false, rolypoly: true },
        tierOn: { dungbeetle: [true, false, true] },
        timerOn: true,
      })
    )
    sessionStorage.setItem('puzzle:tutorialResume:dungbeetle', '{"mode":"tutorial"}')

    migrateLegacyTumblebugStorage()

    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:0`)).toBe('2')
    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:0:moves`)).toBe('7')
    expect(localStorage.getItem(`hubDailySlot:tumblebug:${OLD_DAY}`)).toBe('1')
    expect(localStorage.getItem(`dungbeetle:${OLD_DAY}:0`)).toBeNull()
    expect(localStorage.getItem(`dungbeetle:${OLD_DAY}:0:moves`)).toBeNull()
    expect(localStorage.getItem(`hubDailySlot:dungbeetle:${OLD_DAY}`)).toBeNull()
    expect(sessionStorage.getItem('puzzle:tutorialResume:tumblebug')).toBe('{"mode":"tutorial"}')
    expect(sessionStorage.getItem('puzzle:tutorialResume:dungbeetle')).toBeNull()
    const prefs = JSON.parse(localStorage.getItem(SUITE_DASHBOARD_PREFS_KEY))
    expect(prefs.puzzleOn.tumblebug).toBe(false)
    expect(prefs.puzzleOn.dungbeetle).toBeUndefined()
    expect(prefs.puzzleOn.rolypoly).toBe(true)
    expect(prefs.tierOn.tumblebug).toEqual([true, false, true])
    expect(prefs.tierOn.dungbeetle).toBeUndefined()
  })

  it('drops past-day resume boards instead of moving them, and keeps today’s', () => {
    localStorage.setItem(`dungbeetle:${OLD_DAY}:1:gameState`, '{"big":"board"}')
    localStorage.setItem(`dungbeetle:practice:${OLD_DAY}:0:gameState`, '{"big":"board"}')
    localStorage.setItem(`dungbeetle:${TODAY}:0:gameState`, '{"today":1}')

    const { removed } = migrateLegacyTumblebugStorage()

    expect(removed).toBe(3)
    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:1:gameState`)).toBeNull()
    expect(localStorage.getItem(`tumblebug:practice:${OLD_DAY}:0:gameState`)).toBeNull()
    expect(localStorage.getItem(`tumblebug:${TODAY}:0:gameState`)).toBe('{"today":1}')
    expect(localStorage.length).toBe(2)
    expect(JSON.parse(localStorage.getItem(STORAGE_CLEANUP_REPORT_KEY)).removed).toBe(3)
  })

  it('keeps progress already stored under tumblebug and removes the legacy copy', () => {
    localStorage.setItem(`dungbeetle:${OLD_DAY}:0`, '1')
    localStorage.setItem(`tumblebug:${OLD_DAY}:0`, '2')

    migrateLegacyTumblebugStorage()

    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:0`)).toBe('2')
    expect(localStorage.getItem(`dungbeetle:${OLD_DAY}:0`)).toBeNull()
  })

  it('cleans up legacy keys left by the earlier copy-only migration', () => {
    localStorage.setItem('tumblebug:migratedFromDungBeetle:v1', '1')
    localStorage.setItem(`dungbeetle:${OLD_DAY}:2`, '2')
    localStorage.setItem(`tumblebug:${OLD_DAY}:2`, '2')
    localStorage.setItem(`dungbeetle:${OLD_DAY}:2:gameState`, '{"big":"board"}')

    migrateLegacyTumblebugStorage()

    expect(localStorage.getItem(`dungbeetle:${OLD_DAY}:2`)).toBeNull()
    expect(localStorage.getItem(`dungbeetle:${OLD_DAY}:2:gameState`)).toBeNull()
    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:2`)).toBe('2')
  })

  it('leaves the legacy key in place when the new key cannot be written', () => {
    localStorage.setItem(`dungbeetle:${OLD_DAY}:0`, '2')
    const spy = vi.spyOn(Object.getPrototypeOf(localStorage), 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

    migrateLegacyTumblebugStorage()
    spy.mockRestore()

    expect(localStorage.getItem(`dungbeetle:${OLD_DAY}:0`)).toBe('2')
    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:0`)).toBeNull()
  })
})
