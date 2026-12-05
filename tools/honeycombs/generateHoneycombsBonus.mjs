/**
 * Build the Honeycombs Bonus playtest tier (106 Large puzzles, 3 clues each, unique solution, every gap
 * ambiguous). Groups, in tier order (see GROUPS below and bonusPool.mjs for the selection rules):
 *   10  2-gap puzzles: middle clue at most 2 per value, folded under reversal
 *   56  3-gap puzzles: gap pattern at most 2 per pattern, folded under reversal
 *   40  4-gap puzzles: shortest gap 3 (up to 3 with shortest gap 4); pattern at most 3
 *       (only 19 folded patterns exist here, so a cap of 2 would stop at 38)
 * (No 3-gap puzzles with only 2 clues exist on the Large board: the exhaustive search finds none unique.)
 * Across all groups: one puzzle per symmetry class, and fewer than 1/3 of puzzles may have a gap filled
 * entirely on the 12-cell outer ring.
 *
 *   node tools/honeycombs/generateHoneycombsBonus.mjs                 # dry run: groups, shortfalls, picks
 *   node tools/honeycombs/generateHoneycombsBonus.mjs --write         # replace the `bonus` tier in puzzles.js
 *   node tools/honeycombs/generateHoneycombsBonus.mjs --seed 123      # different random sample
 *
 * Takes about a minute (it enumerates every Large solution). Same seed => same puzzles.
 * --write refuses to run if any group comes up short.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { labelLedgerText } from './ambiguousGaps.mjs'
import { enumerateAmbiguousClueSets, selectByGroups } from './bonusPool.mjs'

export const DEFAULT_SEED = 20261204

export const GROUPS = [
  {
    id: 'two-gap',
    label: '2 gaps (3 clues): middle clue at most 2 per value, folded under reversal',
    count: 10,
    match: (e) => e.k === 3 && e.gapCount === 2,
    cap: { middle: 2 },
  },
  {
    id: 'three-gap',
    label: '3 gaps (3 clues): gap pattern at most 2 per pattern, folded under reversal',
    count: 56,
    match: (e) => e.k === 3 && e.gapCount === 3,
    cap: { pattern: 2 },
  },
  {
    id: 'four-gap',
    label: '4 gaps (3 clues): shortest gap 3, up to 3 with shortest gap 4; pattern at most 3',
    count: 40,
    match: (e) => e.k === 3 && e.gapCount === 4 && e.minGap >= 3,
    cap: { pattern: 3, minFour: 3 },
  },
]

/** Tier size = sum of the group counts. */
export const TOTAL = GROUPS.reduce((sum, g) => sum + g.count, 0)
/** Fewer than 1/3 of the tier may have a gap filled entirely on the outer ring. */
export const OUTER_BUDGET = Math.ceil(TOTAL / 3) - 1

const clueText = (clues) => `[${clues.map(([r, c, v]) => `[${r}, ${c}, ${v}]`).join(', ')}]`

/** The `bonus: [...]` tier text (unlabelled; labelLedgerText adds ambGaps / ambCells). */
export function buildBonusBlock(groups, seed) {
  const lines = [
    '  bonus: [',
    `    // Playtest set (seed ${seed}) from tools/honeycombs/generateHoneycombsBonus.mjs — not served daily.`,
    '    // Unique solution, every gap ambiguous; one puzzle per symmetry class.',
  ]
  for (const { label, picks } of groups) {
    lines.push(`    // ${label}`)
    for (const entry of picks) {
      lines.push(`    { size: 'large', clues: ${clueText(entry.clues)} },`)
    }
  }
  lines.push('  ],')
  return lines.join('\n')
}

/** Replace (or append) the `bonus` tier in puzzles.js text. */
export function replaceBonusTier(text, block) {
  const withoutBonus = text.replace(/\n {2}bonus: \[[\s\S]*?\n {2}\],?\n/, '\n')
  if (!/\n\}\s*$/.test(withoutBonus)) throw new Error('Unexpected puzzles.js ending')
  return withoutBonus.replace(/\n*\n\}\s*$/, `\n\n${block}\n}\n`)
}

async function main() {
  const args = process.argv.slice(2)
  const write = args.includes('--write')
  const seedArg = args.indexOf('--seed')
  const seed = seedArg >= 0 ? Number(args[seedArg + 1]) : DEFAULT_SEED
  if (!Number.isInteger(seed)) throw new Error('--seed needs an integer')

  const t0 = Date.now()
  const three = enumerateAmbiguousClueSets(3)
  const entries = three.entries
  const seconds = ((Date.now() - t0) / 1000).toFixed(0)
  console.log(
    `3 clues: ${three.uniqueCount} unique, ${three.entries.length} with every gap ambiguous (${seconds}s)`
  )

  for (const group of GROUPS) {
    const members = entries.filter(group.match)
    const classes = new Set(members.map((e) => e.key)).size
    console.log(`${group.id}: ${members.length} puzzles in ${classes} symmetry classes`)
  }

  const groups = selectByGroups(entries, GROUPS, { seed, outerBudget: OUTER_BUDGET })
  const short = groups.filter((g) => g.picks.length < g.count)
  const outerCount = groups.reduce((n, g) => n + g.picks.filter((e) => e.outerGap).length, 0)
  const total = groups.reduce((n, g) => n + g.picks.length, 0)

  console.log('')
  for (const g of groups) {
    const patterns = new Set(g.picks.map((e) => e.pattern)).size
    const outer = g.picks.filter((e) => e.outerGap).length
    console.log(
      `${g.id}: picked ${g.picks.length} of ${g.count}; ${patterns} distinct patterns; ${outer} with an outer-ring gap`
    )
  }
  console.log(
    `total ${total}; puzzles with an outer-ring gap ${outerCount} (limit ${OUTER_BUDGET})`
  )
  for (const g of groups) {
    console.log(`\n${g.label}`)
    for (const entry of g.picks) console.log(`  ${clueText(entry.clues)}`)
  }

  if (short.length) {
    console.log(
      `\nShortfall: ${short.map((g) => `${g.id} ${g.picks.length}/${g.count}`).join(', ')}`
    )
    if (write) throw new Error('Not writing: a group is short. Adjust the caps in GROUPS.')
    return
  }
  if (!write) {
    console.log('\nDry run: puzzles.js not changed (use --write).')
    return
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
  const ledger = path.join(root, 'puzzlegames', 'honeycombs', 'puzzles.js')
  const raw = fs.readFileSync(ledger, 'utf8')
  const crlf = raw.includes('\r\n')
  const next = labelLedgerText(
    replaceBonusTier(raw.replace(/\r\n/g, '\n'), buildBonusBlock(groups, seed))
  ).text
  fs.writeFileSync(ledger, crlf ? next.replace(/\n/g, '\r\n') : next)
  console.log(`\nWrote the bonus tier (${total} puzzles) to puzzles.js`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
