import { describe, expect, it } from 'vitest'
import puzzles from '../../puzzlegames/honeycombs/puzzles.js'
import { board, describeGaps, solveHoneycomb } from './ambiguousGaps.mjs'
import {
  OUTER_RING,
  canonicalClueKey,
  gapPattern,
  largeSymmetries,
  makeRng,
  selectByGroups,
  symmetryVariants,
} from './bonusPool.mjs'
import { buildBonusBlock, replaceBonusTier } from './generateHoneycombsBonus.mjs'

const B = board('large')
const cellIndex = (row, col) => B.cells.findIndex((c) => c.row === row && c.col === col)

describe('Large board symmetry', () => {
  it('has 12 distinct adjacency-preserving permutations', () => {
    expect(largeSymmetries()).toHaveLength(12)
  })

  it('has a 12-cell outer ring (the centre and the ring just inside it are interior)', () => {
    expect(OUTER_RING.filter(Boolean)).toHaveLength(12)
  })

  it('gives every member of a class the same canonical key', () => {
    const clues = [
      [cellIndex(1, 0), 5],
      [cellIndex(2, 1), 10],
      [cellIndex(0, 2), 15],
    ]
    const key = canonicalClueKey(clues)
    for (const variant of symmetryVariants(clues)) expect(canonicalClueKey(variant)).toBe(key)
  })

  it('tells genuinely different puzzles apart', () => {
    const a = [
      [cellIndex(1, 0), 5],
      [cellIndex(2, 1), 10],
      [cellIndex(0, 2), 15],
    ]
    const b = [
      [cellIndex(1, 0), 5],
      [cellIndex(2, 1), 10],
      [cellIndex(0, 2), 14],
    ]
    expect(canonicalClueKey(a)).not.toBe(canonicalClueKey(b))
  })
})

describe('gapPattern', () => {
  it('treats a pattern and its reversal as the same', () => {
    expect(gapPattern([4, 3, 5, 4])).toBe(gapPattern([4, 5, 3, 4]))
    expect(gapPattern([3, 4, 5, 4])).toBe(gapPattern([4, 5, 4, 3]))
    expect(gapPattern([3, 3, 5, 5])).toBe(gapPattern([5, 5, 3, 3]))
  })
})

describe('makeRng', () => {
  it('is repeatable', () => {
    expect([makeRng(5)(), makeRng(5)()]).toEqual([makeRng(5)(), makeRng(5)()])
  })
})

