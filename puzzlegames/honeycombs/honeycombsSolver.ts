/**
 * Unique-path solver for Honeycombs (curate Show Solution, tooling).
 * Returns the cell path as values 1…n, or null if not uniquely solvable.
 */

import { areAdjacent, buildCells, honeycombCellCount } from './honeycombsGeometry'
import type { HoneycombsClue, HoneycombsPuzzle, HoneycombsSize } from './types'

export interface HoneycombsSolutionCell {
  row: number
  col: number
  value: number
}

function adjacencyList(size: HoneycombsSize): number[][] {
  const cells = buildCells(size)
  return cells.map((a, i) =>
    cells
      .map((b, j) => (i !== j && areAdjacent(size, a.row, a.col, b.row, b.col) ? j : -1))
      .filter((j) => j >= 0)
  )
}

function clueIndexMap(size: HoneycombsSize, clues: HoneycombsClue[]): Map<number, number> {
  const cells = buildCells(size)
  const byKey = new Map(cells.map((c, i) => [`${c.row},${c.col}`, i]))
  const out = new Map<number, number>()
  for (const [r, c, v] of clues) {
    const idx = byKey.get(`${r},${c}`)
    if (idx === undefined) throw new Error(`Honeycombs clue off-grid: ${r},${c}`)
    out.set(idx, v)
  }
  return out
}

/**
 * Find the unique Hamiltonian path consistent with the clues.
 * @returns ordered cells for values 1…n, or null if zero/multiple solutions (capped search).
 */
export function solveHoneycombsPuzzle(
  puzzle: HoneycombsPuzzle,
  limit = 2
): HoneycombsSolutionCell[] | null {
  const cells = buildCells(puzzle.size)
  const n = honeycombCellCount(puzzle.size)
  const adj = adjacencyList(puzzle.size)
  const clueCell = clueIndexMap(puzzle.size, puzzle.clues)
  const cellOfVal = new Map([...clueCell].map(([cell, val]) => [val, cell]))
  const found: number[][] = []
  const path: number[] = []
  const used = new Set<number>()

  const go = () => {
    if (found.length >= limit) return
    const value = path.length + 1
    if (value > n) {
      found.push([...path])
      return
    }
    const forced = cellOfVal.get(value)
    const pool = path.length === 0 ? cells.map((_, i) => i) : adj[path[path.length - 1]]!
    for (const cell of pool) {
      if (used.has(cell)) continue
      if (forced !== undefined ? cell !== forced : clueCell.has(cell)) continue
      path.push(cell)
      used.add(cell)
      go()
      used.delete(cell)
      path.pop()
      if (found.length >= limit) return
    }
  }
  go()
  if (found.length !== 1) return null
  const only = found[0]!
  return only.map((cellIdx, i) => {
    const cell = cells[cellIdx]!
    return { row: cell.row, col: cell.col, value: i + 1 }
  })
}

/** Non-clue placements in value order — one Show Solution playback step each. */
export function solutionPlaybackSteps(puzzle: HoneycombsPuzzle): HoneycombsSolutionCell[] {
  const solution = solveHoneycombsPuzzle(puzzle, 2)
  if (!solution) return []
  const clueValues = new Set(puzzle.clues.map(([, , v]) => v))
  return solution.filter((step) => !clueValues.has(step.value))
}
