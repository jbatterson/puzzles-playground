import { describe, expect, it } from 'vitest'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import {
  countConnectedPuzzleSolutions,
  countPuzzleSolutions,
} from '../../puzzlegames/scurry/scurrySolver.ts'
import {
  EMPTY_BOARD_MAX_SOLUTIONS,
  SEVEN_BUG_MAX_STATIC_START,
  SEVEN_BUG_PLACEMENTS,
  SEVEN_BUG_SOLUTIONS,
  emptyBoardMinScore,
  deriveSevenBugSplitPuzzles,
  deriveSplitStartPuzzles,
  findEmptyBoardPuzzles,
  findSevenBugEmptyBoardPuzzles,
  isSevenBugEmptyBoardShape,
  isSevenBugSplitShape,
  isSplitStartShape,
  meetsEmptyBoardConstraints,
  meetsSevenBugSplitConstraints,
  meetsSplitStartConstraints,
  mostStaticStartingBugs,
  pruneNearDuplicateCliques,
  sevenBugSplitPuzzlesIn,
  sharesAllButOneSquare,
} from './emptyBoardPuzzles.mjs'
import { storesSingleSolution } from './scurryLedgerFormat.mjs'
import { scurryOrientationKey, scurryOrientationTranslationKey } from './scurryCanonical.mjs'
import { bonusLedgerFields } from './scoreBonusPushes.mjs'

const emptyBoardBonus = () => puzzleData.bonus.filter((puzzle) => puzzle.prePlaced.length === 0)

describe('meetsEmptyBoardConstraints', () => {
  const base = { targets: [1, 2, 3, 4, 5], maxBugs: 5, prePlaced: [], solns: 2, score: 4 }
  const six = { ...base, targets: [1, 2, 3, 4, 5, 6], maxBugs: 6, score: 5 }
  const seven = {
    targets: [1, 2, 3, 4, 5, 6, 7],
    maxBugs: SEVEN_BUG_PLACEMENTS,
    prePlaced: [],
    solns: SEVEN_BUG_SOLUTIONS,
    score: 6,
  }

  it('accepts 5 or 6 placed bugs (1-3 solutions), 7 placed bugs (8 solutions), and score >= N - 1', () => {
    expect(meetsEmptyBoardConstraints(base)).toBe(true)
    expect(meetsEmptyBoardConstraints(six)).toBe(true)
    expect(meetsEmptyBoardConstraints(seven)).toBe(true)
    expect(EMPTY_BOARD_MAX_SOLUTIONS).toBe(3)
    expect(emptyBoardMinScore(5)).toBe(4)
    expect(emptyBoardMinScore(6)).toBe(5)
    expect(emptyBoardMinScore(7)).toBe(6)
    expect(meetsEmptyBoardConstraints({ ...base, solns: 3 })).toBe(true)
  })

  it('rejects starting bugs, other placement counts, wrong solution counts, and low scores', () => {
    expect(meetsEmptyBoardConstraints({ ...base, prePlaced: [9] })).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...base, maxBugs: 4, targets: [1, 2, 3, 4] })).toBe(false)
    // Seven-bug boards must have exactly 8 solutions and score >= 6.
    expect(meetsEmptyBoardConstraints({ ...seven, solns: 2 })).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...seven, solns: 6 })).toBe(false)
    expect(meetsEmptyBoardConstraints({ ...seven, score: 5 })).toBe(false)
    expect(
      meetsEmptyBoardConstraints({
        ...base,
        maxBugs: 8,
        targets: [1, 2, 3, 4, 5, 6, 7, 8],
        solns: 8,
        score: 7,
      })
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

  it('finds matching 5- and 6-bug boards when the ledger matches the pruned set', () => {
    const existing = ['tutorial', 'easy', 'medium', 'hard'].flatMap((tier) => puzzleData[tier])
    const { puzzles } = findEmptyBoardPuzzles({ existing })
    // The 6-bug boards were removed from Bonus on purpose; the 5-bug boards remain.
    expect(puzzles.filter((puzzle) => puzzle.maxBugs === 5)).toEqual(emptyBoardBonus())
  })
})

