import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  toPracticeStorageDateKey,
  toCalendarDateKey,
  getYesterdayCalendarKey,
  getShortMonthDayLabel,
  getYesterdayNavDateLabel,
  isYesterdayPracticePath,
  buildTodayPuzzleUrl,
  buildYesterdayPracticeUrl,
} from '../yesterdayPractice.js'

describe('yesterdayPractice', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('prefixes calendar keys for practice storage', () => {
    expect(toPracticeStorageDateKey('2026-09-24')).toBe('practice:2026-09-24')
  })

  it('strips practice: prefix for calendar weekday checks', () => {
    expect(toCalendarDateKey('practice:2026-09-27')).toBe('2026-09-27')
    expect(toCalendarDateKey('2026-09-28')).toBe('2026-09-28')
  })

  it('formats short month/day with SEPT', () => {
    expect(getShortMonthDayLabel('2026-09-23')).toBe('SEPT 23')
    expect(getShortMonthDayLabel('2026-01-05')).toBe('JAN 5')
  })

  it('builds yesterday nav label', () => {
    expect(getYesterdayNavDateLabel('2026-09-23')).toBe('SEPT 23 (YESTERDAY)')
  })

  it('getYesterdayCalendarKey uses Pacific yesterday', () => {
    // 2026-09-25 20:00 UTC = 13:00 PDT → Sep 25 in LA → yesterday Sep 24
    vi.setSystemTime(new Date('2026-09-25T20:00:00Z'))
    expect(getYesterdayCalendarKey()).toBe('2026-09-24')
  })

  it('detects and builds yesterday practice paths', () => {
    expect(isYesterdayPracticePath('/puzzlegames/scurry/yesterday')).toBe(true)
    expect(isYesterdayPracticePath('/puzzlegames/scurry/yesterday/')).toBe(true)
    expect(isYesterdayPracticePath('/puzzlegames/scurry/')).toBe(false)
    expect(buildYesterdayPracticeUrl('/puzzlegames/scurry/', '?p=2')).toBe(
      '/puzzlegames/scurry/yesterday?p=2'
    )
    expect(buildTodayPuzzleUrl('/puzzlegames/scurry/yesterday', '?p=2')).toBe(
      '/puzzlegames/scurry/?p=2'
    )
  })
})
