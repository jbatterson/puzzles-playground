import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import {
  countPuzzleSolutionsUpTo,
  isConnectedSolution,
  toMask,
} from '../../puzzlegames/scurry/scurrySolver.ts'
import {
  DEFAULT_PER_COMBO_CAP,
  MIN_PUSH_SCORE,
  SCURRY_BONUS_COMBINATIONS,
  classifyExistingBonus,
  comboKey,
  everyPrePlacedBugMovesInAllSolutions,
  generateScurryBonus,
  meetsMinimumPushScore,
  meetsScurryBonusConstraints,
  replayScurryWitness,
} from './generateScurryBonus.mjs'
import {
  isSplitStartShape,
  meetsEmptyBoardConstraints,
  meetsSevenBugSplitConstraints,
  meetsSplitStartConstraints,
  sevenBugSplitPuzzlesIn,
} from './emptyBoardPuzzles.mjs'
import { scurryOrientationKey, scurryOrientationTranslationKey } from './scurryCanonical.mjs'
import {
  parseSolutionString,
  solutionStringFor,
  storesSingleSolution,
} from './scurryLedgerFormat.mjs'
import { bonusLedgerFields, scoreBonusPuzzle } from './scoreBonusPushes.mjs'

/** 7-bug empty boards with their first 2 or 3 placements given (see emptyBoardPuzzles.mjs). */
const sevenBugSplitBonus = () => [...sevenBugSplitPuzzlesIn(puzzleData.bonus)]
/** Bonus puzzles with starting bugs in a touching cluster: the original Bonus rules apply. */
const standardBonus = () => {
  const sevenBugSplit = sevenBugSplitPuzzlesIn(puzzleData.bonus)
  return puzzleData.bonus.filter(
    (puzzle) =>
      puzzle.prePlaced.length > 0 && !isSplitStartShape(puzzle) && !sevenBugSplit.has(puzzle)
  )
}
/** Bonus puzzles with no starting bugs (see emptyBoardPuzzles.mjs). */
const emptyBoardBonus = () => puzzleData.bonus.filter((puzzle) => puzzle.prePlaced.length === 0)
/** Empty-board puzzles copied with their first two bugs given (see emptyBoardPuzzles.mjs). */
const splitStartBonus = () => puzzleData.bonus.filter(isSplitStartShape)
/** Every nth empty-board puzzle; solver recomputation is slow enough to sample. */
const sampleEmptyBoard = (step = 12) => emptyBoardBonus().filter((_, index) => index % step === 0)

