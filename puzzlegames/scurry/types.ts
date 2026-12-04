/**
 * Type definitions for the Scurry puzzle game.
 */

/** Raw puzzle definition — the shape of each entry in puzzles.js. */
export interface ScurryPuzzle {
  targets: number[]
  prePlaced: number[]
  maxBugs: number
  /** Number of distinct ordered placement sequences that solve the puzzle. */
  solns?: number
  /** Number of solutions in which every placement pushes an existing bug. */
  conn?: number
  /**
   * Push score of the easiest connected solution (the easiest solution overall when none
   * is connected). Each placement scores the number of bugs it pushes.
   */
  score?: number
  /**
   * Solution in ledger orientation, as comma-separated squares. Bonus puzzles list every
   * solution, separated by " | " (connected first); other tiers list only the
   * lowest-scoring one.
   */
  solution?: string
}

/** A level, after any daily-presentation transform has been applied. */
export type ScurryLevel = ScurryPuzzle

export type ScurryTierKey = 'tutorial' | 'easy' | 'medium' | 'hard' | 'bonus'

export interface ScurryPuzzleData {
  tutorial: ScurryPuzzle[]
  easy: ScurryPuzzle[]
  medium: ScurryPuzzle[]
  hard: ScurryPuzzle[]
  bonus: ScurryPuzzle[]
}

/** A bug on the 5×5 board. `square` uses the sentinel -100 when a bug is falling off. */
export interface ScurryBug {
  id: string | number
  square: number
  isMoving: boolean
  isFalling: boolean
  virtualPos: { row: number; col: number } | null
}

/** Parsed replay URL parameters. */
export interface ReplayParams {
  movesBySlot: Record<number, number[]>
  delayMs: number
  dateKey: string | null
}

/** Work-in-progress state persisted to localStorage. */
export interface WipState {
  bugs: ScurryBug[]
  bugsPlacedCount: number
  history: ScurryBug[][]
  usedUndoOrReset: boolean | null
}

export type ScurryMode = 'tutorial' | 'daily'
