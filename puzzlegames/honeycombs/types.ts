/**
 * Type definitions for the Honeycombs puzzle game.
 */

export type HoneycombsSize = 'small' | 'medium' | 'large'

export type HoneycombsClue = [row: number, col: number, value: number]

export interface HoneycombsPuzzle {
  size: HoneycombsSize
  clues: HoneycombsClue[]
  /** Difficulty metric: gaps in the clue sequence with 2+ plausible fills (see tools/honeycombs/ambiguousGaps.mjs). */
  ambGaps?: number
  /** Difficulty metric: blank cells inside those ambiguous gaps. */
  ambCells?: number
}

export interface HoneycombsPuzzleData {
  tutorial: HoneycombsPuzzle[]
  easy: HoneycombsPuzzle[]
  medium: HoneycombsPuzzle[]
  hard: HoneycombsPuzzle[]
  /** Playtest tier (3-clue puzzles); reachable in curate mode, not served as a daily puzzle. */
  bonus?: HoneycombsPuzzle[]
}

/** A raw cell returned by `buildCells()` — coordinates are pre-offset. */
export interface HoneycombsRawCell {
  row: number
  col: number
  cx: number
  cy: number
}

/** A game cell held in component state — cx/cy are final viewBox coordinates. */
export interface HoneycombsCell extends HoneycombsRawCell {
  value: number | null
  isClue: boolean
}

/** Snapshot of cell values at one point in history (undo stack entry). */
export type HoneycombsMoveSnapshot = (number | null)[]

/** Result of validating the current cell values as a 1…n path. */
export type HoneycombsPathTrace =
  | { complete: true; cells: HoneycombsCell[] }
  | { complete: false; cells: HoneycombsCell[]; bad?: 'duplicate' | 'missing' }

/** Persistence layer payload (v1). */
export interface HoneycombsSavedGameState {
  solved: boolean
  activeDigit: number | null
  usedUndoOrReset: boolean
  cells: HoneycombsCell[]
  moveHistory: HoneycombsMoveSnapshot[]
}

/** CTA descriptor used by HoneycombsBoard's `finalSolvedAction`. */
export interface HoneycombsFinalSolvedAction {
  label: string
  href?: string
  onClick?: () => void
}

export type HoneycombsMode = 'tutorial' | 'daily'
