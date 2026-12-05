/**
 * Detect Honeycombs pool collisions under path reversal (clue complement).
 *
 * Complement: for board size with n cells (path 1…n), each clue value v at (r,c)
 * becomes (n + 1 - v) at the same cell — same geometry as `honeycombCellCount` in
 * puzzlegames/honeycombs/honeycombsGeometry.ts (keep CELL_COUNTS in sync with GRID_DEFS).
 *
 * Run from repo root:
 *   node tools/honeycombs/checkComplementCollisions.mjs
 *   npm run check:honeycombs-complement
 *
 * Exit 1 if complement(P) matches any *other* authored puzzle's clues, or if two pool
 * entries have identical size + clues (exact duplicate).
 * Pass --fail-on-self to also exit 1 when complement(P) equals P (self-complement).
 */

import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Must match sums in honeycombsGeometry.GRID_DEFS rows. */
const CELL_COUNTS = { small: 10, medium: 14, large: 19 }

const TIERS = ['tutorial', 'easy', 'medium', 'hard', 'bonus']

const repoRoot = path.resolve(import.meta.dirname, '../..')
const puzzlesUrl = pathToFileURL(path.join(repoRoot, 'puzzlegames/honeycombs/puzzles.js'))

function honeycombCellCount(size) {
  return CELL_COUNTS[size] ?? 19
}

function sortClues(clues) {
  return [...clues].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
}

function fingerprint(puzzle) {
  if (!puzzle?.size || !Array.isArray(puzzle.clues)) return null
  const clues = sortClues(puzzle.clues)
  return `${puzzle.size}|${JSON.stringify(clues)}`
}

function complementPuzzle(puzzle) {
  const n = honeycombCellCount(puzzle.size)
  const clues = puzzle.clues.map(([r, c, v]) => [r, c, n + 1 - v])
  return { size: puzzle.size, clues }
}

function locKey(loc) {
  return `${loc.tier}#${loc.indexInTier}`
}

function sameLoc(a, b) {
  return a.tier === b.tier && a.indexInTier === b.indexInTier
}

/** Canonical undirected edge for deduping P↔Q symmetric reports. */
function pairDedupKey(locP, locQ) {
  const a = locKey(locP)
  const b = locKey(locQ)
  return a < b ? `${a}__${b}` : `${b}__${a}`
}

async function main() {
  const failOnSelf = process.argv.includes('--fail-on-self')
  const mod = await import(puzzlesUrl.href)
  const data = mod.default

  /** @type {Map<string, { tier: string, indexInTier: number }[]>} */
  const authorFpToLocs = new Map()

  for (const tier of TIERS) {
    const list = data[tier]
    if (!Array.isArray(list)) continue
    list.forEach((puzzle, indexInTier) => {
      const fp = fingerprint(puzzle)
      if (!fp) return
      if (!authorFpToLocs.has(fp)) authorFpToLocs.set(fp, [])
      authorFpToLocs.get(fp).push({ tier, indexInTier })
    })
  }

  const pairSeen = new Set()
  const collisionRows = []
  const selfComplements = []
  const duplicateRows = []

  for (const tier of TIERS) {
    const list = data[tier]
    if (!Array.isArray(list)) continue
    list.forEach((puzzle, indexInTier) => {
      const locP = { tier, indexInTier }
      const cfp = fingerprint(complementPuzzle(puzzle))
      if (!cfp) return
      const fpP = fingerprint(puzzle)
      if (cfp === fpP) selfComplements.push(locKey(locP))

      const matches = authorFpToLocs.get(cfp) ?? []
      const others = matches.filter((m) => !sameLoc(m, locP))
      for (const locQ of others) {
        const pk = pairDedupKey(locP, locQ)
        if (pairSeen.has(pk)) continue
        pairSeen.add(pk)
        collisionRows.push(`${locKey(locP)}  ->  same authored clues as  ${locKey(locQ)}`)
      }
    })
  }

  for (const [fp, locs] of authorFpToLocs) {
    if (locs.length < 2) continue
    const keys = locs.map((m) => locKey(m)).sort()
    duplicateRows.push(`  ${keys.join('  ==  ')}  (${fp.slice(0, 72)}${fp.length > 72 ? '…' : ''})`)
  }

  if (selfComplements.length > 0) {
    console.log('Self-complement (complement clues equal authored clues for same puzzle):')
    console.log(`  ${[...new Set(selfComplements)].sort().join('\n  ')}`)
    console.log('')
  }

  if (collisionRows.length > 0) {
    console.log('Complement / authored collisions (complement(P) matches another pool entry):')
    for (const row of collisionRows.sort()) console.log(`  ${row}`)
    console.log('')
  }

  if (duplicateRows.length > 0) {
    console.log('Exact duplicate puzzles (same size + clues after sorting clue triples):')
    for (const row of duplicateRows.sort()) console.log(row)
    console.log('')
  }

  let code = 0
  if (collisionRows.length > 0) {
    console.error(`Found ${collisionRows.length} complement collision pair(s).`)
    code = 1
  }
  if (duplicateRows.length > 0) {
    console.error(`Found ${duplicateRows.length} exact duplicate group(s).`)
    code = 1
  }
  if (failOnSelf && selfComplements.length > 0) {
    console.error(
      `--fail-on-self: ${[...new Set(selfComplements)].length} self-complement puzzle(s).`
    )
    code = 1
  }

  if (code === 0) {
    console.log('No complement collisions (against other authored puzzles).')
    console.log('No exact duplicate puzzles.')
    if (!failOnSelf && selfComplements.length > 0) {
      console.log('(Self-complements listed above; pass --fail-on-self to fail CI on those.)')
    }
  }

  process.exit(code)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
