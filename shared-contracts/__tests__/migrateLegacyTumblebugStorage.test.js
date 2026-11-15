import { beforeEach, describe, expect, it } from 'vitest'
import { migrateLegacyTumblebugStorage } from '../migrateLegacyTumblebugStorage.js'
import { SUITE_DASHBOARD_PREFS_KEY } from '../suiteDashboardPreferences.js'

const SENTINEL = 'tumblebug:migratedFromDungBeetle:v1'

describe('migrateLegacyTumblebugStorage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('copies dungbeetle storage, hub slot, prefs, and tutorial resume', () => {
    localStorage.setItem('dungbeetle:2026-11-14:0', '2')
    localStorage.setItem('dungbeetle:2026-11-14:0:moves', '7')
    localStorage.setItem('hubDailySlot:dungbeetle:2026-11-14', '1')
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

    expect(localStorage.getItem('tumblebug:2026-11-14:0')).toBe('2')
    expect(localStorage.getItem('tumblebug:2026-11-14:0:moves')).toBe('7')
    expect(localStorage.getItem('hubDailySlot:tumblebug:2026-11-14')).toBe('1')
    expect(sessionStorage.getItem('puzzle:tutorialResume:tumblebug')).toBe('{"mode":"tutorial"}')
    const prefs = JSON.parse(localStorage.getItem(SUITE_DASHBOARD_PREFS_KEY))
    expect(prefs.puzzleOn.tumblebug).toBe(false)
    expect(prefs.puzzleOn.dungbeetle).toBeUndefined()
    expect(prefs.puzzleOn.rolypoly).toBe(true)
    expect(prefs.tierOn.tumblebug).toEqual([true, false, true])
    expect(prefs.tierOn.dungbeetle).toBeUndefined()
    expect(localStorage.getItem(SENTINEL)).toBe('1')
  })

  it('does not overwrite progress already stored under tumblebug', () => {
    localStorage.setItem('dungbeetle:2026-11-14:0', '1')
    localStorage.setItem('tumblebug:2026-11-14:0', '2')

    migrateLegacyTumblebugStorage()

    expect(localStorage.getItem('tumblebug:2026-11-14:0')).toBe('2')
  })

  it('runs only once', () => {
    migrateLegacyTumblebugStorage()
    localStorage.setItem('dungbeetle:2026-11-14:1', '2')

    migrateLegacyTumblebugStorage()

    expect(localStorage.getItem('tumblebug:2026-11-14:1')).toBeNull()
  })
})
