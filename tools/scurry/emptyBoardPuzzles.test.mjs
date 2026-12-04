import { describe, expect, it } from 'vitest'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import {
  countConnectedPuzzleSolutions,
  countPuzzleSolutions,
} from '../../puzzlegames/scurry/scurrySolver.ts'
import {
  EMPTY_BOARD_MAX_SOLUTIONS,
  emptyBoardMinScore,
  deriveSplitStartPuzzles,
  findEmptyBoardPuzzles,
  isSplitStartShape,
  meetsEmptyBoardConstraints,
  meetsSplitStartConstraints,
  pruneNearDuplicateCliques,
  sharesAllButOneSquare,
} from './emptyBoardPuzzles.mjs'
import { scurryOrientationKey, scurryOrientationTranslationKey } from './scurryCanonical.mjs'
import { bonusLedgerFields } from './scoreBonusPushes.mjs'

const emptyBoardBonus = () => puzzleData.bonus.filter((puzzle) => puzzle.prePlaced.length === 0)

describe('meetsEmptyBoardConstraints', () => {
  const base = { targets: [1, 2, 3, 4, 5], maxBugs: 5, prePlaced: [], solns: 2, score: 4 }
  const six = { ...base, targets: [1, 2, 3, 4, 5, 6], maxBugs: 6, score: 5 }

  it('accepts 5 or 6 placed bugs, up to three solutions, and a score of at least N - 1', () => {
    expect(meetsEmptyBoardConstraints(base)).toBe(true)
    expect(meetsEmptyBoardConstraints(six)).toBe(true)
    expect(EMPTY_BOARD_MAX_SOLUTIONS).toBe(3)
    expect(emptyBoardMinScore(5)).toBe(4)
    expect(emptyBoardMinScore(6)).toBe(5)
    expect(meetsEmptyBoardConstraints({ ...base, solns: 3 })).toBe(true)
  })

  it('rejects starting bugs, other placement counts, too many solutions, and low scores', () => {
    expect(meetsEmptyBoardConstraints({ ...base, prePlaced: [9] })).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...base, maxBugs: 4, targets: [1, 2, 3, 4] })).toBe(false)
    expect(
      meetsEmptyBoardConstraints({ ...base, maxBugs: 7, targets: [1, 2, 3, 4, 5, 6, 7] })
    ).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...base, solns: 4 })).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...base, solns: 0 })).toBe(false)
    // Scores one below N - 1 are too easy: 3 for five bugs, 4 for six bugs.
    expect(meetsEmptyBoardConstraints({ ...base, score: 3 })).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...six, score: 4 })).toBe(false)
  })
})

describe('findEmptyBoardPuzzles', () => {
  it('agrees with the solver on solution counts, solutions, and scores', () => {
    const { puzzles } = findEmptyBoardPuzzles({ existing: [] })
    expect(puzzles.length).toBeGreaterThan(0)
    const sample = puzzles.filter((_, index) => index % 40 === 0)
    for (const puzzle of sample) {
      expect(meetsEmptyBoardConstraints(puzzle)).toBe(true)
      expect(puzzle.conn).toBe(0)
      expect(countPuzzleSolutions(puzzle)).toBe(puzzle.solns)
      expect(countConnectedPuzzleSolutions(puzzle)).toBe(0)
      expect(bonusLedgerFields(puzzle)).toEqual({ solution: puzzle.solution, score: puzzle.score })
    }
  })

  it('returns no lookalikes of each other or of existing puzzles', () => {
    const existing = ['tutorial', 'easy', 'medium', 'hard'].flatMap((tier) => puzzleData[tier])
    const { puzzles } = findEmptyBoardPuzzles({ existing })
    const orientationKeys = new Set(existing.map(scurryOrientationKey))
    const translationKeys = new Set(existing.map(scurryOrientationTranslationKey))
    for (const puzzle of puzzles) {
      expect(orientationKeys.has(scurryOrientationKey(puzzle))).toBe(false)
      expect(translationKeys.has(scurryOrientationTranslationKey(puzzle))).toBe(false)
      orientationKeys.add(scurryOrientationKey(puzzle))
      translationKeys.add(scurryOrientationTranslationKey(puzzle))
    }
  })

  it('finds matching 5-bug boards when the ledger matches the pruned set', () => {
    const existing = ['tutorial', 'easy', 'medium', 'hard'].flatMap((tier) => puzzleData[tier])
    const { puzzles } = findEmptyBoardPuzzles({ existing })
    expect(puzzles).toEqual(emptyBoardBonus())
  })
})

