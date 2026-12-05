/**
 * Validates each `puzzlegames/<game>/puzzles.js` default export: expected tier keys exist,
 * each tier is a non-empty array, and every puzzle has required object keys.
 *
 * Run: npm run check:puzzle-schemas
 */
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const repoRoot = path.resolve(import.meta.dirname, '..')

/**
 * `keys` entries may be an array of interchangeable names (the finder writes `hole`, the
 * hand-authored rows write `target`; both games' engines accept either).
 *
 * @typedef {{ id: string, rel: string, tiers: string[], keys: (string | string[])[] }} GameSpec
 */

/** @type {GameSpec[]} */
const GAMES = [
  {
    id: 'sumtiles',
    rel: 'puzzlegames/sumtiles/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard'],
    keys: ['s', 't', 'b'],
  },
  {
    id: 'productiles',
    rel: 'puzzlegames/productiles/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard'],
    keys: ['s', 't', 'b'],
  },
  {
    id: 'rolypoly',
    rel: 'puzzlegames/rolypoly/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard'],
    keys: ['balls', 'targets', 'blocks'],
  },
  {
    id: 'scurry',
    rel: 'puzzlegames/scurry/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard', 'bonus'],
    keys: ['targets', 'maxBugs', 'prePlaced'],
  },
  {
    id: 'honeycombs',
    rel: 'puzzlegames/honeycombs/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard', 'bonus'],
    keys: ['size', 'clues'],
  },
  {
    id: 'tumblebug',
    rel: 'puzzlegames/tumblebug/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard'],
    keys: ['pieces', 'player', 'ball', ['target', 'hole']],
  },
  {
    id: 'scuttlebug',
    rel: 'puzzlegames/scuttlebug/puzzles.js',
    tiers: ['tutorial', 'easy', 'medium', 'hard'],
    keys: ['pieces', 'player', ['target', 'hole']],
  },
]

const HONEYCOMB_SIZES = new Set(['small', 'medium', 'large'])

let cacheNonce = 0

/**
 * @param {boolean} ok
 * @param {string} msg
 * @param {string[]} errors
 */
function assert(ok, msg, errors) {
  if (!ok) errors.push(msg)
}

/**
 * @param {GameSpec} game
 * @param {unknown} data
 * @param {string[]} errors
 */
