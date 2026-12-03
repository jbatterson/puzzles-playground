/**
 * Bitmask BFS solver for the 5x5 Scurry grid.
 *
 * Shared between the Node CLI tool (solveScurryPuzzles.mjs) and the
 * browser hint/replay features in scurry.tsx.
 */

import type { ScurryPuzzle } from './types'

const GRID = 5
const CELL_COUNT = GRID * GRID

type Delta = readonly [number, number]
const DIRECTIONS: readonly Delta[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
]

const ROWS: number[] = Array.from({ length: CELL_COUNT + 1 }, (_, sq) =>
  Math.floor((sq - 1) / GRID)
)
const COLS: number[] = Array.from({ length: CELL_COUNT + 1 }, (_, sq) => (sq - 1) % GRID)

const RAYS_BY_CLICK: number[][][] = Array.from({ length: CELL_COUNT + 1 }, () => [])

for (let click = 1; click <= CELL_COUNT; click++) {
  const r0 = ROWS[click] as number
  const c0 = COLS[click] as number
  const rays = RAYS_BY_CLICK[click] as number[][]
  for (const [dr, dc] of DIRECTIONS) {
    const ray: number[] = []
    let r = r0 + dr
    let c = c0 + dc
    while (r >= 0 && r < GRID && c >= 0 && c < GRID) {
      ray.push(r * GRID + c + 1)
      r += dr
      c += dc
    }
    if (ray.length > 0) rays.push(ray)
  }
}

export function bitForSquare(sq: number): number {
  return 1 << (sq - 1)
}

export function toMask(squares: number[]): number {
  let mask = 0
  for (const sq of squares) mask |= bitForSquare(sq)
  return mask
}

export function isSolved(mask: number, targetsMask: number): boolean {
  return mask === targetsMask
}

export function applyMove(mask: number, clickSq: number): number | null {
  let nextMask = mask
  const clickBit = bitForSquare(clickSq)
  if (nextMask & clickBit) return null

  const rays = RAYS_BY_CLICK[clickSq] ?? []
  for (const ray of rays) {
    const firstBit = bitForSquare(ray[0] as number)
    if ((nextMask & firstBit) === 0) continue

    let chainLen = 1
    while (chainLen < ray.length) {
      if ((nextMask & bitForSquare(ray[chainLen] as number)) === 0) break
      chainLen += 1
    }

    for (let i = chainLen - 1; i >= 0; i--) {
      nextMask &= ~bitForSquare(ray[i] as number)
      if (i + 1 < ray.length) nextMask |= bitForSquare(ray[i + 1] as number)
    }
  }

  nextMask |= clickBit
  return nextMask
}

interface BfsNode {
  mask: number
  path: number[]
}

/**
 * BFS solver — returns the shortest move sequence or null.
 */
export function solvePuzzle(puzzle: ScurryPuzzle): number[] | null {
  const initialMask = toMask(puzzle.prePlaced)
  const targetsMask = toMask(puzzle.targets)
  const maxDepth = puzzle.maxBugs

  if (isSolved(initialMask, targetsMask)) return []

  const visited = new Set<number>([initialMask])
  const queue: BfsNode[] = [{ mask: initialMask, path: [] }]

  for (let qi = 0; qi < queue.length; qi++) {
    const { mask, path } = queue[qi] as BfsNode
    if (path.length >= maxDepth) continue

    for (let sq = 1; sq <= CELL_COUNT; sq++) {
      if (mask & bitForSquare(sq)) continue
      const nextMask = applyMove(mask, sq)
      if (nextMask == null || visited.has(nextMask)) continue

      const nextPath = [...path, sq]
      if (isSolved(nextMask, targetsMask)) return nextPath

      visited.add(nextMask)
      queue.push({ mask: nextMask, path: nextPath })
    }
  }

  return null
}

/**
 * Count distinct ordered placement sequences that solve a puzzle.
 *
 * Unlike `solvePuzzle`, this must not discard alternate paths that converge on
 * the same board: each different sequence of clicked squares is a solution.
 * Memoization stores the number of winning suffixes from a board with a given
 * number of placements remaining, so converged states are still counted once
 * for every prefix that reaches them.
 */
function placementMovesAnotherBug(mask: number, clickSq: number): boolean {
  const rays = RAYS_BY_CLICK[clickSq] ?? []
  return rays.some((ray) => (mask & bitForSquare(ray[0] as number)) !== 0)
}

