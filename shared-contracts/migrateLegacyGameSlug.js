/**
 * Move a renamed game's browser storage from its legacy slug to the current one.
 *
 * Runs on every page load (one cheap key scan) so legacy keys left behind by earlier
 * copy-only migrations get cleaned up. A legacy key is removed only after the new key holds
 * a value. Resume blobs (`:gameState`) from past days are dropped instead of moved.
 */

import { getDailyKey } from './dailyPuzzleDate.js'
import { isStaleGameStateKey } from './pruneGameStateStorage.js'
import { SUITE_DASHBOARD_PREFS_KEY } from './suiteDashboardPreferences.js'

export const STORAGE_CLEANUP_REPORT_KEY = 'storage:lastCleanup'

function lsGet(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function lsSet(key, val) {
  try {
    localStorage.setItem(key, val)
    return true
  } catch {
    return false
  }
}

function lsRemove(key) {
  try {
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

function migratePrefs(legacy, next) {
  const raw = lsGet(SUITE_DASHBOARD_PREFS_KEY)
  if (!raw) return
  let p
  try {
    p = JSON.parse(raw)
  } catch {
    return
  }
  if (!p || typeof p !== 'object') return
  let changed = false

  if (p.puzzleOn && typeof p.puzzleOn === 'object' && legacy in p.puzzleOn) {
    if (typeof p.puzzleOn[next] !== 'boolean') p.puzzleOn[next] = p.puzzleOn[legacy]
    delete p.puzzleOn[legacy]
    changed = true
  }

  if (p.tierOn && typeof p.tierOn === 'object' && legacy in p.tierOn) {
    const leg = p.tierOn[legacy]
    const cur = p.tierOn[next]
    if (Array.isArray(leg) && leg.length === 3 && (!Array.isArray(cur) || cur.length !== 3)) {
      p.tierOn[next] = [...leg]
    }
    delete p.tierOn[legacy]
    changed = true
  }

  if (changed) lsSet(SUITE_DASHBOARD_PREFS_KEY, JSON.stringify(p))
}

function migrateTutorialResume(legacy, next) {
  if (typeof sessionStorage === 'undefined') return
  try {
    const legacyKey = `puzzle:tutorialResume:${legacy}`
    const leg = sessionStorage.getItem(legacyKey)
    if (leg == null) return
    const nextKey = `puzzle:tutorialResume:${next}`
    if (sessionStorage.getItem(nextKey) == null) sessionStorage.setItem(nextKey, leg)
    sessionStorage.removeItem(legacyKey)
  } catch {
    // ignore
  }
}

function recordCleanup(removed, freedChars) {
  if (removed === 0) return
  let prior = null
  try {
    prior = JSON.parse(lsGet(STORAGE_CLEANUP_REPORT_KEY) || 'null')
  } catch {
    prior = null
  }
  const report = {
    at: new Date().toISOString(),
    removed: removed + (prior?.removed ?? 0),
    freedChars: freedChars + (prior?.freedChars ?? 0),
  }
  lsSet(STORAGE_CLEANUP_REPORT_KEY, JSON.stringify(report))
}

/**
 * @param {{ legacy: string, next: string }} slugs
 * @returns {{ removed: number, freedChars: number }}
 */
export function migrateLegacyGameSlug({ legacy, next }) {
  const result = { removed: 0, freedChars: 0 }
  if (typeof window === 'undefined') return result

  const gamePrefix = `${legacy}:`
  const hubPrefix = `hubDailySlot:${legacy}:`
  const keys = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && (k.startsWith(gamePrefix) || k.startsWith(hubPrefix))) keys.push(k)
    }
  } catch {
    return result
  }

  const today = getDailyKey()
  const dropKey = (k, v) => {
    if (lsRemove(k)) {
      result.removed++
      result.freedChars += k.length + (v?.length ?? 0)
    }
  }

  // Drop stale resume blobs first so the moves below have room.
  const toMove = []
  for (const k of keys) {
    if (isStaleGameStateKey(k, today, [legacy])) dropKey(k, lsGet(k))
    else toMove.push(k)
  }

  for (const oldKey of toMove) {
    const v = lsGet(oldKey)
    if (v == null) continue
    const newKey = oldKey.startsWith(hubPrefix)
      ? `hubDailySlot:${next}:${oldKey.slice(hubPrefix.length)}`
      : `${next}:${oldKey.slice(gamePrefix.length)}`
    const existing = lsGet(newKey)
    if (existing == null) {
      if (!lsSet(newKey, v)) continue
      result.freedChars -= newKey.length + v.length
    }
    dropKey(oldKey, v)
  }

  migratePrefs(legacy, next)
  migrateTutorialResume(legacy, next)
  recordCleanup(result.removed, result.freedChars)
  return result
}
