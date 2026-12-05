/**
 * Refresh the Honeycombs Hard tier (Large puzzles only).
 *
 *   1. Keep only the Hard puzzles whose gaps are ALL ambiguous (see ambiguousGaps.mjs); drop the rest.
 *   2. Add about 100 new 4- and 5-clue puzzles (unique solution, every gap ambiguous) found by seeded random
 *      sampling against the full list of 250,116 Large solutions.
 *   3. Keep the daily Hard puzzle where it is: the daily puzzle is hard[dayIndex % length], so a kept puzzle keeps
 *      its index; each vacated index takes a new puzzle, and any leftovers are appended (see inPlaceOrder).
 *
 * What the new puzzles are balanced on (see GROUPS):
 *   - clue count: 55 four-clue, 45 five-clue (so the final tier is close to equal);
 *   - ends: a clue on 1 and/or 19 removes a gap. "ends 0" puzzles have the most gaps (5 gaps with 4 clues, 6 with
 *     5); "ends 2" puzzles (a clue on both 1 and 19) make up roughly 10% of the final tier;
 *   - shortest gap: 1 : 2 : 3-or-more is about 10:5:1 for 4 clues and 10:3:1 for 5 clues across the final tier.
 * Always: no two clue values are consecutive, one puzzle per symmetry class (rotation, reflection, value
 * reversal) across kept and new puzzles, and at most 3 puzzles per gap-length pattern (folded under reversal)
 * for each clue count. No NEW puzzle has a gap of 3 or more blanks whose solution fill lies entirely on the
 * 12-cell outer ring (the kept puzzles are left as they were, so some of them do).
 *
 *   node tools/honeycombs/generateHoneycombsHard.mjs                 # dry run: sample, print the plan and result
 *   node tools/honeycombs/generateHoneycombsHard.mjs --write         # back up puzzles.js, then rewrite `hard`
 *   node tools/honeycombs/generateHoneycombsHard.mjs --seed 123      # different random sample
 *
 * Same seed => same puzzles. --write refuses to run if any group comes up short.
 * Run --write on the ORIGINAL 136-puzzle tier only. It drops the unambiguous puzzles and adds 100 new ones, so
 * running it on its own output would drop and re-add puzzles and change the daily order. To redo it, restore
 * the backup it printed first.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { board, describeGaps, labelLedgerText, solveHoneycomb } from './ambiguousGaps.mjs'
import {
  OUTER_RING,
  canonicalClueKey,
  enumerateSolutions,
  gapPattern,
  makeRng,
} from './bonusPool.mjs'

export const DEFAULT_SEED = 20261205
export const PATTERN_CAP = 3
/** A gap this long (in blank cells) or longer must not be filled entirely on the outer ring. */
export const OUTER_GAP_MIN_BLANKS = 3

const LARGE = board('large')
const N = LARGE.n

/**
 * New puzzles to find. `ends` = how many of the clues sit on value 1 / value 19. `min` = shortest-gap class
 * (3 means 3 or longer). Scarce classes come first in this list so they claim symmetry classes first.
 */
export const GROUPS = [
  // 4 clues: shortest gap 3 or more (15 blanks)
  { id: 'k4-e1-min3', k: 4, ends: 1, min: 3, count: 2 },
  { id: 'k4-e2-min3', k: 4, ends: 2, min: 3, count: 2 },
  // 5 clues: shortest gap 3 or more (14 blanks, so at most 4 gaps: both ends clued)
  { id: 'k5-e2-min3', k: 5, ends: 2, min: 3, count: 3 },
  // shortest gap 2
  { id: 'k4-e0-min2', k: 4, ends: 0, min: 2, count: 12 },
  { id: 'k4-e1-min2', k: 4, ends: 1, min: 2, count: 2 },
  { id: 'k4-e2-min2', k: 4, ends: 2, min: 2, count: 3 },
  { id: 'k5-e0-min2', k: 5, ends: 0, min: 2, count: 8 },
  { id: 'k5-e1-min2', k: 5, ends: 1, min: 2, count: 1 },
  { id: 'k5-e2-min2', k: 5, ends: 2, min: 2, count: 2 },
  // shortest gap 1
  { id: 'k4-e0-min1', k: 4, ends: 0, min: 1, count: 27 },
  { id: 'k4-e1-min1', k: 4, ends: 1, min: 1, count: 3 },
  { id: 'k4-e2-min1', k: 4, ends: 2, min: 1, count: 4 },
  { id: 'k5-e0-min1', k: 5, ends: 0, min: 1, count: 23 },
  { id: 'k5-e1-min1', k: 5, ends: 1, min: 1, count: 5 },
  { id: 'k5-e2-min1', k: 5, ends: 2, min: 1, count: 3 },
]

