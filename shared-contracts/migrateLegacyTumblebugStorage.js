/**
 * Browser migration: legacy game slug `dungbeetle` → `tumblebug`.
 * Moves keys (copy, then remove the legacy key) on every load; see `migrateLegacyGameSlug`.
 */

import { migrateLegacyGameSlug } from './migrateLegacyGameSlug.js'

export function migrateLegacyTumblebugStorage() {
  return migrateLegacyGameSlug({ legacy: 'dungbeetle', next: 'tumblebug' })
}