function countSolutions(
  puzzle: ScurryPuzzle,
  connectedOnly: boolean,
  limit = Number.POSITIVE_INFINITY
): number {
  const initialMask = toMask(puzzle.prePlaced)
  const targetsMask = toMask(puzzle.targets)
  const memo = new Map<string, number>()

  function countFrom(mask: number, placementsRemaining: number): number {
    if (isSolved(mask, targetsMask)) return 1
    if (placementsRemaining <= 0) return 0

    const key = `${mask}:${placementsRemaining}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached

    let total = 0
    for (let sq = 1; sq <= CELL_COUNT; sq++) {
      if (mask & bitForSquare(sq)) continue
      if (connectedOnly && !placementMovesAnotherBug(mask, sq)) continue
      const nextMask = applyMove(mask, sq)
      if (nextMask == null) continue
      total += countFrom(nextMask, placementsRemaining - 1)
      if (total >= limit) {
        total = limit
        break
      }
    }

    memo.set(key, total)
    return total
  }

  return countFrom(initialMask, puzzle.maxBugs)
}

export function countPuzzleSolutions(puzzle: ScurryPuzzle): number {
  return countSolutions(puzzle, false)
}

/** Count solutions up to a cap, returning `limit` as soon as that many are found. */
export function countPuzzleSolutionsUpTo(puzzle: ScurryPuzzle, limit: number): number {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError('Solution count limit must be a positive safe integer')
  }
  return countSolutions(puzzle, false, limit)
}

/**
 * List distinct ordered placement sequences that solve a puzzle, stopping once
 * `limit` solutions have been found. Dead branches are memoized, so this stays
 * fast for puzzles with only a handful of solutions.
 */
export function enumeratePuzzleSolutions(
  puzzle: ScurryPuzzle,
  limit = Number.POSITIVE_INFINITY
): number[][] {
  const targetsMask = toMask(puzzle.targets)
  const dead = new Set<string>()
  const solutions: number[][] = []
  const path: number[] = []

  function search(mask: number, placementsRemaining: number): boolean {
    if (isSolved(mask, targetsMask)) {
      solutions.push([...path])
      return true
    }
    if (placementsRemaining <= 0) return false

    const key = `${mask}:${placementsRemaining}`
    if (dead.has(key)) return false

    let foundAny = false
    for (let sq = 1; sq <= CELL_COUNT && solutions.length < limit; sq++) {
      if (mask & bitForSquare(sq)) continue
      const nextMask = applyMove(mask, sq)
      if (nextMask == null) continue
      path.push(sq)
      if (search(nextMask, placementsRemaining - 1)) foundAny = true
      path.pop()
    }
    if (!foundAny && solutions.length < limit) dead.add(key)
    return foundAny
  }

  search(toMask(puzzle.prePlaced), puzzle.maxBugs)
  return solutions
}

/**
 * Replay a placement sequence and report, for each pre-placed bug (in
 * `puzzle.prePlaced` order), whether it was pushed at least once. A bug that is
 * pushed off the board counts as moved.
 */
export function prePlacedBugMovement(puzzle: ScurryPuzzle, moves: number[]): boolean[] {
  const board = new Array<number>(CELL_COUNT + 2).fill(-1)
  const moved: boolean[] = []
  puzzle.prePlaced.forEach((sq, id) => {
    board[sq] = id
    moved[id] = false
  })

  let nextId = puzzle.prePlaced.length
  for (const click of moves) {
    for (const ray of RAYS_BY_CLICK[click] ?? []) {
      if (board[ray[0] as number] === -1) continue

      let chainLen = 1
      while (chainLen < ray.length && board[ray[chainLen] as number] !== -1) chainLen += 1

      for (let i = chainLen - 1; i >= 0; i--) {
        const from = ray[i] as number
        const id = board[from] as number
        board[from] = -1
        moved[id] = true
        if (i + 1 < ray.length) board[ray[i + 1] as number] = id
      }
    }
    board[click] = nextId++
  }

  return moved.slice(0, puzzle.prePlaced.length)
}

/**
 * True when every pre-placed bug is pushed at least once in every solution
 * (and the puzzle has at least one solution).
 */
export function everyPrePlacedBugMoves(puzzle: ScurryPuzzle): boolean {
  const solutions = enumeratePuzzleSolutions(puzzle)
  if (solutions.length === 0) return false
  return solutions.every((moves) => prePlacedBugMovement(puzzle, moves).every(Boolean))
}

/** True when every placement in `moves` pushes at least one bug already on the board. */
export function isConnectedSolution(puzzle: ScurryPuzzle, moves: number[]): boolean {
  let mask = toMask(puzzle.prePlaced)
  for (const click of moves) {
    if (!placementMovesAnotherBug(mask, click)) return false
    const nextMask = applyMove(mask, click)
    if (nextMask == null) return false
    mask = nextMask
  }
  return true
}

/**
 * Count solutions where every player placement pushes at least one bug that
 * was already on the board.
 */
export function countConnectedPuzzleSolutions(puzzle: ScurryPuzzle): number {
  return countSolutions(puzzle, true)
}
