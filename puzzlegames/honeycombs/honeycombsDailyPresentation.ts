/**
 * Deterministic per-day presentation for daily Honeycombs: optional complement of clue
 * values (v → n+1−v) so the path direction feels reversed while staying a valid 1…n trace.
 * Tutorial and curate use raw puzzles from puzzles.js.
 */

import { mulberry32, hashStr } from '@shared-contracts/prng'
import { honeycombCellCount } from './honeycombsGeometry'
import type { HoneycombsPuzzle } from './types'

export function applyHoneycombsDailyPresentation(
  rawPuzzle: HoneycombsPuzzle,
  dateKey: string,
  dailyIdx: number
): HoneycombsPuzzle
export function applyHoneycombsDailyPresentation(
  rawPuzzle: null,
  dateKey: string,
  dailyIdx: number
): null
export function applyHoneycombsDailyPresentation(
  rawPuzzle: undefined,
  dateKey: string,
  dailyIdx: number
): undefined
export function applyHoneycombsDailyPresentation(
  rawPuzzle: HoneycombsPuzzle | null | undefined,
  dateKey: string,
  dailyIdx: number
): HoneycombsPuzzle | null | undefined
export function applyHoneycombsDailyPresentation(
  rawPuzzle: HoneycombsPuzzle | null | undefined,
  dateKey: string,
  dailyIdx: number
): HoneycombsPuzzle | null | undefined {
  if (!rawPuzzle) return rawPuzzle
  const seed = hashStr(`honeycombs|dailyPathComplement|v1|${dateKey}|${dailyIdx}`)
  const rand = mulberry32(seed)
  const reverse = rand() < 0.5
  if (!reverse) return rawPuzzle

  const n = honeycombCellCount(rawPuzzle.size)
  return {
    size: rawPuzzle.size,
    clues: rawPuzzle.clues.map(([r, c, v]) => [r, c, n + 1 - v]),
  }
}
