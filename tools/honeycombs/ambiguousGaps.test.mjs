import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import puzzles from '../../puzzlegames/honeycombs/puzzles.js'
import { GRID_DEFS, areAdjacent, buildCells } from '../../puzzlegames/honeycombs/honeycombsGeometry'
import {
  GRIDS,
  ambiguityMetric,
  board,
  describeGaps,
  gapsRejectingTrueFill,
  labelLedgerText,
} from './ambiguousGaps.mjs'

const allPuzzles = Object.entries(puzzles).flatMap(([tier, list]) =>
  list.map((puzzle, i) => ({ tier, i, puzzle }))
)

describe('Honeycombs ambiguity tool geometry', () => {
  it('uses the same grids as the game', () => {
    expect(GRIDS).toEqual(GRID_DEFS)
  })

  it.each(['small', 'medium', 'large'])('adjacency matches the game for %s', (size) => {
    const B = board(size)
    const cells = buildCells(size)
    expect(B.n).toBe(cells.length)
    for (let a = 0; a < B.n; a++) {
      const expected = []
      for (let b = 0; b < B.n; b++) {
        if (a !== b && areAdjacent(size, cells[a].row, cells[a].col, cells[b].row, cells[b].col)) {
          expected.push(b)
        }
      }
      expect(B.adj[a]).toEqual(expected)
    }
  })
})

describe('ambiguousGaps metric', () => {
  it('counts a fully clued puzzle as having no gaps', () => {
    const B = board('small')
    // A valid full path 1..10 along rows, snaking.
    const order = [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 2],
      [1, 1],
      [1, 0],
      [2, 0],
      [2, 1],
      [2, 2],
    ]
    const clues = order.map(([r, c], i) => [r, c, i + 1])
    expect(B.n).toBe(10)
    expect(describeGaps({ size: 'small', clues })).toEqual([])
    expect(ambiguityMetric({ size: 'small', clues })).toEqual({ ambGaps: 0, ambCells: 0 })
  })

  // A puzzle that used to be Hard #82 (it left the tier because its 11–15 gap is unambiguous).
  const example = {
    size: 'large',
    clues: [
      [2, 3, 5],
      [2, 2, 8],
      [3, 1, 9],
      [3, 0, 11],
      [0, 1, 15],
    ],
  }

  it('reports the example as 4 ambiguous gaps over 11 cells (start, 5–8, 9–11, end)', () => {
    const gaps = describeGaps(example)
    expect(gaps.filter((g) => g.valid >= 2).map((g) => [g.kind, g.from, g.to, g.blanks])).toEqual([
      ['start', 0, 5, 4],
      ['between', 5, 8, 2],
      ['between', 9, 11, 1],
      ['end', 15, 20, 4],
    ])
    expect(ambiguityMetric(example)).toEqual({ ambGaps: 4, ambCells: 11 })
  })

  it('does not call a gap ambiguous when only one fill avoids stranding a hexagon', () => {
    const gap1115 = describeGaps(example).find((g) => g.from === 11 && g.to === 15)
    expect(gap1115.valid).toBe(1)
  })
})

describe('Honeycombs ledger', () => {
  it.each(allPuzzles)('$tier #$i: the rule never rejects the real solution', ({ puzzle }) => {
    expect(gapsRejectingTrueFill(puzzle)).toEqual([])
  })

  it('has up-to-date ambGaps / ambCells on every puzzle (run `npm run label:honeycombs`)', () => {
    const file = path.resolve('puzzlegames/honeycombs/puzzles.js')
    const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
    const { text, labelled } = labelLedgerText(raw)
    expect(labelled).toBe(allPuzzles.length)
    expect(text).toBe(raw)
    for (const { puzzle } of allPuzzles) {
      expect(puzzle).toMatchObject(ambiguityMetric(puzzle))
    }
  })

  it('labelLedgerText is idempotent and keeps comments and blank lines', () => {
    const src = [
      '// header',
      'export default {',
      '  easy: [',
      "    { size: 'small', clues: [[2, 2, 1], [1, 1, 5], [0, 1, 8]] },",
      '',
      "    { size: 'small', clues: [[2, 2, 1], [1, 1, 5], [0, 1, 8]] }",
      '  ],',
      '}',
      '',
    ].join('\n')
    const once = labelLedgerText(src)
    expect(once.labelled).toBe(2)
    expect(once.text).toMatch(/\], ambGaps: \d+, ambCells: \d+ \},$/m)
    expect(once.text.split('\n').filter((l) => l === '')).toHaveLength(2)
    expect(labelLedgerText(once.text).text).toBe(once.text)
  })
})
