/**
 * Push-count score for Scurry Bonus puzzles.
 *
 * Each placement scores +1 for every bug it pushes, counting bugs pushed further
 * down a chain. The placed bug itself scores nothing. A connected solution's
 * score is the sum over its placements. A puzzle's score is the lower score of
 * its connected solutions, so it reflects the easiest route through the puzzle.
 *
 * Run:
 *   node tools/scurry/scoreBonusPushes.mjs
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import { isConnectedSolution } from '../../puzzlegames/scurry/scurrySolver.ts'
import {
  formatOrderedSolutions,
  orderedSolutions,
  parseSolutionString,
  storesSingleSolution,
} from './scurryLedgerFormat.mjs'

const GRID = 5
const DIRECTIONS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
]

/** Squares (1-25, row-major) lying in each direction from `click`, nearest first. */
function raysFrom(click) {
  const r0 = Math.floor((click - 1) / GRID)
  const c0 = (click - 1) % GRID
  const rays = []
  for (const [dr, dc] of DIRECTIONS) {
    const ray = []
    for (let r = r0 + dr, c = c0 + dc; r >= 0 && r < GRID && c >= 0 && c < GRID; r += dr, c += dc) {
      ray.push(r * GRID + c + 1)
    }
    if (ray.length > 0) rays.push(ray)
  }
  return rays
}

/**
 * Play one placement on a set of occupied squares, mirroring the solver's applyMove.
 * Returns the new occupied set and the number of bugs pushed (chain members included).
 */
export function playMove(occupied, click) {
  if (occupied.has(click)) throw new Error(`square ${click} is already occupied`)
  const next = new Set(occupied)
  let pushes = 0
  for (const ray of raysFrom(click)) {
    if (!occupied.has(ray[0])) continue
    let chainLen = 1
    while (chainLen < ray.length && occupied.has(ray[chainLen])) chainLen += 1
    pushes += chainLen
    for (let i = chainLen - 1; i >= 0; i -= 1) {
      next.delete(ray[i])
      if (i + 1 < ray.length) next.add(ray[i + 1])
    }
  }
  next.add(click)
  return { next, pushes }
}

/**
 * Score one ordered solution. `perMove` lists the pushes for each placement;
 * `solved` confirms the replay ends on the targets.
 */
export function scoreSolution(puzzle, moves) {
  let occupied = new Set(puzzle.prePlaced)
  const perMove = []
  for (const click of moves) {
    const step = playMove(occupied, click)
    perMove.push(step.pushes)
    occupied = step.next
  }
  const targets = new Set(puzzle.targets)
  const solved = occupied.size === targets.size && [...occupied].every((sq) => targets.has(sq))
  return {
    perMove,
    total: perMove.reduce((sum, n) => sum + n, 0),
    connected: perMove.every((n) => n > 0),
    solved,
  }
}

/**
 * Push score from already-enumerated solutions: the lower total among the connected
 * ones, or null when none is connected.
 */
export function pushScoreFromSolutions(puzzle, solutions) {
  const totals = solutions
    .filter((moves) => isConnectedSolution(puzzle, moves))
    .map((moves) => scoreSolution(puzzle, moves).total)
  return totals.length > 0 ? Math.min(...totals) : null
}

/**
 * Ledger fields for a Bonus puzzle: every solution (connected ones first) and the push
 * score of its easiest connected solution. A puzzle with no connected solution (any puzzle
 * with no starting bugs, and some with two) is scored by its lowest-scoring solution
 * instead. Throws when the puzzle has no solution at all.
 */
export function bonusLedgerFields(puzzle) {
  const solutions = orderedSolutions(puzzle)
  if (storesSingleSolution({ ...puzzle, solns: solutions.length })) {
    return lowestScoringSolutionFields(puzzle)
  }
  if (solutions.length === 0) {
    throw new Error('Bonus puzzle has no solution to score')
  }
  const totalsOf = (list) => list.map((solution) => scoreSolution(puzzle, solution.moves).total)
  const connected = totalsOf(solutions.filter((solution) => solution.connected))
  const totals = connected.length > 0 ? connected : totalsOf(solutions)
  return { solution: formatOrderedSolutions(solutions), score: Math.min(...totals) }
}

/**
 * Ledger fields for a non-Bonus puzzle: a single solution string and its push score.
 * Picks the lowest-scoring connected solution; when no solution is connected, the
 * lowest-scoring solution overall (the first placement pushes nothing, after that it
 * scores like any other puzzle). Ties go to the earliest solution in square order.
 */
export function lowestScoringSolutionFields(puzzle) {
  const scored = orderedSolutions(puzzle).map((solution) => ({
    ...solution,
    total: scoreSolution(puzzle, solution.moves).total,
  }))
  if (scored.length === 0) throw new Error('Puzzle has no solution to score')
  const connected = scored.filter((solution) => solution.connected)
  const pool = connected.length > 0 ? connected : scored
  const best = pool.reduce((lowest, solution) =>
    solution.total < lowest.total ? solution : lowest
  )
  return { solution: best.moves.join(', '), score: best.total }
}

/**
 * Score a Bonus puzzle: the lower total among its connected solutions, along with
 * every alternative's breakdown for reference.
 */
export function scoreBonusPuzzle(puzzle) {
  const alternatives = parseSolutionString(puzzle.solution).map((moves) => ({
    moves,
    ...scoreSolution(puzzle, moves),
    connected: isConnectedSolution(puzzle, moves),
  }))
  const connectedTotals = alternatives.filter((alt) => alt.connected).map((alt) => alt.total)
  // With no connected solution, score the easiest solution overall (see bonusLedgerFields).
  const totals = connectedTotals.length > 0 ? connectedTotals : alternatives.map((alt) => alt.total)
  return {
    alternatives,
    score: totals.length > 0 ? Math.min(...totals) : null,
  }
}

function formatBreakdown(alt) {
  return `${alt.perMove.join('+')}=${alt.total}`
}

function printTable() {
  const header = ['#', 'placed', 'pre', 'solns', 'conn', 'connected solutions', 'score']
  const rows = puzzleData.bonus.map((puzzle, i) => {
    const { alternatives, score } = scoreBonusPuzzle(puzzle)
    const connectedText = alternatives
      .filter((alt) => alt.connected)
      .map((alt) => `${alt.moves.join(',')} (${formatBreakdown(alt)})`)
      .join('  |  ')
    return [
      String(i + 1),
      String(puzzle.maxBugs),
      String(puzzle.prePlaced.length),
      String(puzzle.solns),
      String(puzzle.conn),
      connectedText,
      String(score),
    ]
  })
  const widths = header.map((h, col) => Math.max(h.length, ...rows.map((r) => r[col].length)))
  const line = (cells) => cells.map((c, col) => c.padEnd(widths[col])).join('  ')
  console.log(line(header))
  console.log(line(widths.map((w) => '-'.repeat(w))))
  for (const row of rows) console.log(line(row))
}

const isMain =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
if (isMain) printTable()
