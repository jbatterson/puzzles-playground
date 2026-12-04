/**
 * Count every distinct ordered placement sequence for each Scurry puzzle.
 *
 * Dry run:
 *   npm run annotate:scurry-solutions
 *
 * Rewrite puzzles.js with `solns` and connected-solution `conn` fields, plus `solution`
 * and `score` on every puzzle. Bonus lists every solution; other tiers list the single
 * lowest-scoring connected solution (or lowest-scoring solution when none is connected):
 *   npm run annotate:scurry-solutions -- --write
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  countConnectedPuzzleSolutions,
  countPuzzleSolutions,
} from '../puzzlegames/scurry/scurrySolver.ts'
import puzzleData from '../puzzlegames/scurry/puzzles.js'
import { SCURRY_LEDGER_TIERS, formatScurryLedger } from './scurry/scurryLedgerFormat.mjs'
import { bonusLedgerFields, lowestScoringSolutionFields } from './scurry/scoreBonusPushes.mjs'

const TIERS = SCURRY_LEDGER_TIERS
const repoRoot = path.resolve(import.meta.dirname, '..')
const puzzlesPath = path.join(repoRoot, 'puzzlegames', 'scurry', 'puzzles.js')
const shouldWrite = process.argv.includes('--write')

function median(sorted) {
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

const startedAt = performance.now()
const annotated = {}
let totalPuzzles = 0

for (const tier of TIERS) {
  const puzzles = puzzleData[tier]
  annotated[tier] = puzzles.map((puzzle, index) => {
    if (puzzle.targets.length !== puzzle.prePlaced.length + puzzle.maxBugs) {
      throw new Error(
        `${tier}[${index}] target count must equal prePlaced + maxBugs before solution counting`
      )
    }

    const solns = countPuzzleSolutions(puzzle)
    const conn = countConnectedPuzzleSolutions(puzzle)
    if (!Number.isSafeInteger(solns) || solns < 1) {
      throw new Error(`${tier}[${index}] has invalid solution count ${solns}`)
    }
    if (!Number.isSafeInteger(conn) || conn < 0 || conn > solns) {
      throw new Error(`${tier}[${index}] has invalid connected solution count ${conn}`)
    }
    if (puzzle.prePlaced.length === 0 && conn !== 0) {
      throw new Error(`${tier}[${index}] has no starting bug but connected count is ${conn}`)
    }
    totalPuzzles += 1
    const annotatedPuzzle = { ...puzzle, solns, conn }
    Object.assign(
      annotatedPuzzle,
      tier === 'bonus'
        ? bonusLedgerFields(annotatedPuzzle)
        : lowestScoringSolutionFields(annotatedPuzzle)
    )
    return annotatedPuzzle
  })
}

for (const tier of TIERS) {
  const counts = annotated[tier].map((puzzle) => puzzle.solns).sort((a, b) => a - b)
  const connectedCounts = annotated[tier].map((puzzle) => puzzle.conn).sort((a, b) => a - b)
  const sum = counts.reduce((total, count) => total + count, 0)
  const connectedSum = connectedCounts.reduce((total, count) => total + count, 0)
  console.log(
    `${tier.padEnd(8)} ${String(counts.length).padStart(3)} puzzles  ` +
      `min=${counts[0]}  median=${median(counts)}  max=${counts.at(-1)}  ` +
      `mean=${(sum / counts.length).toFixed(2)}  |  ` +
      `conn min=${connectedCounts[0]}  median=${median(connectedCounts)}  ` +
      `max=${connectedCounts.at(-1)}  mean=${(connectedSum / connectedCounts.length).toFixed(2)}`
  )
}

console.log(`Counted ${totalPuzzles} puzzles in ${(performance.now() - startedAt).toFixed(0)} ms.`)

if (shouldWrite) {
  fs.writeFileSync(puzzlesPath, formatScurryLedger(annotated), 'utf8')
  console.log(`Wrote ${path.relative(repoRoot, puzzlesPath)}.`)
} else {
  console.log('Dry run only. Pass --write to update solns, conn, solution, and score fields.')
}