export const TOTAL = GROUPS.reduce((sum, g) => sum + g.count, 0)

// ── Sampling ────────────────────────────────────────────────────────────────

/** `parts` gap lengths, each at least `lo`, summing to `total`; uniform over such compositions. */
export function randomComposition(rng, total, parts, lo) {
  const extra = total - lo * parts
  if (extra < 0) return null
  // stars and bars: choose parts-1 divider slots among extra + parts - 1
  const slots = extra + parts - 1
  const chosen = new Set()
  while (chosen.size < parts - 1) chosen.add(Math.floor(rng() * slots))
  const dividers = [...chosen].sort((a, b) => a - b)
  const out = []
  let prev = -1
  for (const d of [...dividers, slots]) {
    out.push(d - prev - 1 + lo)
    prev = d
  }
  return out
}

/**
 * Clue values for a gap layout. `blanks` are the gap lengths in value order; `clueAtStart` / `clueAtEnd`
 * say whether value 1 / value N is a clue (then there is no leading / trailing gap).
 */
export function valuesFromGaps(k, blanks, clueAtStart, clueAtEnd) {
  const between = blanks.slice(clueAtStart ? 0 : 1, blanks.length - (clueAtEnd ? 0 : 1))
  if (between.length !== k - 1) throw new Error('Gap layout does not match the clue count')
  const values = [clueAtStart ? 1 : blanks[0] + 1]
  for (const b of between) values.push(values[values.length - 1] + b + 1)
  const last = values[values.length - 1]
  const expectedEnd = clueAtEnd ? N : N - blanks[blanks.length - 1]
  if (last !== expectedEnd) throw new Error('Gap layout does not add up')
  return values
}

const MIN_BOUND = { 1: 1, 2: 2, 3: 3 }
const minOk = (cls, min) => (cls === 3 ? min >= 3 : min === cls)

/** Flat list of every Large solution plus a lookup of solutions by (value, cell) of one clue. */
export function buildSolutionIndex() {
  const list = enumerateSolutions()
  const flat = new Uint8Array(list.length * N)
  list.forEach((sol, i) => flat.set(sol, i * N))
  const buckets = N * N
  const counts = new Int32Array(buckets + 1)
  for (let i = 0; i < list.length; i++) {
    for (let v = 0; v < N; v++) counts[v * N + flat[i * N + v] + 1]++
  }
  for (let b = 0; b < buckets; b++) counts[b + 1] += counts[b]
  const start = counts.slice()
  const fill = counts.slice(0, buckets)
  const byValueCell = new Int32Array(list.length * N)
  for (let i = 0; i < list.length; i++) {
    for (let v = 0; v < N; v++) {
      const b = v * N + flat[i * N + v]
      byValueCell[fill[b]++] = i
    }
  }
  return {
    count: list.length,
    flat,
    /** How many solutions pass through every [cell, value]; stops counting at 2. */
    countSolutions(cells) {
      const [cell0, value0] = cells[0]
      const b = (value0 - 1) * N + cell0
      let found = 0
      for (let p = start[b]; p < start[b + 1]; p++) {
        const base = byValueCell[p] * N
        let ok = true
        for (let c = 1; c < cells.length; c++) {
          if (flat[base + cells[c][1] - 1] !== cells[c][0]) {
            ok = false
            break
          }
        }
        if (ok && ++found >= 2) return 2
      }
      return found
    },
  }
}

const cluesOf = (cells) =>
  cells.map(([cell, value]) => [LARGE.cells[cell].row, LARGE.cells[cell].col, value])

const cellOfClue = (row, col) => LARGE.cells.findIndex((c) => c.row === row && c.col === col)

/**
 * True if some gap of OUTER_GAP_MIN_BLANKS or more blanks has its solution fill (values from+1 … to-1)
 * entirely on the outer ring. `cellOfValue(v)` gives the cell holding value v in the solution.
 */
export function hasLongOuterGap(gaps, cellOfValue) {
  return gaps.some((g) => {
    if (g.blanks < OUTER_GAP_MIN_BLANKS) return false
    for (let v = g.from + 1; v <= g.to - 1; v++) if (!OUTER_RING[cellOfValue(v)]) return false
    return true
  })
}

/**
 * Describe a Large puzzle's features; `cells` are [cellIndex, value] sorted by value. `cellOfValue` is the
 * puzzle's solution (value -> cell); when omitted it is found by solving the puzzle.
 */
