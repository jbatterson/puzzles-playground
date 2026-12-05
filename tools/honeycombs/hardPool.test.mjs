import { describe, expect, it } from 'vitest'
import puzzles from '../../puzzlegames/honeycombs/puzzles.js'
import { describeGaps, solveHoneycomb } from './ambiguousGaps.mjs'
import { OUTER_RING, canonicalClueKey, makeRng } from './bonusPool.mjs'
import {
  GROUPS,
  PATTERN_CAP,
  TOTAL,
  buildHardBlock,
  buildSolutionIndex,
  describeClues,
  hasLongOuterGap,
  randomComposition,
  readHardClues,
  inPlaceOrder,
  replaceHardTier,
  sampleNewPuzzles,
  valuesFromGaps,
} from './generateHoneycombsHard.mjs'

describe('Hard finder helpers', () => {
  it('randomComposition sums to the total and respects the lower bound', () => {
    const rng = makeRng(1)
    for (let i = 0; i < 200; i++) {
      const parts = 3 + (i % 4)
      const blanks = randomComposition(rng, 15, parts, 2)
      expect(blanks).toHaveLength(parts)
      expect(blanks.reduce((a, b) => a + b, 0)).toBe(15)
      expect(Math.min(...blanks)).toBeGreaterThanOrEqual(2)
    }
    expect(randomComposition(rng, 14, 5, 3)).toBeNull()
    expect(randomComposition(rng, 15, 5, 3)).toEqual([3, 3, 3, 3, 3])
  })

  it('valuesFromGaps puts clues where the gaps say, with and without end clues', () => {
    expect(valuesFromGaps(4, [3, 2, 4, 3, 3], false, false)).toEqual([4, 7, 12, 16])
    expect(valuesFromGaps(4, [2, 4, 3, 6], true, false)).toEqual([1, 4, 9, 13])
    expect(valuesFromGaps(4, [3, 2, 4, 6], false, true)).toEqual([4, 7, 12, 19])
    expect(valuesFromGaps(4, [5, 4, 6], true, true)).toEqual([1, 7, 12, 19])
  })

  it('the group plan adds 100 puzzles: 55 four-clue and 45 five-clue', () => {
    expect(TOTAL).toBe(100)
    const byK = (k) => GROUPS.filter((g) => g.k === k).reduce((n, g) => n + g.count, 0)
    expect(byK(4)).toBe(55)
    expect(byK(5)).toBe(45)
  })

  it('inPlaceOrder keeps kept puzzles in their slots and fills vacated slots first', () => {
    const entry = (name, allAmbiguous) => ({ name, allAmbiguous, clues: [[name]] })
    const current = [entry('a', true), entry('b', false), entry('c', true), entry('d', false)]
    const added = [entry('x', true), entry('y', true), entry('z', true)]
    expect(inPlaceOrder(current, added).map((c) => c[0][0])).toEqual(['a', 'x', 'c', 'y', 'z'])
  })

  it('replaceHardTier swaps only the hard tier and keeps the rest', () => {
    const src = [
      'export default {',
      '  easy: [',
      "    { size: 'small', clues: [[2, 2, 1]] },",
      '  ],',
      '',
      '  hard: [',
      "    { size: 'large', clues: [[0, 0, 1], [4, 2, 19]] },",
      '  ],',
      '',
      '  bonus: [',
      "    { size: 'large', clues: [[0, 0, 2]] },",
      '  ],',
      '}',
      '',
    ].join('\n')
    expect(readHardClues(src)).toEqual([
      [
        [0, 0, 1],
        [4, 2, 19],
      ],
    ])
    const next = replaceHardTier(src, buildHardBlock([[[1, 1, 5]]], 7))
    expect(readHardClues(next)).toEqual([[[1, 1, 5]]])
    expect(next).toContain('easy: [')
    expect(next).toContain('bonus: [')
    expect(replaceHardTier(next, buildHardBlock([[[1, 1, 5]]], 7))).toBe(next)
  })
})