describe('empty-board puzzles in the Bonus ledger', () => {
  it('sit at the end of the Bonus tier and meet the empty-board rules', () => {
    const bonus = puzzleData.bonus
    const firstEmpty = bonus.findIndex((puzzle) => puzzle.prePlaced.length === 0)
    expect(firstEmpty).toBeGreaterThan(0)
    // Empty-board puzzles are followed only by their split-start copies.
    expect(
      bonus
        .slice(firstEmpty)
        .every((puzzle) => puzzle.prePlaced.length === 0 || isSplitStartShape(puzzle))
    ).toBe(true)
    expect(emptyBoardBonus().length).toBeGreaterThan(0)
    for (const puzzle of emptyBoardBonus()) {
      expect(meetsEmptyBoardConstraints(puzzle)).toBe(true)
      expect(puzzle.conn).toBe(0)
    }
  })

  it('leaves no same-score near-duplicate pairs within each bug count', () => {
    for (const placements of [5, 6]) {
      const group = emptyBoardBonus().filter((puzzle) => puzzle.maxBugs === placements)
      expect(group.length).toBeGreaterThan(0)
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          if (group[i].score !== group[j].score) continue
          expect(sharesAllButOneSquare(group[i], group[j]), `${placements}-bug ${i} ${j}`).toBe(
            false
          )
        }
      }
      expect(pruneNearDuplicateCliques(group).kept).toHaveLength(group.length)
      expect(group.every((puzzle) => puzzle.targets.length === placements)).toBe(true)
    }
  })
})

describe('split-start puzzles', () => {
  const sixBugEmpty = () => emptyBoardBonus().filter((puzzle) => puzzle.maxBugs === 6)
  const splitStart = () => puzzleData.bonus.filter(isSplitStartShape)

  it('recognizes only 6-target puzzles with 4 to place and two non-touching starting bugs', () => {
    const base = { targets: [1, 3, 8, 9, 13, 23], maxBugs: 4, prePlaced: [2, 13] }
    expect(isSplitStartShape(base)).toBe(true)
    expect(isSplitStartShape({ ...base, prePlaced: [2, 3] })).toBe(false)
    expect(isSplitStartShape({ ...base, prePlaced: [1, 7] })).toBe(false)
    expect(isSplitStartShape({ ...base, prePlaced: [2, 13, 20] })).toBe(false)
    expect(isSplitStartShape({ ...base, maxBugs: 5 })).toBe(false)
    expect(meetsSplitStartConstraints({ ...base, solns: 1, score: 5 })).toBe(true)
    expect(meetsSplitStartConstraints({ ...base, solns: 1, score: 4 })).toBe(false)
  })

  it('adds one copy of every 6-bug empty-board puzzle at the end of the Bonus tier', () => {
    const bonus = puzzleData.bonus
    const copies = splitStart()
    expect(copies).toHaveLength(sixBugEmpty().length)
    expect(bonus.slice(-copies.length)).toEqual(copies)
    for (const puzzle of copies) expect(meetsSplitStartConstraints(puzzle)).toBe(true)
  })

  it('matches a fresh derivation from the empty-board puzzles', () => {
    const { puzzles, skipped } = deriveSplitStartPuzzles({
      source: sixBugEmpty(),
      existing: ['tutorial', 'easy', 'medium', 'hard'].flatMap((tier) => puzzleData[tier]),
    })
    expect(skipped).toBe(0)
    expect(puzzles).toEqual(splitStart())
  })

  it('keeps every statistic in sync with the solver', () => {
    for (const puzzle of splitStart()) {
      expect(countPuzzleSolutions(puzzle)).toBe(puzzle.solns)
      expect(countConnectedPuzzleSolutions(puzzle)).toBe(puzzle.conn)
      expect(bonusLedgerFields(puzzle)).toEqual({ solution: puzzle.solution, score: puzzle.score })
    }
  })

  it('shares its board with the empty-board puzzle it came from', () => {
    const sources = sixBugEmpty()
    splitStart().forEach((puzzle, index) => {
      expect(puzzle.targets).toEqual(sources[index].targets)
      expect(puzzle.score).toBe(sources[index].score)
      expect(puzzle.solns).toBe(1)
    })
  })
})
