/**
 * Label every Honeycombs puzzle in puzzlegames/honeycombs/puzzles.js with `ambGaps` and `ambCells`
 * (see ambiguousGaps.mjs for the definition).
 *
 *   node tools/honeycombs/labelAmbiguousGaps.mjs           # dry run: print the per-tier histograms
 *   node tools/honeycombs/labelAmbiguousGaps.mjs --write   # also rewrite puzzles.js
 */

import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gapsRejectingTrueFill, labelLedgerFile } from './ambiguousGaps.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const ledger = path.join(root, 'puzzlegames', 'honeycombs', 'puzzles.js')
const write = process.argv.includes('--write')

const { byTier, labelled, changed } = labelLedgerFile(ledger, { write })

for (const [tier, rows] of Object.entries(byTier)) {
  const counts = {}
  for (const r of rows) counts[r.ambGaps] = (counts[r.ambGaps] || 0) + 1
  console.log(`${tier} (${rows.length})`)
  for (const k of Object.keys(counts).sort((a, b) => a - b)) {
    console.log(`  ambGaps ${k}: ${counts[k]}`)
  }
  const cells = rows.map((r) => r.ambCells)
  console.log(`  ambCells min ${Math.min(...cells)}, max ${Math.max(...cells)}`)
}

// Safety net: the rule must never reject a puzzle's real solution.
const { default: puzzles } = await import(pathToFileURL(ledger).href)
let problems = 0
for (const [tier, list] of Object.entries(puzzles)) {
  list.forEach((puzzle, i) => {
    const failing = gapsRejectingTrueFill(puzzle)
    if (failing === null) {
      problems++
      console.error(`NOT UNIQUE: ${tier} #${i + 1}`)
    } else if (failing.length) {
      problems++
      console.error(`RULE REJECTS TRUE FILL: ${tier} #${i + 1} gaps ${failing.join(', ')}`)
    }
  })
}

console.log(
  `${labelled} puzzles; ${write ? (changed ? 'puzzles.js updated' : 'puzzles.js already up to date') : changed ? 'puzzles.js would change (use --write)' : 'puzzles.js up to date'}; ${problems} problem(s)`
)
process.exit(problems ? 1 : 0)
