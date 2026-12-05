import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_WRITE_FAILURE_KEY, safeSetItem } from '../safeStorage.js'

const TODAY = '2026-11-15'
const OLD_DAY = '2026-11-14'

/** Fake a per-site quota (in characters) on top of jsdom's localStorage. */
function limitStorageTo(capacityChars) {
  const proto = Object.getPrototypeOf(localStorage)
  const original = proto.setItem
  return vi.spyOn(proto, 'setItem').mockImplementation(function (key, value) {
    let used = 0
    for (let i = 0; i < this.length; i++) {
      const k = this.key(i)
      if (k !== key) used += k.length + (this.getItem(k)?.length ?? 0)
    }
    if (used + key.length + String(value).length > capacityChars) {
      throw new DOMException('full', 'QuotaExceededError')
    }
    return original.call(this, key, value)
  })
}

describe('safeSetItem', () => {
  let spy

  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-15T20:00:00Z'))
  })

  afterEach(() => {
    spy?.mockRestore()
    spy = null
    vi.useRealTimers()
  })

  it('writes normally when there is room', () => {
    expect(safeSetItem(`tumblebug:${TODAY}:0`, '2')).toBe(true)
    expect(localStorage.getItem(`tumblebug:${TODAY}:0`)).toBe('2')
  })

  it('drops past-day resume boards to make room for a completion', () => {
    localStorage.setItem(`tumblebug:${OLD_DAY}:0:gameState`, 'x'.repeat(500))
    localStorage.setItem(`rolypoly:${OLD_DAY}:1`, '2')
    spy = limitStorageTo(560)

    expect(safeSetItem(`tumblebug:${TODAY}:0`, '2')).toBe(true)
    expect(localStorage.getItem(`tumblebug:${TODAY}:0`)).toBe('2')
    expect(localStorage.getItem(`tumblebug:${OLD_DAY}:0:gameState`)).toBeNull()
    expect(localStorage.getItem(`rolypoly:${OLD_DAY}:1`)).toBe('2')
  })

  it('drops today’s resume boards too when a completion still does not fit', () => {
    localStorage.setItem(`scuttlebug:${TODAY}:1:gameState`, 'x'.repeat(500))
    localStorage.setItem(`scuttlebug:${OLD_DAY}:0`, '1')
    spy = limitStorageTo(560)

    expect(safeSetItem(`tumblebug:${TODAY}:0`, '2')).toBe(true)
    expect(localStorage.getItem(`scuttlebug:${TODAY}:1:gameState`)).toBeNull()
    expect(localStorage.getItem(`scuttlebug:${OLD_DAY}:0`)).toBe('1')
  })

  it('never removes other boards from today to save a resume board', () => {
    localStorage.setItem(`scuttlebug:${TODAY}:1:gameState`, 'x'.repeat(500))
    spy = limitStorageTo(560)

    expect(safeSetItem(`tumblebug:${TODAY}:0:gameState`, 'y'.repeat(100))).toBe(false)
    expect(localStorage.getItem(`scuttlebug:${TODAY}:1:gameState`)).toBe('x'.repeat(500))
  })

  it('treats Scurry in-progress boards as resume boards when making room', () => {
    localStorage.setItem(`scurry:${OLD_DAY}:0:wip`, 'x'.repeat(500))
    localStorage.setItem(`scurry:${OLD_DAY}:0`, '2')
    spy = limitStorageTo(560)

    expect(safeSetItem(`scurry:${TODAY}:1`, '1')).toBe(true)
    expect(localStorage.getItem(`scurry:${TODAY}:1`)).toBe('1')
    expect(localStorage.getItem(`scurry:${OLD_DAY}:0:wip`)).toBeNull()
    expect(localStorage.getItem(`scurry:${OLD_DAY}:0`)).toBe('2')
  })

  it('records the failure when nothing can be freed', () => {
    localStorage.setItem(`rolypoly:${OLD_DAY}:0`, 'x'.repeat(500))
    spy = limitStorageTo(640)

    expect(safeSetItem(`tumblebug:${TODAY}:0:moves`, 'y'.repeat(100))).toBe(false)
    spy.mockRestore()
    spy = null
    const failure = JSON.parse(localStorage.getItem(STORAGE_WRITE_FAILURE_KEY))
    expect(failure.key).toBe(`tumblebug:${TODAY}:0:moves`)
  })
})
