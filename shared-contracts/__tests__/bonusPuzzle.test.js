import { describe, it, expect, beforeEach } from 'vitest'
import {
  BONUS_SLOT,
  hasBonusPuzzleSupport,
  isBonusDay,
  isBonusUnlocked,
  isBonusComplete,
} from '../bonusPuzzle.js'

/** Sunday */
const SUNDAY = '2026-09-27'
/** Monday */
const MONDAY = '2026-09-28'

describe('bonusPuzzle', () => {
  beforeEach(() => localStorage.clear())

  it('supports rolypoly, scurry, tumblebug, and honeycombs', () => {
    expect(hasBonusPuzzleSupport('rolypoly')).toBe(true)
    expect(hasBonusPuzzleSupport('scurry')).toBe(true)
    expect(hasBonusPuzzleSupport('tumblebug')).toBe(true)
    expect(hasBonusPuzzleSupport('honeycombs')).toBe(true)
    expect(hasBonusPuzzleSupport('scuttlebug')).toBe(false)
    expect(hasBonusPuzzleSupport('sumtiles')).toBe(false)
  })

  it('isBonusDay is true only for Sundays', () => {
    expect(isBonusDay(SUNDAY)).toBe(true)
    expect(isBonusDay(MONDAY)).toBe(false)
    expect(isBonusDay(`practice:${SUNDAY}`)).toBe(true)
    expect(isBonusDay(`practice:${MONDAY}`)).toBe(false)
  })

  it('unlocks from practice storage on a practiced Sunday without reading official keys', () => {
    const practice = `practice:${SUNDAY}`
    expect(isBonusUnlocked('honeycombs', practice)).toBe(false)
    localStorage.setItem(`honeycombs:${SUNDAY}:0`, '1')
    localStorage.setItem(`honeycombs:${SUNDAY}:1`, '1')
    localStorage.setItem(`honeycombs:${SUNDAY}:2`, '1')
    expect(isBonusUnlocked('honeycombs', practice)).toBe(false)
    localStorage.setItem(`honeycombs:${practice}:0`, '1')
    localStorage.setItem(`honeycombs:${practice}:1`, '1')
    localStorage.setItem(`honeycombs:${practice}:2`, '1')
    expect(isBonusUnlocked('honeycombs', practice)).toBe(true)
  })

  it('unlocks Roly Poly on Sundays only when Easy, Med, and Hard are all starred', () => {
    expect(isBonusUnlocked('rolypoly', SUNDAY)).toBe(false)
    localStorage.setItem(`rolypoly:${SUNDAY}:0`, '2')
    localStorage.setItem(`rolypoly:${SUNDAY}:1`, '2')
    expect(isBonusUnlocked('rolypoly', SUNDAY)).toBe(false)
    localStorage.setItem(`rolypoly:${SUNDAY}:2`, '1')
    expect(isBonusUnlocked('rolypoly', SUNDAY)).toBe(false)
    localStorage.setItem(`rolypoly:${SUNDAY}:2`, '2')
    expect(isBonusUnlocked('rolypoly', SUNDAY)).toBe(true)
  })

  it('does not unlock on non-Sundays even with three stars', () => {
    localStorage.setItem(`rolypoly:${MONDAY}:0`, '2')
    localStorage.setItem(`rolypoly:${MONDAY}:1`, '2')
    localStorage.setItem(`rolypoly:${MONDAY}:2`, '2')
    expect(isBonusUnlocked('rolypoly', MONDAY)).toBe(false)
  })

  it('unlocks Scurry after three Sunday completions (stars not required)', () => {
    localStorage.setItem(`scurry:${SUNDAY}:0`, '1')
    localStorage.setItem(`scurry:${SUNDAY}:1`, '1')
    expect(isBonusUnlocked('scurry', SUNDAY)).toBe(false)
    localStorage.setItem(`scurry:${SUNDAY}:2`, '1')
    expect(isBonusUnlocked('scurry', SUNDAY)).toBe(true)
  })

  it('unlocks Honeycombs after three Sunday completions (stars not required)', () => {
    localStorage.setItem(`honeycombs:${SUNDAY}:0`, '1')
    localStorage.setItem(`honeycombs:${SUNDAY}:1`, '2')
    localStorage.setItem(`honeycombs:${SUNDAY}:2`, '1')
    expect(isBonusUnlocked('honeycombs', SUNDAY)).toBe(true)
  })

  it('still requires stars for Tumblebug unlock', () => {
    localStorage.setItem(`tumblebug:${SUNDAY}:0`, '1')
    localStorage.setItem(`tumblebug:${SUNDAY}:1`, '1')
    localStorage.setItem(`tumblebug:${SUNDAY}:2`, '1')
    expect(isBonusUnlocked('tumblebug', SUNDAY)).toBe(false)
    localStorage.setItem(`tumblebug:${SUNDAY}:0`, '2')
    localStorage.setItem(`tumblebug:${SUNDAY}:1`, '2')
    localStorage.setItem(`tumblebug:${SUNDAY}:2`, '2')
    expect(isBonusUnlocked('tumblebug', SUNDAY)).toBe(true)
  })

  it('tracks bonus completion on slot 3', () => {
    expect(isBonusComplete('tumblebug', SUNDAY)).toBe(false)
    localStorage.setItem(`tumblebug:${SUNDAY}:${BONUS_SLOT}`, '1')
    expect(isBonusComplete('tumblebug', SUNDAY)).toBe(true)
  })
})
