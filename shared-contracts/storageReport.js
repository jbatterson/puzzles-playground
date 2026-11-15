/**
 * Read-only summary of this site's localStorage use, for the hub `?storage` diagnostic page.
 */

import { STORAGE_CLEANUP_REPORT_KEY } from './migrateLegacyGameSlug.js'
import { STORAGE_WRITE_FAILURE_KEY } from './safeStorage.js'

/** localStorage holds UTF-16 strings, so two bytes per character. */
function charsToKB(chars) {
  return Math.round((chars * 2) / 102.4) / 10
}

function groupOf(key) {
  const head = key.split(':')[0]
  if (key.endsWith(':gameState')) return `${head} (resume boards)`
  if (head === 'hubDailySlot') return `hubDailySlot:${key.split(':')[1] ?? ''}`
  return head
}

function parseJson(raw) {
  try {
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/**
 * @returns {{
 *   keys: number,
 *   totalKB: number,
 *   groups: { group: string, keys: number, kB: number }[],
 *   lastCleanup: { at: string, removed: number, freedChars: number } | null,
 *   lastWriteFailure: { at: string, key: string } | null,
 * }}
 */
export function summarizeLocalStorage() {
  const groups = new Map()
  let totalChars = 0
  let keys = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k) continue
      const size = k.length + (localStorage.getItem(k)?.length ?? 0)
      totalChars += size
      keys++
      const g = groupOf(k)
      const cur = groups.get(g) || { keys: 0, chars: 0 }
      cur.keys++
      cur.chars += size
      groups.set(g, cur)
    }
  } catch {
    // storage blocked: report what we have
  }
  const sorted = [...groups.entries()]
    .map(([group, { keys: n, chars }]) => ({ group, keys: n, kB: charsToKB(chars) }))
    .sort((a, b) => b.kB - a.kB)
  let lastCleanup = null
  let lastWriteFailure = null
  try {
    lastCleanup = parseJson(localStorage.getItem(STORAGE_CLEANUP_REPORT_KEY))
    lastWriteFailure = parseJson(localStorage.getItem(STORAGE_WRITE_FAILURE_KEY))
  } catch {
    // ignore
  }
  return { keys, totalKB: charsToKB(totalChars), groups: sorted, lastCleanup, lastWriteFailure }
}

export { charsToKB }