describe('Hard finder sampling', () => {
  const index = buildSolutionIndex()
  const small = [
    { id: 'a', k: 4, ends: 0, min: 1, count: 3 },
    { id: 'b', k: 5, ends: 2, min: 2, count: 2 },
    { id: 'c', k: 4, ends: 1, min: 3, count: 1 },
  ]

  it('indexes every Large solution', () => {
    expect(index.count).toBe(250116)
  })

  it('finds unique, all-ambiguous puzzles of the requested shape, one per class', () => {
    const groups = sampleNewPuzzles([], index, { seed: 11, groups: small })
    const picks = groups.flatMap((g) => g.picks)
    expect(picks).toHaveLength(6)
    expect(new Set(picks.map((e) => e.key)).size).toBe(picks.length)
    for (const g of groups) {
      expect(g.picks).toHaveLength(g.count)
      for (const e of g.picks) {
        expect(e.k).toBe(g.k)
        expect(e.ends).toBe(g.ends)
        expect(e.consecutive).toBe(false)
        expect(e.gapCount).toBe(g.k + 1 - g.ends)
        if (g.min === 3) expect(e.minGap).toBeGreaterThanOrEqual(3)
        else expect(e.minGap).toBe(g.min)
        const puzzle = { size: 'large', clues: e.clues }
        expect(solveHoneycomb(puzzle, 2)).toHaveLength(1)
        expect(describeGaps(puzzle).every((gap) => gap.valid >= 2)).toBe(true)
      }
    }
  })

  it('never picks a puzzle with a gap of 3+ filled entirely on the outer ring', () => {
    const picks = sampleNewPuzzles([], index, { seed: 11, groups: small }).flatMap((g) => g.picks)
    for (const e of picks) {
      expect(e.longOuterGap).toBe(false)
      const solution = solveHoneycomb({ size: 'large', clues: e.clues }, 1)[0]
      const gaps = describeGaps({ size: 'large', clues: e.clues })
      expect(hasLongOuterGap(gaps, (v) => solution[v - 1])).toBe(false)
    }
  })

  it('hasLongOuterGap ignores short gaps and needs every fill cell on the ring', () => {
    // Cells 0-11 are the outer ring when OUTER_RING says so; use its own table to pick test cells.
    const ring = OUTER_RING.map((outer, i) => (outer ? i : -1)).filter((i) => i >= 0)
    const inner = OUTER_RING.findIndex((outer) => !outer)
    const gap = (blanks) => [{ from: 2, to: 3 + blanks, blanks }]
    expect(hasLongOuterGap(gap(3), () => ring[0])).toBe(true)
    expect(hasLongOuterGap(gap(2), () => ring[0])).toBe(false)
    expect(hasLongOuterGap(gap(3), (v) => (v === 4 ? inner : ring[0]))).toBe(false)
  })

  it('is deterministic for a seed and avoids classes it is told are taken', () => {
    const again = sampleNewPuzzles([], index, { seed: 11, groups: small })
    const first = sampleNewPuzzles([], index, { seed: 11, groups: small })
    expect(again.map((g) => g.picks.map((e) => e.key))).toEqual(
      first.map((g) => g.picks.map((e) => e.key))
    )
    const taken = first[0].picks
    const other = sampleNewPuzzles(taken, index, { seed: 11, groups: [small[0]] })
    const keys = new Set(taken.map((e) => e.key))
    for (const e of other[0].picks) expect(keys.has(e.key)).toBe(false)
  })
})

describe('Honeycombs Hard tier', () => {
  const entries = puzzles.hard.map((puzzle) => ({
    puzzle,
    e: describeClues(puzzle.clues),
  }))

  it('has 4- and 5-clue Large puzzles only, in roughly equal numbers', () => {
    for (const { puzzle } of entries) {
      expect(puzzle.size).toBe('large')
      expect([4, 5]).toContain(puzzle.clues.length)
    }
    const four = entries.filter(({ puzzle }) => puzzle.clues.length === 4).length
    expect(four / entries.length).toBeGreaterThan(0.4)
    expect(four / entries.length).toBeLessThan(0.6)
  })

  it('every puzzle has a unique solution and every gap ambiguous', () => {
    for (const { puzzle, e } of entries) {
      expect(solveHoneycomb(puzzle, 2)).toHaveLength(1)
      expect(e.allAmbiguous).toBe(true)
    }
  })

  it('has one puzzle per symmetry class', () => {
    const keys = entries.map(({ e }) => canonicalClueKey(e.cells))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it(`has at most ${PATTERN_CAP} puzzles per gap pattern and clue count`, () => {
    const counts = new Map()
    for (const { e } of entries) counts.set(e.pattern, (counts.get(e.pattern) ?? 0) + 1)
    for (const n of counts.values()) expect(n).toBeLessThanOrEqual(PATTERN_CAP)
  })
})
