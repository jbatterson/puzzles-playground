/** Typings for mixpanel.js — kept alongside the JS for consumers that typecheck. */

export const START_PUZZLE: string
export const COMPLETE_PUZZLE: string
export const UNDO_PUZZLE: string
export const RETRY_PUZZLE: string
export const SHARE_PUZZLE: string
export const OPEN_SHARE_MODAL: string

export const PUZZLE_DIFFICULTY_TIERS: readonly ['easy', 'medium', 'hard']

export function trackAnalyticsEvent(event: string, game: string, difficulty?: string): void