describe('empty-board puzzles in the Bonus ledger', () => {
  it('sit at the end of the Bonus tier and meet the empty-board rules', () => {
    const bonus = puzzleData.bonus
    const firstEmpty = bonus.findIndex((puzzle) => puzzle.prePlaced.length === 0)
    expect(firstEmpty).toBeGreaterThan(0)
    // Only 5-bug empty boards remain, followed by the 7-bug split-start puzzles.
    const sevenBugSplit = sevenBugSplitPuzzlesIn(bonus)
    expect(
      bonus
        .slice(firstEmpty)
        .every((puzzle) => puzzle.prePlaced.length === 0 || sevenBugSplit.has(puzzle))
    ).toBe(true)
    expect(emptyBoardBonus().length).toBeGreaterThan(0)
    for (const puzzle of emptyBoardBonus()) {
      expect(puzzle.maxBugs).toBe(5)
      expect(meetsEmptyBoardConstraints(puzzle)).toBe(true)
      expect(puzzle.conn).toBe(0)
    }
  })

  it('leaves no same-score near-duplicate pairs among the 5-bug boards', () => {
    for (const placements of [5]) {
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

describe('7-bug split-start puzzles', () => {
  const sevenBugSplit = () => [...sevenBugSplitPuzzlesIn(puzzleData.bonus)]

  it('recognizes 7-target puzzles with the first 2 or 3 placements given', () => {
    const base = { targets: [1, 2, 3, 5, 6, 15, 19], maxBugs: 5, prePlaced: [6, 8] }
    expect(isSevenBugSplitShape(base)).toBe(true)
    expect(isSevenBugSplitShape({ ...base, maxBugs: 4, prePlaced: [6, 8, 9] })).toBe(true)
    expect(isSevenBugSplitShape({ ...base, maxBugs: 4 })).toBe(false)
    expect(isSevenBugSplitShape({ ...base, prePlaced: [6] })).toBe(false)
    // Keep rule: 2 given needs score 7, 3 given needs score 6.
    expect(meetsSevenBugSplitConstraints({ ...base, solns: 2, score: 7 })).toBe(true)
    expect(meetsSevenBugSplitConstraints({ ...base, solns: 2, score: 6 })).toBe(false)
    expect(
      meetsSevenBugSplitConstraints({
        ...base,
        maxBugs: 4,
        prePlaced: [6, 8, 9],
        solns: 2,
        score: 6,
      })
    ).toBe(true)
    expect(
      meetsSevenBugSplitConstraints({
        ...base,
        maxBugs: 4,
        prePlaced: [6, 8, 9],
        solns: 2,
        score: 5,
      })
    ).toBe(false)
  })

  it('sits at the very end of the Bonus tier and matches a fresh derivation', () => {
    const bonus = puzzleData.bonus
    const derived = sevenBugSplit()
    expect(derived.length).toBeGreaterThan(0)
    expect(bonus.slice(-derived.length)).toEqual(derived)
    // The 7-bug empty-board originals are gone.
    expect(bonus.some(isSevenBugEmptyBoardShape)).toBe(false)

    const existing = [
      ...['tutorial', 'easy', 'medium', 'hard'].flatMap((tier) => puzzleData[tier]),
      ...bonus.slice(0, -derived.length),
    ]
    const { puzzles: source } = findSevenBugEmptyBoardPuzzles({ existing })
    const { puzzles, skipped, dropped } = deriveSevenBugSplitPuzzles({ source, existing })
    // Eight of these puzzles now live in Hard, so the search skips them as duplicates.
    expect(skipped).toBe(8)
    expect(dropped + skipped + puzzles.length).toBe(source.length)
    expect(puzzles).toEqual(derived)
  })

  it('keeps only 2-given puzzles with score 7 and 3-given puzzles with score 6', () => {
    const kept = sevenBugSplit()
    expect(kept.filter((p) => p.prePlaced.length === 2).every((p) => p.score === 7)).toBe(true)
    expect(kept.filter((p) => p.prePlaced.length === 3).every((p) => p.score === 6)).toBe(true)
    expect(kept.filter((p) => p.prePlaced.length === 2)).toHaveLength(10)
    // Seven 3-given puzzles were moved to Hard, and one was removed earlier.
    expect(kept.filter((p) => p.prePlaced.length === 3)).toHaveLength(3)
    for (const puzzle of kept) {
      expect(puzzle.maxBugs).toBe(puzzle.prePlaced.length === 2 ? 5 : 4)
    }
  })

  it('has at most one starting bug that never moves in any solution', () => {
    for (const puzzle of sevenBugSplit()) {
      expect(mostStaticStartingBugs(puzzle)).toBeLessThanOrEqual(SEVEN_BUG_MAX_STATIC_START)
    }
    // The helper counts starting bugs no placement pushes: here 25 touches neither bug.
    expect(mostStaticStartingBugs({ targets: [1, 2, 25], maxBugs: 1, prePlaced: [1, 2] })).toBe(2)
  })

  it('lists every solution for 2 or fewer and only the lowest-scoring one for more', () => {
    for (const puzzle of sevenBugSplit()) {
      const listed = puzzle.solution.split(' | ').length
      expect(listed).toBe(puzzle.solns > 2 ? 1 : puzzle.solns)
      expect(storesSingleSolution(puzzle)).toBe(puzzle.solns > 2)
    }
  })

  it('keeps every statistic in sync with the solver', () => {
    for (const puzzle of sevenBugSplit()) {
      expect(countPuzzleSolutions(puzzle)).toBe(puzzle.solns)
      expect(countConnectedPuzzleSolutions(puzzle)).toBe(puzzle.conn)
      expect(bonusLedgerFields(puzzle)).toEqual({ solution: puzzle.solution, score: puzzle.score })
    }
  }, 60_000)
})

describe('split-start puzzles', () => {
  const splitStart = () => puzzleData.hard.filter(isSplitStartShape)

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

  it('live in the Hard tier and are gone from Bonus', () => {
    const copies = splitStart()
    expect(copies).toHaveLength(37)
    expect(puzzleData.bonus.some(isSplitStartShape)).toBe(false)
    for (const puzzle of copies) {
      expect(meetsSplitStartConstraints(puzzle)).toBe(true)
      // A puzzle with starting bugs needs a connected solution.
      expect(puzzle.conn).toBeGreaterThan(0)
      expect(puzzle.solution.includes('|')).toBe(false)
    }
  })

  it('removes the 6-bug empty boards from Bonus', () => {
    expect(
      puzzleData.bonus.some(
        (puzzle) => puzzle.targets.length === 6 && puzzle.prePlaced.length === 0
      )
    ).toBe(false)
  })

  it('matches a fresh derivation from the 6-bug empty boards', () => {
    const copies = splitStart()
    const existing = [
      ...['tutorial', 'easy', 'medium'].flatMap((tier) => puzzleData[tier]),
      ...puzzleData.hard.filter((puzzle) => !copies.includes(puzzle)),
    ]
    const { puzzles, skipped, dropped } = deriveSplitStartPuzzles({ existing })
    expect(skipped).toBe(0)
    // Two copies have no connected solution and were not kept.
    expect(dropped).toBe(2)
    const signature = (puzzle) =>
      JSON.stringify([puzzle.targets, puzzle.prePlaced, puzzle.solution, puzzle.score])
    expect(puzzles.map(signature).sort()).toEqual(copies.map(signature).sort())
  })

  it('keeps every statistic in sync with the solver', () => {
    for (const puzzle of splitStart()) {
      expect(countPuzzleSolutions(puzzle)).toBe(puzzle.solns)
      expect(countConnectedPuzzleSolutions(puzzle)).toBe(puzzle.conn)
      expect(bonusLedgerFields(puzzle)).toEqual({ solution: puzzle.solution, score: puzzle.score })
    }
  })

  it('shares its board with the 6-bug empty board it came from', () => {
    const existing = ['tutorial', 'easy', 'medium'].flatMap((tier) => puzzleData[tier])
    const sources = findEmptyBoardPuzzles({ existing }).puzzles.filter(
      (puzzle) => puzzle.targets.length === 6
    )
    for (const puzzle of splitStart()) {
      const source = sources.find((candidate) => candidate.targets.join() === puzzle.targets.join())
      expect(source).toBeDefined()
      expect(puzzle.score).toBe(source.score)
      expect(puzzle.solns).toBe(1)
    }
  })
})
