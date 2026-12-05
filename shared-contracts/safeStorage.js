/**
 * localStorage writes that survive a full storage quota.
 *
 * Browsers cap storage per site. When a write fails, drop stale resume blobs (`:gameState`, `:wip`)
 * and retry; for progress keys (completions, moves), also drop the remaining resume blobs.
 * Completion, moves, timer, and prefs keys are never removed to make room.
 */

import { isResumeBlobKey, pruneStaleGameStateStorage } from './pruneGameStateStorage.js'

export const STORAGE_WRITE_FAILURE_KEY = 'storage:lastWriteFailure'

function tryWrite(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

function removeGameStateBlobs(exceptKey) {
  const toRemove = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k !== exceptKey && isResumeBlobKey(k)) toRemove.push(k)
    }
  } catch {
    return
  }
  for (const k of toRemove) {
    try {
      localStorage.removeItem(k)
    } catch {
      // ignore
    }
  }
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {boolean} whether the value was stored
 */
export function safeSetItem(key, value) {
  if (tryWrite(key, value)) return true
  pruneStaleGameStateStorage()
  if (tryWrite(key, value)) return true
  if (!isResumeBlobKey(key)) {
    removeGameStateBlobs(key)
    if (tryWrite(key, value)) return true
  }
  tryWrite(STORAGE_WRITE_FAILURE_KEY, JSON.stringify({ at: new Date().toISOString(), key }))
  return false
}
