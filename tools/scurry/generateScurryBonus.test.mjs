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
  SCURRY_BONUS_COMBINATIONS,
  classifyExistingBonus,
  comboKey,
  everyPrePlacedBugMovesInAllSolutions,
  generateScurryBonus,
  meetsScurryBonusConstraints,
  replayScurryWitness,
} from './generateScurryBonus.mjs'
import { scurryOrientationKey, scurryOrientationTranslationKey } from './scurryCanonical.mjs'
import { parseSolutionString, solutionStringFor } from './scurryLedgerFormat.mjs'

describe('Scurry Bonus generator', () => {
  it('caps solution counts at the requested threshold', () => {
    for (const tier of ['tutorial', 'easy', 'medium', 'hard', 'bonus']) {
      for (const puzzle of puzzleData[tier]) {
        expect(countPuzzleSolutionsUpTo(puzzle, 3)).toBe(Math.min(puzzle.solns, 3))
      }
    }
  })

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
    // 6 placed is above the 3-5 placed range.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6, 7],
        maxBugs: 6,
        prePlaced: [1],
      })
    ).toBe(false)
    // No starting bug.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5, 6],
        maxBugs: 5,
        prePlaced: [],
      })
    ).toBe(false)
    // Only 5 bugs on the solved board.
    expect(
      meetsScurryBonusConstraints({
        ...base,
        targets: [1, 2, 3, 4, 5],
        maxBugs: 3,
        prePlaced: [1, 2],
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

  it('lists only combinations that produce 6-8 total bugs', () => {
    expect(SCURRY_BONUS_COMBINATIONS.map((c) => `${c.placements}/${c.startingBugs}`)).toEqual([
      '3/3',
      '3/4',
      '4/2',
      '4/3',
      '4/4',
      '5/1',
      '5/2',
      '5/3',
    ])
  })

  it('detects pre-placed bugs that never move', () => {
    // Hard 97: all three starting bugs are pushed in both solutions.
    expect(everyPrePlacedBugMovesInAllSolutions(puzzleData.hard[96])).toBe(true)
    // Hard 23: the bug on square 18 never moves.
    expect(everyPrePlacedBugMovesInAllSolutions(puzzleData.hard[22])).toBe(false)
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
  })

  it('keeps only qualifying, non-duplicate puzzles in the Bonus ledger', () => {
    expect(puzzleData.bonus.length).toBeGreaterThanOrEqual(20)
    expect(puzzleData.bonus.every((puzzle) => puzzle.conn >= 1)).toBe(true)
    expect(classifyExistingBonus().removed).toEqual([])

    const orientationKeys = new Set()
    const translationKeys = new Set()

    for (const tier of ['tutorial', 'easy', 'medium', 'hard', 'bonus']) {
      for (const puzzle of puzzleData[tier]) {
        if (tier === 'bonus') {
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
  })

  it('records every solution on each Bonus puzzle, connected solutions first', () => {
    for (const puzzle of puzzleData.bonus) {
      expect(typeof puzzle.solution).toBe('string')
      expect(puzzle.solution).toBe(solutionStringFor(puzzle))

      const alternatives = parseSolutionString(puzzle.solution)
      expect(alternatives).toHaveLength(puzzle.solns)
      expect(new Set(alternatives.map((moves) => moves.join(','))).size).toBe(puzzle.solns)

      const connectedFlags = alternatives.map((moves) => isConnectedSolution(puzzle, moves))
      expect(connectedFlags.filter(Boolean)).toHaveLength(puzzle.conn)
      expect(connectedFlags[0]).toBe(true)
      expect(connectedFlags).toEqual([...connectedFlags].sort((a, b) => Number(b) - Number(a)))

      for (const moves of alternatives) expect(replayScurryWitness(puzzle, moves)).toBe(true)
    }
  })

  it('formats solutions as comma-separated squares joined by " | "', () => {
    expect(solutionStringFor(puzzleData.hard[96])).toBe('19, 3, 2, 17 | 19, 3, 17, 2')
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
    // With a cap of 2 and 8 combinations, rotation spreads the batch across several combinations.
    expect(Object.keys(counts).length).toBeGreaterThanOrEqual(4)
    expect(DEFAULT_PER_COMBO_CAP).toBe(5)
  }, 60_000)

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
