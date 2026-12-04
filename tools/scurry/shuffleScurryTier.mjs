/**
 * Randomize the order of one Scurry tier. The shuffle is a Fisher-Yates pass driven by
 * mulberry32, so the same tier and the same --seed always come out in the same order.
 *
 * Dry run:
 *   node tools/scurry/shuffleScurryTier.mjs hard --seed=scurry-hard-2026-12-04
 *
 * Rewrite the tier:
 *   node tools/scurry/shuffleScurryTier.mjs hard --seed=scurry-hard-2026-12-04 --write
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hashStr, mulberry32 } from '../../shared-contracts/prng.js'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import { SCURRY_LEDGER_TIERS, formatScurryLedger } from './scurryLedgerFormat.mjs'

/** Fisher-Yates shuffle. `rng` returns floats in [0, 1). The input array is not changed. */
export function shuffleWith(items, rng) {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

/** Shuffle `items` with the mulberry32 generator seeded by `seed`. */
export function shuffleWithSeed(items, seed) {
  return shuffleWith(items, mulberry32(hashStr(String(seed))))
}

function writeLedger(data) {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..')
  const puzzlesPath = path.join(repoRoot, 'puzzlegames', 'scurry', 'puzzles.js')
  const tempPath = `${puzzlesPath}.tmp`
  fs.writeFileSync(tempPath, formatScurryLedger(data), 'utf8')
  try {
    fs.renameSync(tempPath, puzzlesPath)
  } finally {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath)
  }
}

function runCli() {
  const tier = process.argv.find((arg) => SCURRY_LEDGER_TIERS.includes(arg))
  const seedArg = process.argv.find((arg) => arg.startsWith('--seed='))
  if (!tier || !seedArg) {
    console.error('Usage: node tools/scurry/shuffleScurryTier.mjs <tier> --seed=<seed> [--write]')
    process.exitCode = 1
    return
  }
  const puzzles = puzzleData[tier] || []
  const shuffled = shuffleWithSeed(puzzles, seedArg.slice('--seed='.length))
  const moved = shuffled.filter((puzzle, index) => puzzle !== puzzles[index]).length
  console.error(`${tier}: ${puzzles.length} puzzles, ${moved} change position.`)
  if (process.argv.includes('--write')) {
    writeLedger({ ...puzzleData, [tier]: shuffled })
    console.error(`Rewrote the Scurry ${tier} tier in shuffled order.`)
  } else {
    console.error('Dry run only. Pass --write to update puzzles.js.')
  }
}

const isMain =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
if (isMain) runCli()