function validateGame(game, data, errors) {
  assert(
    data !== null && typeof data === 'object',
    `${game.id}: default export must be an object`,
    errors
  )
  if (!data || typeof data !== 'object') return

  for (const tier of game.tiers) {
    const list = data[tier]
    assert(Array.isArray(list), `${game.id}: tier "${tier}" must be an array`, errors)
    if (!Array.isArray(list)) continue
    assert(list.length > 0, `${game.id}: tier "${tier}" must be non-empty`, errors)
    list.forEach((puzzle, i) => {
      assert(
        puzzle !== null && typeof puzzle === 'object',
        `${game.id}: tier "${tier}" puzzle[${i}] must be an object`,
        errors
      )
      if (!puzzle || typeof puzzle !== 'object') return
      for (const key of game.keys) {
        const names = Array.isArray(key) ? key : [key]
        assert(
          names.some((name) => name in puzzle),
          `${game.id}: tier "${tier}" puzzle[${i}] missing key ${names.map((n) => `"${n}"`).join(' or ')}`,
          errors
        )
      }
      if (game.id === 'honeycombs') {
        assert(
          typeof puzzle.size === 'string' && HONEYCOMB_SIZES.has(puzzle.size),
          `${game.id}: tier "${tier}" puzzle[${i}].size must be small|medium|large`,
          errors
        )
        assert(
          Array.isArray(puzzle.clues),
          `${game.id}: tier "${tier}" puzzle[${i}].clues must be an array`,
          errors
        )
        // Optional difficulty metrics: both or neither, non-negative integers.
        assert(
          'ambGaps' in puzzle === 'ambCells' in puzzle,
          `${game.id}: tier "${tier}" puzzle[${i}] needs both ambGaps and ambCells, or neither`,
          errors
        )
        for (const key of ['ambGaps', 'ambCells']) {
          if (!(key in puzzle)) continue
          assert(
            Number.isInteger(puzzle[key]) && puzzle[key] >= 0,
            `${game.id}: tier "${tier}" puzzle[${i}].${key} must be a non-negative integer`,
            errors
          )
        }
      }
      if (game.id === 'rolypoly') {
        assert(
          Number.isFinite(puzzle.minMoves) || Number.isFinite(puzzle.par),
          `${game.id}: tier "${tier}" puzzle[${i}] needs minMoves or par`,
          errors
        )
        const sz = puzzle.size != null ? Number(puzzle.size) : 7
        assert(
          Number.isFinite(sz) && sz >= 3 && sz <= 16,
          `${game.id}: tier "${tier}" puzzle[${i}] has invalid size (expected 3–16 or omit for 7)`,
          errors
        )
        const inRange = (coord) =>
          Array.isArray(coord) &&
          coord.length >= 2 &&
          Number.isFinite(coord[0]) &&
          Number.isFinite(coord[1]) &&
          coord[0] >= 0 &&
          coord[0] < sz &&
          coord[1] >= 0 &&
          coord[1] < sz
        for (const arr of [puzzle.balls, puzzle.targets, puzzle.blocks]) {
          if (!Array.isArray(arr)) continue
          arr.forEach((coord) => {
            assert(
              inRange(coord),
              `${game.id}: tier "${tier}" puzzle[${i}] coordinate out of bounds for size ${sz} (${JSON.stringify(coord)})`,
              errors
            )
          })
        }
        if ('solns' in puzzle && puzzle.solns != null) {
          assert(
            Number.isInteger(puzzle.solns) && puzzle.solns >= 1,
            `${game.id}: tier "${tier}" puzzle[${i}] solns must be a positive integer when present`,
            errors
          )
        }
      }
      if (game.id === 'scurry') {
        assert(
          Number.isInteger(puzzle.solns) && puzzle.solns >= 1,
          `${game.id}: tier "${tier}" puzzle[${i}] solns must be a positive integer`,
          errors
        )
        assert(
          Number.isInteger(puzzle.conn) && puzzle.conn >= 0 && puzzle.conn <= puzzle.solns,
          `${game.id}: tier "${tier}" puzzle[${i}] conn must be an integer from 0 through solns`,
          errors
        )
        // Bonus lists every solution (score >= 1 because each has a connected solution);
        // other tiers list the single lowest-scoring one.
        const isBonus = tier === 'bonus'
        assert(
          Number.isInteger(puzzle.score) && puzzle.score >= (isBonus ? 1 : 0),
          `${game.id}: tier "${tier}" puzzle[${i}] score must be ${isBonus ? 'a positive' : 'a non-negative'} integer`,
          errors
        )
        const solutionPattern = /^\d+(, \d+)*( \| \d+(, \d+)*)*$/
        assert(
          typeof puzzle.solution === 'string' && solutionPattern.test(puzzle.solution),
          `${game.id}: tier "${tier}" puzzle[${i}] needs a solution like "18, 25, 12"${isBonus ? ' (alternatives joined by " | ")' : ''}`,
          errors
        )
        if (typeof puzzle.solution === 'string') {
          // 7-bug Bonus puzzles with more than 2 solutions list only the lowest-scoring one.
          // Keep in sync with storesSingleSolution in tools/scurry/scurryLedgerFormat.mjs.
          const listsSingle = !isBonus || (puzzle.targets.length === 7 && puzzle.solns > 2)
          assert(
            puzzle.solution.split(' | ').length === (listsSingle ? 1 : puzzle.solns),
            `${game.id}: tier "${tier}" puzzle[${i}] solution must list ${listsSingle ? 'a single solution' : 'exactly solns alternatives'}`,
            errors
          )
        }
      }
      if (game.id === 'tumblebug' || game.id === 'scuttlebug') {
        const sz = puzzle.size != null ? Number(puzzle.size) : 7
        /** Cells are written as `[r, c]` by the finder and `{ r, c }` by hand. */
        const cellInRange = (value) => {
          const r = Array.isArray(value) ? value[0] : value?.r
          const c = Array.isArray(value) ? value[1] : value?.c
          return Number.isFinite(r) && Number.isFinite(c) && r >= 0 && r < sz && c >= 0 && c < sz
        }

        assert(
          Number.isFinite(puzzle.minPushes) || Number.isFinite(puzzle.pushes),
          `${game.id}: tier "${tier}" puzzle[${i}] needs minPushes or pushes`,
          errors
        )
        assert(
          Number.isFinite(sz) && sz >= 4 && sz <= 8,
          `${game.id}: tier "${tier}" puzzle[${i}] has invalid size (expected 4–8 or omit for 7)`,
          errors
        )
        assert(
          cellInRange(puzzle.player),
          `${game.id}: tier "${tier}" puzzle[${i}] needs an in-bounds player`,
          errors
        )
        assert(
          cellInRange(puzzle.target ?? puzzle.hole),
          `${game.id}: tier "${tier}" puzzle[${i}] needs an in-bounds target/hole`,
          errors
        )
        assert(
          Array.isArray(puzzle.pieces) ||
            (puzzle.pieces != null && typeof puzzle.pieces === 'object'),
          `${game.id}: tier "${tier}" puzzle[${i}] needs pieces`,
          errors
        )
        if (game.id === 'tumblebug') {
          assert(
            cellInRange(puzzle.ball),
            `${game.id}: tier "${tier}" puzzle[${i}] needs an in-bounds ball`,
            errors
          )
        }
      }
    })
  }
}

async function main() {
  const errors = []

  for (const game of GAMES) {
    const abs = path.join(repoRoot, game.rel)
    const url = pathToFileURL(abs).href + `?v=${++cacheNonce}`
    let mod
    try {
      mod = await import(url)
    } catch (e) {
      errors.push(
        `${game.id}: failed to import ${game.rel}: ${e instanceof Error ? e.message : String(e)}`
      )
      continue
    }
    const data = mod.default
    validateGame(game, data, errors)
  }

  if (errors.length) {
    console.error('Puzzle schema check failed:')
    for (const line of errors) console.error(`- ${line}`)
    process.exit(1)
  }

  console.log('Puzzle schema check passed.')
}

await main()