export function describePuzzle(cells, cellOfValue) {
  const clues = cluesOf(cells)
  const gaps = describeGaps({ size: 'large', clues })
  const values = cells.map((c) => c[1])
  const blanks = gaps.map((g) => g.blanks)
  if (!cellOfValue) {
    const solutions = solveHoneycomb({ size: 'large', clues }, 1)
    cellOfValue = (v) => solutions[0][v - 1]
  }
  return {
    longOuterGap: hasLongOuterGap(gaps, cellOfValue),
    k: cells.length,
    clues,
    cells,
    key: canonicalClueKey(cells),
    ends: (values.includes(1) ? 1 : 0) + (values.includes(N) ? 1 : 0),
    gapCount: gaps.length,
    minGap: Math.min(...blanks),
    allAmbiguous: gaps.length > 0 && gaps.every((g) => g.valid >= 2),
    consecutive: values.some((v, i) => i > 0 && v - values[i - 1] === 1),
    pattern: `${cells.length}:${gapPattern(blanks)}`,
  }
}

/**
 * Sample the new puzzles group by group.
 * @param {object[]} keepers described kept puzzles (they claim classes and pattern slots first)
 * @param {{ seed: number, maxAttempts?: number, onGroup?: Function, groups?: object[] }} options
 */
export function sampleNewPuzzles(
  keepers,
  index,
  { seed, maxAttempts = 400000, onGroup, groups = GROUPS }
) {
  const rng = makeRng(seed)
  const usedClasses = new Set(keepers.map((e) => e.key))
  const patternCounts = new Map()
  for (const e of keepers) patternCounts.set(e.pattern, (patternCounts.get(e.pattern) ?? 0) + 1)

  return groups.map((group) => {
    const parts = group.k + 1 - group.ends
    const lo = MIN_BOUND[group.min]
    const picks = []
    let attempts = 0
    let unique = 0
    while (picks.length < group.count && attempts < maxAttempts) {
      attempts++
      const blanks = randomComposition(rng, N - group.k, parts, lo)
      if (!blanks) break
      if (!minOk(group.min, Math.min(...blanks))) continue
      // One end clue: put it at value 1 or at value N (the same class either way).
      const clueAtStart = group.ends === 2 || (group.ends === 1 && rng() < 0.5)
      const clueAtEnd = group.ends === 2 || (group.ends === 1 && !clueAtStart)
      const values = valuesFromGaps(group.k, blanks, clueAtStart, clueAtEnd)

      const solution = Math.floor(rng() * index.count)
      const cells = values.map((v) => [index.flat[solution * N + v - 1], v])
      if (index.countSolutions(cells) !== 1) continue
      unique++

      const e = describePuzzle(cells, (v) => index.flat[solution * N + v - 1])
      if (!e.allAmbiguous || e.consecutive || e.longOuterGap) continue
      if (e.ends !== group.ends || !minOk(group.min, e.minGap) || e.gapCount !== parts) continue
      if (usedClasses.has(e.key)) continue
      if ((patternCounts.get(e.pattern) ?? 0) >= PATTERN_CAP) continue

      usedClasses.add(e.key)
      patternCounts.set(e.pattern, (patternCounts.get(e.pattern) ?? 0) + 1)
      picks.push(e)
    }
    const result = { ...group, picks, attempts, unique }
    onGroup?.(result)
    return result
  })
}

// ── Ledger text ─────────────────────────────────────────────────────────────

const clueText = (clues) => `[${clues.map(([r, c, v]) => `[${r}, ${c}, ${v}]`).join(', ')}]`

/**
 * Order for the new tier, so the daily Hard puzzle stays put where it can. `current` is the old tier in
 * order, with `keep` true for the puzzles that stay. Kept puzzles keep their old index; each vacated index
 * takes the next new puzzle; any new puzzles left over are appended at the end.
 * @returns {number[][]} clue lists
 */
export function inPlaceOrder(current, added) {
  const queue = [...added]
  const out = current.map((e) => (e.allAmbiguous ? e.clues : queue.shift().clues))
  return [...out, ...queue.map((e) => e.clues)]
}

/** The `hard: [...]` tier text (unlabelled; labelLedgerText adds ambGaps / ambCells). */
export function buildHardBlock(clueSets, seed) {
  const lines = [
    '  hard: [',
    `    // Refreshed with tools/honeycombs/generateHoneycombsHard.mjs (seed ${seed}); kept puzzles keep their old slots.`,
    '    // Unique solution, every gap ambiguous; one puzzle per symmetry class.',
    ...clueSets.map((clues) => `    { size: 'large', clues: ${clueText(clues)} },`),
    '  ],',
  ]
  return lines.join('\n')
}

const HARD_TIER = /\n {2}hard: \[[\s\S]*?\n {2}\],?\n/

/** Replace the `hard` tier in puzzles.js text (LF line endings). */
export function replaceHardTier(text, block) {
  if (!HARD_TIER.test(text)) throw new Error('Could not find the hard tier in puzzles.js')
  return text.replace(HARD_TIER, `\n${block}\n`)
}

