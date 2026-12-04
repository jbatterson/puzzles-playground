import { describe, expect, it } from 'vitest'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import { applyMove, toMask } from '../../puzzlegames/scurry/scurrySolver.ts'
import { parseSolutionString, storesSingleSolution } from './scurryLedgerFormat.mjs'
import {
  bonusLedgerFields,
  lowestScoringSolutionFields,
  playMove,
  scoreBonusPuzzle,
  scoreSolution,
} from './scoreBonusPushes.mjs'

describe('scoreSolution', () => {
  it('counts every bug pushed, including bugs pushed along a chain', () => {
    // Solution "11, 15, 4": 11 pushes 12, 15 pushes 9, then 4 pushes 3 bugs
    // (3 and 2 in one line, 8 diagonally).
    const puzzle = { targets: [1, 2, 4, 11, 12, 13, 15], maxBugs: 3, prePlaced: [2, 8, 9, 12] }
    const score = scoreSolution(puzzle, [11, 15, 4])
    expect(score.perMove).toEqual([1, 1, 3])
    expect(score.total).toBe(5)
    expect(score.connected).toBe(true)
    expect(score.solved).toBe(true)
  })

  it('records the lower connected total as the ledger score', () => {
    const puzzle = { targets: [1, 2, 4, 11, 12, 13, 15], maxBugs: 3, prePlaced: [2, 8, 9, 12] }
    expect(bonusLedgerFields(puzzle)).toEqual({ solution: '11, 15, 4 | 15, 11, 4', score: 5 })
  })
})

describe('lowestScoringSolutionFields', () => {
  it('writes the lowest-scoring connected solution for every non-Bonus puzzle', () => {
    for (const tier of ['tutorial', 'easy', 'medium', 'hard']) {
      for (const puzzle of puzzleData[tier]) {
        expect(puzzle.solution.includes('|')).toBe(false)
        const [moves] = parseSolutionString(puzzle.solution)
        const result = scoreSolution(puzzle, moves)
        expect(result.solved).toBe(true)
        expect(result.total).toBe(puzzle.score)
        // A connected puzzle must record a connected solution.
        expect(result.connected).toBe(puzzle.conn > 0)
      }
    }
  })

  it('matches the ledger fields computed from scratch', () => {
    // Medium and hard recompute slowly (up to ~1,200 solutions per puzzle), so spot-check
    // the quicker tiers; the first test validates every tier's stored solution.
    for (const tier of ['tutorial', 'easy']) {
      for (const puzzle of puzzleData[tier]) {
        expect(lowestScoringSolutionFields(puzzle)).toEqual({
          solution: puzzle.solution,
          score: puzzle.score,
        })
      }
    }
  })

  it('falls back to the lowest-scoring disconnected solution when none is connected', () => {
    const puzzle = { targets: [1, 25], maxBugs: 2, prePlaced: [] }
    const fields = lowestScoringSolutionFields(puzzle)
    expect(fields).toEqual({ solution: '1, 25', score: 0 })
  })
})

describe('playMove', () => {
  it('matches the solver bitmask logic on every Bonus solution', () => {
    for (const puzzle of puzzleData.bonus) {
      for (const moves of parseSolutionString(puzzle.solution)) {
        let occupied = new Set(puzzle.prePlaced)
        let mask = toMask(puzzle.prePlaced)
        for (const click of moves) {
          const step = playMove(occupied, click)
          mask = applyMove(mask, click)
          expect([...step.next].sort((a, b) => a - b)).toEqual(maskToSquares(mask))
          occupied = step.next
        }
      }
    }
  })
})

describe('scoreBonusPuzzle', () => {
  it('scores every Bonus solution as solved and reports connected solutions correctly', () => {
    for (const puzzle of puzzleData.bonus) {
      const { alternatives, score } = scoreBonusPuzzle(puzzle)
      expect(alternatives).toHaveLength(storesSingleSolution(puzzle) ? 1 : puzzle.solns)
      expect(alternatives.every((alt) => alt.solved)).toBe(true)
      // A single listed solution is a connected one whenever the puzzle has any.
      const connectedListed = storesSingleSolution(puzzle) ? Math.min(puzzle.conn, 1) : puzzle.conn
      expect(alternatives.filter((alt) => alt.connected)).toHaveLength(connectedListed)
      expect(score).not.toBeNull()
    }
  })

  it('uses the lower total among connected solutions', () => {
    // Some Bonus puzzles have one connected and one disconnected solution; only the
    // connected one counts.
    const mixed = puzzleData.bonus.find((puzzle) => puzzle.solns === 2 && puzzle.conn === 1)
    expect(mixed).toBeDefined()
    const { alternatives, score } = scoreBonusPuzzle(mixed)
    const connected = alternatives.filter((alt) => alt.connected)
    expect(connected).toHaveLength(1)
    expect(score).toBe(connected[0].total)
  })
})

function maskToSquares(mask) {
  const squares = []
  for (let sq = 1; sq <= 25; sq += 1) if (mask & (1 << (sq - 1))) squares.push(sq)
  return squares
}
