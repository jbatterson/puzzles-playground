/**
 * Yesterday-practice mode: replay prior Pacific daily boards without touching
 * official daily stats / streak / timer keys.
 *
 * Progress is stored under `{gameKey}:practice:{YYYY-MM-DD}:{slot}` so the
 * usual `YYYY-MM-DD` stats scanners never count it.
 */

import { getDateKey } from './dailyPuzzleDate.js'

const YMD_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

/** Uppercase month abbreviations (SEPT not SEP). */
const SHORT_MONTHS = Object.freeze([
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEPT',
  'OCT',
  'NOV',
  'DEC',
])

const PRACTICE_YMD = /^practice:(\d{4}-\d{2}-\d{2})$/

/**
 * Storage dateKey segment for practice progress for a calendar day.
 * @param {string} calendarDateKey YYYY-MM-DD
 * @returns {string} e.g. "practice:2026-09-24"
 */
export function toPracticeStorageDateKey(calendarDateKey) {
  return `practice:${calendarDateKey}`
}

/**
 * Strip a `practice:` storage prefix so Sunday/weekday checks use the Pacific calendar day.
 * Official `YYYY-MM-DD` keys pass through unchanged.
 * @param {string} dateKey
 * @returns {string}
 */
export function toCalendarDateKey(dateKey) {
  const s = String(dateKey || '')
  const m = s.match(PRACTICE_YMD)
  return m ? m[1] : s
}

/** Pacific calendar key for yesterday's daily puzzles. */
export function getYesterdayCalendarKey() {
  return getDateKey(1)
}

/**
 * Short nav label, e.g. "SEPT 23".
 * @param {string} dateKey YYYY-MM-DD
 */
export function getShortMonthDayLabel(dateKey) {
  const m = String(dateKey || '').match(YMD_KEY)
  if (!m) return ''
  const mo = Number(m[2])
  const d = Number(m[3])
  if (!Number.isFinite(mo) || mo < 1 || mo > 12 || !Number.isFinite(d)) return ''
  return `${SHORT_MONTHS[mo - 1]} ${d}`
}

/**
 * In-game date line while viewing yesterday's puzzles, e.g. "SEPT 23 (YESTERDAY)".
 * @param {string} [calendarDateKey] defaults to Pacific yesterday
 */
export function getYesterdayNavDateLabel(calendarDateKey = getYesterdayCalendarKey()) {
  const short = getShortMonthDayLabel(calendarDateKey)
  return short ? `${short} (YESTERDAY)` : 'YESTERDAY'
}

/** True when the path is the game’s `/yesterday` practice URL (not autoplay). */
export function isYesterdayPracticePath(pathname = typeof window !== 'undefined' ? window.location.pathname : '') {
  return /\/yesterday\/?$/.test(String(pathname || ''))
}

/**
 * Today’s puzzle URL for this game entry (strips a trailing `/yesterday`).
 * Preserves `search` (e.g. `?p=2`).
 * @param {string} [pathname]
 * @param {string} [search] including leading `?` when non-empty
 */
export function buildTodayPuzzleUrl(
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
  search = typeof window !== 'undefined' ? window.location.search : ''
) {
  const stripped = String(pathname || '/').replace(/\/yesterday\/?$/, '')
  const withSlash = stripped.endsWith('/') ? stripped : `${stripped}/`
  return `${withSlash}${search || ''}`
}

/**
 * Yesterday-practice URL for this game entry (`…/yesterday`).
 * Preserves `search`.
 * @param {string} [pathname]
 * @param {string} [search]
 */
export function buildYesterdayPracticeUrl(
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
  search = typeof window !== 'undefined' ? window.location.search : ''
) {
  if (isYesterdayPracticePath(pathname)) {
    const normalized = String(pathname || '').replace(/\/+$/, '') || '/yesterday'
    return `${normalized}${search || ''}`
  }
  const base = String(pathname || '/').replace(/\/+$/, '')
  return `${base}/yesterday${search || ''}`
}

/**
 * pushState (or no-op if already there) to yesterday practice; returns whether path changed.
 */
export function pushYesterdayPracticeUrl() {
  if (typeof window === 'undefined') return false
  if (isYesterdayPracticePath()) return false
  window.history.pushState({ puzzleYesterday: 1 }, '', buildYesterdayPracticeUrl())
  return true
}

/**
 * pushState (or no-op if already there) to today’s puzzle URL; returns whether path changed.
 */
export function pushTodayPuzzleUrl() {
  if (typeof window === 'undefined') return false
  if (!isYesterdayPracticePath()) return false
  window.history.pushState({ puzzleYesterday: 0 }, '', buildTodayPuzzleUrl())
  return true
}