/** Clue lists of the puzzles currently in the `hard` tier. */
export function readHardClues(text) {
  const match = text.match(HARD_TIER)
  if (!match) throw new Error('Could not find the hard tier in puzzles.js')
  return [...match[0].matchAll(/clues: (\[\[.*?\]\])/g)].map((m) => JSON.parse(m[1]))
}

export const describeClues = (clues) =>
  describePuzzle(clues.map(([r, c, v]) => [cellOfClue(r, c), v]).sort((a, b) => a[1] - b[1]))

// ── Reporting ───────────────────────────────────────────────────────────────

function tally(entries, keyOf) {
  const out = new Map()
  for (const e of entries) out.set(keyOf(e), (out.get(keyOf(e)) ?? 0) + 1)
  return [...out].sort((a, b) => String(a[0]).localeCompare(String(b[0])))
}

export function summarize(label, entries) {
  const minClass = (e) => (e.minGap >= 3 ? '3+' : String(e.minGap))
  const lines = [`${label} (${entries.length} puzzles)`]
  for (const k of [4, 5]) {
    const of = entries.filter((e) => e.k === k)
    lines.push(
      `  ${k} clues: ${of.length}; ` +
        `shortest gap 1:2:3+ = ${['1', '2', '3+'].map((c) => of.filter((e) => minClass(e) === c).length).join(':')}; ` +
        `gap counts ${tally(of, (e) => e.gapCount)
          .map(([g, n]) => `${g}→${n}`)
          .join(', ')}; ends ${tally(of, (e) => e.ends)
          .map(([g, n]) => `${g}→${n}`)
          .join(', ')}`
    )
  }
  const both = entries.filter((e) => e.ends === 2).length
  lines.push(`  clues on both 1 and 19: ${both} (${((100 * both) / entries.length).toFixed(1)}%)`)
  const outer = entries.filter((e) => e.longOuterGap).length
  lines.push(`  with a gap of ${OUTER_GAP_MIN_BLANKS}+ filled entirely on the outer ring: ${outer}`)
  return lines.join('\n')
}

async function main() {
  const args = process.argv.slice(2)
  const write = args.includes('--write')
  const seedArg = args.indexOf('--seed')
  const seed = seedArg >= 0 ? Number(args[seedArg + 1]) : DEFAULT_SEED
  if (!Number.isInteger(seed)) throw new Error('--seed needs an integer')

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
  const ledger = path.join(root, 'puzzlegames', 'honeycombs', 'puzzles.js')
  const raw = fs.readFileSync(ledger, 'utf8')
  const crlf = raw.includes('\r\n')
  const text = raw.replace(/\r\n/g, '\n')

  const current = readHardClues(text).map(describeClues)
  const keepers = current.filter((e) => e.allAmbiguous)
  console.log(summarize(`Hard tier now`, current))
  console.log(summarize(`Kept (every gap ambiguous)`, keepers))
  console.log(`Dropping ${current.length - keepers.length} puzzles with an unambiguous gap.\n`)

  const t0 = Date.now()
  const index = buildSolutionIndex()
  console.log(`${index.count} Large solutions indexed (${((Date.now() - t0) / 1000).toFixed(0)}s)`)

  const groups = sampleNewPuzzles(keepers, index, {
    seed,
    onGroup: (g) =>
      console.log(
        `${g.id}: ${g.picks.length}/${g.count} (${g.attempts} attempts, ${g.unique} unique)`
      ),
  })
  const added = groups.flatMap((g) => g.picks)
  const short = groups.filter((g) => g.picks.length < g.count)
  console.log('')
  console.log(summarize('New puzzles', added))
  console.log(summarize('Final tier', [...keepers, ...added]))

  if (short.length) {
    console.log(
      `\nShortfall: ${short.map((g) => `${g.id} ${g.picks.length}/${g.count}`).join(', ')}`
    )
    if (write) throw new Error('Not writing: a group is short.')
    return
  }
  if (!write) {
    console.log('\nDry run: puzzles.js not changed (use --write).')
    return
  }

  const backup = path.join(os.tmpdir(), `honeycombs-puzzles.before-hard-refresh.${Date.now()}.js`)
  fs.writeFileSync(backup, raw)
  console.log(`\nBacked up the old puzzles.js to ${backup}`)

  const ordered = inPlaceOrder(current, added)
  const next = labelLedgerText(replaceHardTier(text, buildHardBlock(ordered, seed))).text
  fs.writeFileSync(ledger, crlf ? next.replace(/\n/g, '\r\n') : next)
  console.log(`Wrote the hard tier (${ordered.length} puzzles) to puzzles.js`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
