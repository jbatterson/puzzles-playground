/**
 * Optional 4th “bonus” daily slot (Roly Poly, Tumblebug, Scurry, Honeycombs).
 * Offered on Sundays only. Unlock ignores dashboard tier prefs.
 *
 * - Roly Poly / Tumblebug: Easy, Med, and Hard must all be starred (`'2'`).
 * - Scurry / Honeycombs: Easy, Med, and Hard must all be completed (`'1'` or `'2'`).
 */

import { GAME_KEYS } from './gameChrome.js'
import { lsGet } from './hubProgress.js'
import { weekdayIndexSun0 } from './suiteCompletionHeadlines.js'
import { toCalendarDateKey } from './yesterdayPractice.js'

/** Daily puzzle index for the bonus slot (Easy=0 … Hard=2, Bonus=3). */
export const BONUS_SLOT = 3

const BONUS_GAME_KEY_SET = new Set([
  GAME_KEYS.ROLYPOLY,
  GAME_KEYS.SCURRY,
  GAME_KEYS.TUMBLEBUG,
  GAME_KEYS.HONEYCOMBS,
])

/** Unlock by completing Easy/Med/Hard (not necessarily starring). */
const BONUS_UNLOCK_ON_COMPLETE = new Set([GAME_KEYS.SCURRY, GAME_KEYS.HONEYCOMBS])

/** Games that can offer a daily bonus puzzle. */
export function hasBonusPuzzleSupport(gameKey) {
  return BONUS_GAME_KEY_SET.has(gameKey)
}

/** Bonus is only available on Sundays (Pacific calendar date of `dateKey`). */
export function isBonusDay(dateKey) {
  return weekdayIndexSun0(toCalendarDateKey(dateKey)) === 0
}

/**
 * True on Sundays when Easy, Med, and Hard meet this game's unlock bar
 * (indices 0–2). Does not consult suite dashboard tier preferences.
 *
 * `dateKey` may be an official `YYYY-MM-DD` or a practice storage key
 * (`practice:YYYY-MM-DD`). Sunday is judged from the calendar day; completions
 * are read from the storage key as given (so yesterday practice unlocks from
 * practice progress, not the official day).
 */
export function isBonusUnlocked(gameKey, dateKey) {
  if (!hasBonusPuzzleSupport(gameKey) || !dateKey) return false
  if (!isBonusDay(dateKey)) return false
  const completeOk = BONUS_UNLOCK_ON_COMPLETE.has(gameKey)
  for (let i = 0; i < 3; i++) {
    const v = lsGet(`${gameKey}:${dateKey}:${i}`)
    if (completeOk) {
      if (v !== '1' && v !== '2') return false
    } else if (v !== '2') {
      return false
    }
  }
  return true
}

/** Whether the bonus slot is marked complete (`'1'` or `'2'`). */
export function isBonusComplete(gameKey, dateKey) {
  if (!hasBonusPuzzleSupport(gameKey) || !dateKey) return false
  return ['1', '2'].includes(lsGet(`${gameKey}:${dateKey}:${BONUS_SLOT}`))
}

/** Whether the bonus slot is starred. */
export function isBonusPerfect(gameKey, dateKey) {
  if (!hasBonusPuzzleSupport(gameKey) || !dateKey) return false
  return lsGet(`${gameKey}:${dateKey}:${BONUS_SLOT}`) === '2'
}

/** Move/push count for the bonus slot, or null. */
export function loadBonusMoveCount(gameKey, dateKey) {
  if (!hasBonusPuzzleSupport(gameKey) || !dateKey) return null
  const v = lsGet(`${gameKey}:${dateKey}:${BONUS_SLOT}:moves`)
  if (v == null) return null
  const n = parseInt(v, 10)
  return Number.isFinite(n) ? n : null
}
