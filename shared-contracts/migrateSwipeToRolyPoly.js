/**
 * Browser migration: legacy game slug `swipe` → `rolypoly`.
 * Moves keys (copy, then remove the legacy key) on every load; see `migrateLegacyGameSlug`.
 */

import { migrateLegacyGameSlug } from './migrateLegacyGameSlug.js'

export function migrateSwipeToRolyPoly() {
  return migrateLegacyGameSlug({ legacy: 'swipe', next: 'rolypoly' })
}