describe('Scurry Bonus generator', () => {
  it('caps solution counts at the requested threshold', () => {
    const puzzles = [
      ...['tutorial', 'easy', 'medium', 'hard'].flatMap((tier) => puzzleData[tier]),
      ...standardBonus(),
      ...splitStartBonus(),
      ...sevenBugSplitBonus(),
      ...sampleEmptyBoard(),
    ]
    for (const puzzle of puzzles) {
      expect(countPuzzleSolutionsUpTo(puzzle, 3)).toBe(Math.min(puzzle.solns, 3))
    }
  }, 60_000)

  it('allows a disconnected second solution but requires one connected solution', () => {
    const puzzle = { targets: [1, 2, 3, 4, 5, 6], maxBugs: 4, prePlaced: [1, 2], solns: 2 }
    expect(meetsScurryBonusConstraints({ ...puzzle, conn: 1 })).toBe(true)
    expect(meetsScurryBonusConstraints({ ...puzzle, conn: 2 })).toBe(true)
    expect(meetsScurryBonusConstraints({ ...puzzle, conn: 0 })).toBe(false)
  })

  it('builds candidates with the architect rules: central touching pre-placed cluster', () => {
    const central = new Set([7, 8, 9, 12, 13, 14, 17, 18, 19])
    const { puzzles } = generateScurryBonus({
      seed: 'scurry-architect-test',
      count: 6,
      maxAttempts: 20_000,
      survivors: [],
    })
    for (const puzzle of puzzles) {
      expect(puzzle.prePlaced.every((square) => central.has(square))).toBe(true)
      expect(puzzle.conn).toBeGreaterThanOrEqual(1)
      // Every pre-placed bug touches another pre-placed bug when there is more than one.
      if (puzzle.prePlaced.length > 1) {
        for (const square of puzzle.prePlaced) {
          const touches = puzzle.prePlaced.some(
            (other) =>
              other !== square &&
              Math.abs(Math.floor((other - 1) / 5) - Math.floor((square - 1) / 5)) <= 1 &&
              Math.abs(((other - 1) % 5) - ((square - 1) % 5)) <= 1
          )
          expect(touches).toBe(true)
        }
      }
    }
  }, 30_000)

  it('rejects puzzles outside the placed, pre-placed, and total-bug ranges', () => {
    const base = { solns: 1, conn: 1 }
    // 6 placed is above the 4-5 placed range.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7, 8],
        maxBugs: 6,
        prePlaced: [1, 2],
      })
    ).toBe(false)
    // 3 placed is below the 4-5 placed range, even with a legal total.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6],
        maxBugs: 3,
        prePlaced: [1, 2, 3],
      })
    ).toBe(false)
    // No starting bug, and a single starting bug, are below the 2-4 pre-placed range.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6],
        maxBugs: 5,
        prePlaced: [],
      })
    ).toBe(false)
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6],
        maxBugs: 5,
        prePlaced: [1],
      })
    ).toBe(false)
    // Five pre-placed bugs are above the range.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        maxBugs: 4,
        prePlaced: [1, 2, 3, 4, 5],
      })
    ).toBe(false)
    // Nine bugs on the solved board (5 placed + 4 pre-placed) is above the 8-bug limit.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        maxBugs: 5,
        prePlaced: [1, 2, 3, 4],
      })
    ).toBe(false)
    // Eight bugs (5 placed + 3 pre-placed, or 4 + 4) is allowed.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7, 8],
        maxBugs: 5,
        prePlaced: [1, 2, 3],
      })
    ).toBe(true)
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7, 8],
        maxBugs: 4,
        prePlaced: [1, 2, 3, 4],
      })
    ).toBe(true)
    // Ten bugs on the solved board is too many.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        maxBugs: 6,
        prePlaced: [1, 2, 3, 4],
      })
    ).toBe(false)
    // Three solutions.
    expect(
      meetsScurryBonusConstraints({
        targets: [1, 2, 3, 4, 5, 6],
        maxBugs: 4,
        prePlaced: [1, 2],
        solns: 3,
        conn: 1,
      })
    ).toBe(false)
  })

  it('lists the five combinations of 4-5 placed and 2-4 pre-placed bugs with at most 8 bugs', () => {
    expect(SCURRY_BONUS_COMBINATIONS.map((c) => `${c.placements}/${c.startingBugs}`)).toEqual([
      '4/2',
      '4/3',
      '4/4',
      '5/2',
      '5/3',
    ])
  })

  it('requires a minimum push score from the easiest connected solution', () => {
    expect(MIN_PUSH_SCORE).toBe(6)
    // Pushes 1 + 1 + 3 = 5, below the minimum.
    const easy = { targets: [1, 2, 4, 11, 12, 13, 15], maxBugs: 3, prePlaced: [2, 8, 9, 12] }
    expect(meetsMinimumPushScore(easy)).toBe(false)
    // A puzzle with no connected solution has no score.
    expect(
      meetsMinimumPushScore({ targets: [5, 6, 8, 12, 17, 24], maxBugs: 6, prePlaced: [] })
    ).toBe(false)
    for (const puzzle of standardBonus()) expect(meetsMinimumPushScore(puzzle)).toBe(true)
  })

  it('detects pre-placed bugs that never move', () => {
    const byTargets = (squares) =>
      puzzleData.hard.find((puzzle) => puzzle.targets.join() === squares)
    // All three starting bugs are pushed in both solutions.
    expect(everyPrePlacedBugMovesInAllSolutions(byTargets('2,4,5,9,15,17,19'))).toBe(true)
    // The bug on square 18 never moves.
    expect(everyPrePlacedBugMovesInAllSolutions(byTargets('5,7,9,13,15,18,25'))).toBe(false)
  })

  it('keeps the ledger unchanged in the default dry-run mode', () => {
    const ledgerPath = path.resolve('puzzlegames/scurry/puzzles.js')
    const generatorPath = path.resolve('tools/scurry/generateScurryBonus.mjs')
    const before = readFileSync(ledgerPath, 'utf8')

    execFileSync(
      process.execPath,
      [generatorPath, '--seed=scurry-dry-run-test', '--count=1', '--max-attempts=10000'],
      { stdio: 'pipe' }
    )

    expect(readFileSync(ledgerPath, 'utf8')).toBe(before)
  }, 60_000)

  it('keeps only qualifying, non-duplicate puzzles in the Bonus ledger', () => {
    // Bonus pool size changes as puzzles are moved between tiers by hand, so only check it is non-empty.
    expect(puzzleData.bonus.length).toBeGreaterThan(0)
    expect(standardBonus().every((puzzle) => puzzle.conn >= 1)).toBe(true)
    expect(classifyExistingBonus().removed).toEqual([])

    const orientationKeys = new Set()
    const translationKeys = new Set()

    const sevenBugSplit = sevenBugSplitPuzzlesIn(puzzleData.bonus)
    for (const tier of ['tutorial', 'easy', 'medium', 'hard', 'bonus']) {
      for (const puzzle of puzzleData[tier]) {
        if (tier === 'bonus' && puzzle.prePlaced.length === 0) {
          expect(meetsEmptyBoardConstraints(puzzle)).toBe(true)
        } else if (tier === 'bonus' && sevenBugSplit.has(puzzle)) {
          expect(meetsSevenBugSplitConstraints(puzzle)).toBe(true)
        } else if (tier === 'bonus' && isSplitStartShape(puzzle)) {
          expect(meetsSplitStartConstraints(puzzle)).toBe(true)
        } else if (tier === 'bonus') {
          expect(meetsScurryBonusConstraints(puzzle)).toBe(true)
          expect(everyPrePlacedBugMovesInAllSolutions(puzzle)).toBe(true)
        }

        const orientationKey = scurryOrientationKey(puzzle)
        const translationKey = scurryOrientationTranslationKey(puzzle)
        expect(orientationKeys.has(orientationKey), `${tier} has an orientation duplicate`).toBe(
          false
        )
        expect(
          translationKeys.has(translationKey),
          `${tier} has a translated-shape duplicate`
        ).toBe(false)
        orientationKeys.add(orientationKey)
        translationKeys.add(translationKey)
      }
    }
  }, 60_000)

  it('records every solution on each Bonus puzzle (or the lowest-scoring one on 7-bug puzzles with 3+)', () => {
    const recomputeFrom = new Set([
      ...standardBonus(),
      ...splitStartBonus(),
      ...sevenBugSplitBonus(),
      ...sampleEmptyBoard(),
    ])
    for (const puzzle of puzzleData.bonus) {
      expect(typeof puzzle.solution).toBe('string')
      const singleOnly = storesSingleSolution(puzzle)
      if (recomputeFrom.has(puzzle)) {
        expect(puzzle.solution).toBe(
          singleOnly ? bonusLedgerFields(puzzle).solution : solutionStringFor(puzzle)
        )
      }
      expect(puzzle.score).toBe(scoreBonusPuzzle(puzzle).score)

      const alternatives = parseSolutionString(puzzle.solution)
      const expectedAlternatives = singleOnly ? 1 : puzzle.solns
      expect(alternatives).toHaveLength(expectedAlternatives)
      expect(new Set(alternatives.map((moves) => moves.join(','))).size).toBe(expectedAlternatives)

      const connectedFlags = alternatives.map((moves) => isConnectedSolution(puzzle, moves))
      expect(connectedFlags.filter(Boolean)).toHaveLength(
        singleOnly ? Math.min(puzzle.conn, 1) : puzzle.conn
      )
      // Connected solutions come first; empty-board puzzles have none, and every Bonus
      // puzzle with starting bugs has at least one.
      expect(connectedFlags[0]).toBe(puzzle.conn > 0)
      expect(connectedFlags).toEqual([...connectedFlags].sort((a, b) => Number(b) - Number(a)))

      for (const moves of alternatives) expect(replayScurryWitness(puzzle, moves)).toBe(true)
    }
  }, 60_000)

  it('formats solutions as comma-separated squares joined by " | "', () => {
    expect(
      solutionStringFor(
        puzzleData.hard.find((puzzle) => puzzle.targets.join() === '2,4,5,9,15,17,19')
      )
    ).toBe('19, 3, 2, 17 | 19, 3, 17, 2')
  })

  it('rotates through combinations and stops filling a combination at the cap', () => {
    const cap = 2
    const result = generateScurryBonus({
      seed: 'scurry-rotation-test',
      count: 8,
      maxAttempts: 60_000,
      perComboCap: cap,
      survivors: [],
    })

    const counts = {}
    for (const puzzle of result.puzzles) {
      counts[comboKey(puzzle)] = (counts[comboKey(puzzle)] ?? 0) + 1
    }
    expect(result.puzzles).toHaveLength(8)
    for (const count of Object.values(counts)) expect(count).toBeLessThanOrEqual(cap)
    // With a cap of 2 and 5 combinations, rotation spreads the batch across several combinations.
    expect(Object.keys(counts).length).toBeGreaterThanOrEqual(4)
    expect(DEFAULT_PER_COMBO_CAP).toBe(10)
  }, 60_000)

  it('applies the per-combination cap to new puzzles only, not surviving ones', () => {
    const survivors = classifyExistingBonus().survivors
    // The ledger already holds puzzles of several combinations; a cap of 1 must still allow
    // one new puzzle in every combination.
    expect(new Set(survivors.map(comboKey)).size).toBeGreaterThan(1)
    const result = generateScurryBonus({
      seed: 'scurry-cap-scope-test',
      count: 5,
      maxAttempts: 60_000,
      perComboCap: 1,
      survivors,
    })
    expect(result.puzzles.map(comboKey).sort()).toEqual(['4/2', '4/3', '4/4', '5/2', '5/3'])
  }, 60_000)

  it('can count surviving puzzles toward the per-combination cap', () => {
    const survivors = classifyExistingBonus().survivors
    const existing = {}
    // Only the five standard combinations take part; empty-board and split-start puzzles
    // (6-bug and 7-bug) have their own rules.
    const sevenBugSplit = sevenBugSplitPuzzlesIn(puzzleData.bonus)
    for (const puzzle of survivors.filter(
      (p) => p.prePlaced.length > 0 && !isSplitStartShape(p) && !sevenBugSplit.has(p)
    ))
      existing[comboKey(puzzle)] = (existing[comboKey(puzzle)] ?? 0) + 1
    // Cap every combination above the fullest one in the ledger; each combination may then
    // only grow until its total (existing + new) reaches the cap.
    const cap = Math.max(...Object.values(existing)) + 1
    const result = generateScurryBonus({
      seed: 'scurry-cap-existing-test',
      count: 200,
      maxAttempts: 40_000,
      perComboCap: cap,
      survivors,
      countSurvivorsInCap: true,
      allowShortfall: true,
    })
    const added = {}
    for (const puzzle of result.puzzles)
      added[comboKey(puzzle)] = (added[comboKey(puzzle)] ?? 0) + 1
    for (const key of Object.keys(result.comboCounts)) {
      const total = (existing[key] ?? 0) + (added[key] ?? 0)
      expect(total).toBeLessThanOrEqual(cap)
      expect(result.comboCounts[key]).toBe(total)
    }
  }, 60_000)

  it('can return a partial batch when asked to allow a shortfall', () => {
    const result = generateScurryBonus({
      seed: 'scurry-shortfall-test',
      count: 5,
      maxAttempts: 2,
      survivors: [],
      allowShortfall: true,
    })
    expect(result.puzzles.length).toBeLessThan(5)
    expect(() =>
      generateScurryBonus({
        seed: 'scurry-shortfall-test',
        count: 5,
        maxAttempts: 2,
        survivors: [],
      })
    ).toThrow(/Found \d+\/5/)
  })

  it('is deterministic and produces valid, new candidates', () => {
    const options = { seed: 'scurry-generator-test', count: 3, maxAttempts: 20_000 }
    const first = generateScurryBonus(options)
    const second = generateScurryBonus(options)

    expect(second.puzzles).toEqual(first.puzzles)
    expect(first.puzzles).toHaveLength(3)

    const orientationKeys = new Set()
    const translationKeys = new Set()
    for (const tier of ['tutorial', 'easy', 'medium', 'hard', 'bonus']) {
      for (const puzzle of puzzleData[tier]) {
        orientationKeys.add(scurryOrientationKey(puzzle))
        translationKeys.add(scurryOrientationTranslationKey(puzzle))
      }
    }

    for (const puzzle of first.puzzles) {
      expect(meetsScurryBonusConstraints(puzzle)).toBe(true)
      expect(everyPrePlacedBugMovesInAllSolutions(puzzle)).toBe(true)
      expect(replayScurryWitness(puzzle, puzzle.witness)).toBe(true)
      expect(toMask(puzzle.targets)).not.toBe(0)

      const orientationKey = scurryOrientationKey(puzzle)
      const translationKey = scurryOrientationTranslationKey(puzzle)
      expect(orientationKeys.has(orientationKey)).toBe(false)
      expect(translationKeys.has(translationKey)).toBe(false)
      orientationKeys.add(orientationKey)
      translationKeys.add(translationKey)
    }
  }, 30_000)
})