describe('selectByGroups', () => {
  // Synthetic entries: a class key, a pattern, a middle value, a min gap and an outer-ring flag.
  const entry = (key, extra = {}) => ({
    k: 3,
    key,
    gapCount: 3,
    minGap: 2,
    pattern: 'p',
    middle: null,
    outerGap: false,
    clues: [],
    ...extra,
  })

  it('takes at most one puzzle per symmetry class across groups', () => {
    const entries = [entry('a'), entry('a'), entry('b')]
    const groups = [
      { id: 'g1', label: '', count: 2, match: () => true },
      { id: 'g2', label: '', count: 2, match: () => true },
    ]
    const [g1, g2] = selectByGroups(entries, groups, { seed: 1, outerBudget: 10 })
    const keys = [...g1.picks, ...g2.picks].map((e) => e.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(g2.picks).toHaveLength(0)
  })

  it('enforces the per-pattern cap within a group', () => {
    const entries = ['a', 'b', 'c', 'd'].map((key) => entry(key, { pattern: 'same' }))
    const [g] = selectByGroups(
      entries,
      [{ id: 'g', label: '', count: 4, match: () => true, cap: { pattern: 2 } }],
      { seed: 1, outerBudget: 10 }
    )
    expect(g.picks).toHaveLength(2)
  })

  it('enforces the per-middle cap within a group', () => {
    const entries = ['a', 'b', 'c'].map((key) => entry(key, { middle: 8 }))
    const [g] = selectByGroups(
      entries,
      [{ id: 'g', label: '', count: 3, match: () => true, cap: { middle: 2 } }],
      { seed: 1, outerBudget: 10 }
    )
    expect(g.picks).toHaveLength(2)
  })

  it('enforces the shortest-gap-4 cap within a group', () => {
    const entries = ['a', 'b', 'c', 'd'].map((key, i) =>
      entry(key, { minGap: 4, pattern: `p${i}` })
    )
    const [g] = selectByGroups(
      entries,
      [{ id: 'g', label: '', count: 4, match: () => true, cap: { minFour: 2 } }],
      { seed: 1, outerBudget: 10 }
    )
    expect(g.picks).toHaveLength(2)
  })

  it('never exceeds the outer-ring budget and prefers non-outer puzzles', () => {
    const entries = [
      ...['o1', 'o2', 'o3'].map((key, i) => entry(key, { outerGap: true, pattern: `o${i}` })),
      ...['n1', 'n2'].map((key, i) => entry(key, { pattern: `n${i}` })),
    ]
    const [g] = selectByGroups(entries, [{ id: 'g', label: '', count: 5, match: () => true }], {
      seed: 1,
      outerBudget: 2,
    })
    expect(g.picks.filter((e) => e.outerGap)).toHaveLength(2)
    expect(g.picks.filter((e) => !e.outerGap)).toHaveLength(2)
  })

  it('is deterministic for a seed', () => {
    const entries = ['a', 'b', 'c', 'd', 'e'].map((key, i) => entry(key, { pattern: `p${i}` }))
    const group = [{ id: 'g', label: '', count: 3, match: () => true }]
    const run = () => selectByGroups(entries, group, { seed: 9, outerBudget: 0 })[0].picks
    expect(run()).toEqual(run())
  })
})

describe('bonus tier text', () => {
  const groups = [
    {
      label: '2 gaps',
      picks: [
        {
          clues: [
            [0, 1, 1],
            [1, 1, 12],
            [2, 2, 19],
          ],
        },
      ],
    },
  ]
  const ledger = "export default {\n  hard: [\n    { size: 'large', clues: [[0, 0, 1]] }\n  ],\n}\n"

  it('inserts the tier and is idempotent', () => {
    const once = replaceBonusTier(ledger, buildBonusBlock(groups, 1))
    expect(once).toContain("{ size: 'large', clues: [[0, 1, 1], [1, 1, 12], [2, 2, 19]] },")
    expect(once).toContain("  hard: [\n    { size: 'large', clues: [[0, 0, 1]] }\n  ],")
    expect(replaceBonusTier(once, buildBonusBlock(groups, 1))).toBe(once)
  })
})

describe('Honeycombs bonus tier (Sunday set)', () => {
  const bonus = puzzles.bonus ?? []
  /** Curated from the 106-puzzle pool after two rating passes (21 dropped). */
  const CURATED_BONUS_COUNT = 85

  it('is 85 large 3-clue puzzles', () => {
    expect(bonus.length).toBe(CURATED_BONUS_COUNT)
    for (const p of bonus) {
      expect(p.size).toBe('large')
      expect(p.clues).toHaveLength(3)
    }
  })

  it('has a unique solution and every gap ambiguous in each puzzle', () => {
    for (const p of bonus) {
      expect(solveHoneycomb(p, 2)).toHaveLength(1)
      const gaps = describeGaps(p)
      expect(gaps.every((g) => g.valid >= 2)).toBe(true)
      expect(p.ambGaps).toBe(gaps.length)
    }
  })

  it('has no two puzzles from the same symmetry class', () => {
    const keys = bonus.map((p) =>
      canonicalClueKey(p.clues.map(([r, c, v]) => [cellIndex(r, c), v]).sort((a, b) => a[1] - b[1]))
    )
    expect(new Set(keys).size).toBe(bonus.length)
  })
})
