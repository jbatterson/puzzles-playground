/**
 * Deterministic per-day orientation for daily Scurry: horizontal mirror (optional) then
 * 0/90/180/270° clockwise on the 5×5 index grid (cells 1–25). Curate/tutorial use raw levels.
 */

import { mulberry32, hashStr } from '@shared-contracts/prng'
import type { ScurryPuzzle } from './types'

const GRID = 5

type Pair = [number, number]

/** Left–right mirror within the row. */
function reflectHorizontal(r: number, c: number): Pair {
  return [r, GRID - 1 - c]
}

/** One quarter-turn clockwise (row grows down, col grows right). */
function rotate90CW(r: number, c: number): Pair {
  return [c, GRID - 1 - r]
}

function applyOrientation(r: number, c: number, reflectH: boolean, rotQuarters: number): Pair {
  let rr = r
  let cc = c
  if (reflectH) {
    ;[rr, cc] = reflectHorizontal(rr, cc)
  }
  for (let i = 0; i < rotQuarters; i++) {
    ;[rr, cc] = rotate90CW(rr, cc)
  }
  return [rr, cc]
}

export function scurryTransformCellIndex(sq: number, reflectH: boolean, rotQuarters: number): number
export function scurryTransformCellIndex(sq: null, reflectH: boolean, rotQuarters: number): null
export function scurryTransformCellIndex(
  sq: undefined,
  reflectH: boolean,
  rotQuarters: number
): undefined
export function scurryTransformCellIndex(
  sq: number | null | undefined,
  reflectH: boolean,
  rotQuarters: number
): number | null | undefined
export function scurryTransformCellIndex(
  sq: number | null | undefined,
  reflectH: boolean,
  rotQuarters: number
): number | null | undefined {
  if (sq == null || typeof sq !== 'number' || sq < 1 || sq > GRID * GRID) return sq
  const r = Math.floor((sq - 1) / GRID)
  const c = (sq - 1) % GRID
  const [rr, cc] = applyOrientation(r, c, reflectH, rotQuarters)
  return rr * GRID + cc + 1
}

function remapCellArray(arr: number[], reflectH: boolean, rotQuarters: number): number[] {
  if (!Array.isArray(arr)) return arr
  return arr.map((sq) => scurryTransformCellIndex(sq, reflectH, rotQuarters))
}

/**
 * @param dailyIdx 0 | 1 | 2
 * @param dateKey  YYYY-MM-DD (same as `getDailyKey()`)
 */
export function applyScurryDailyPresentation(
  rawLevel: ScurryPuzzle | null | undefined,
  dateKey: string,
  dailyIdx: number
): ScurryPuzzle | null | undefined {
  if (!rawLevel) return rawLevel
  const seed = hashStr(`scurry|dailyOrientation|v1|${dateKey}|${dailyIdx}`)
  const rand = mulberry32(seed)
  const rotQuarters = Math.floor(rand() * 4)
  const reflectH = rand() < 0.5
  return {
    maxBugs: rawLevel.maxBugs,
    targets: remapCellArray(rawLevel.targets, reflectH, rotQuarters),
    prePlaced: remapCellArray(rawLevel.prePlaced, reflectH, rotQuarters),
  }
}

function assertBijections(): void {
  for (let reflectH = 0; reflectH <= 1; reflectH++) {
    for (let rot = 0; rot < 4; rot++) {
      const seen = new Set<number>()
      for (let i = 1; i <= GRID * GRID; i++) {
        seen.add(scurryTransformCellIndex(i, Boolean(reflectH), rot))
      }
      if (seen.size !== GRID * GRID) {
        throw new Error(`Scurry orientation not bijective: reflect=${reflectH} rot=${rot}`)
      }
    }
  }
}

assertBijections()
