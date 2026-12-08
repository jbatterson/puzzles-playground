/**
 * Fill open cells in pockets sealed by blocks/edges/targets (no ball in component).
 *
 *   node tools/rolypoly/fillTargetSealedPockets.mjs
 *   node tools/rolypoly/fillTargetSealedPockets.mjs --write
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { analyzeCanonicalSolution } from './rolyPolyBfsSolver.mjs'
import { formatRolyPolyTier, ROLY_POLY_TIER_ORDER } from './rolyPolyPuzzleLedgerFormat.mjs'

const repoRoot = path.resolve(import.meta.dirname, '..', '..')
const PUZZLES_ABS = path.join(repoRoot, 'puzzlegames/rolypoly/puzzles.js')
const WRITE = process.argv.includes('--write')

const HEADER = `/**
 * Roly Poly daily tiers + tutorial. Grid size: easy 5x5, medium 6x6, hard 7x7 (every puzzle lists size explicitly).
 *
 * Each puzzle's \`solution\` is a minimum-move path with the lowest inner \`dif\` weight, then lexicographic LRUD tie-break - tools/rolypoly/rolyPolyBfsSolver.mjs (\`analyzeCanonicalSolution\`). Refresh: npm run canonicalize:rolypoly -- --write
 * \`dif\` = inner sum times size multiplier (5->3, 6->4, 7->5) - tools/rolypoly/computeRolyPolyDif.mjs. Optional \`solns\` = distinct shortest winning paths.
 * Non-tutorial: sorted by dif within tier; easy dif &lt; 52, medium 52–108, hard dif &gt; 108.
 * Bonus: harder-than-hard (par &gt; 20); expand toward ~75.
 */
export default {
`

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]

function pocketCells(p) {
  const n = p.size
  const blocks = new Set((p.blocks || []).map(([r, c]) => `${r},${c}`))
  const targets = new Set((p.targets || []).map(([r, c]) => `${r},${c}`))
  const balls = new Set((p.balls || []).map(([r, c]) => `${r},${c}`))

  const isTraverse = (r, c) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return false
    const k = `${r},${c}`
    return !blocks.has(k) && !targets.has(k)
  }

  const seen = new Set()
  const pockets = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!isTraverse(r, c)) continue
      const start = `${r},${c}`
      if (seen.has(start)) continue
      const cells = []
      const q = [[r, c]]
      seen.add(start)
      while (q.length) {
        const [cr, cc] = q.pop()
        cells.push([cr, cc])
        for (const [dr, dc] of DIRS) {
          const nr = cr + dr
          const nc = cc + dc
          if (!isTraverse(nr, nc)) continue
          const nk = `${nr},${nc}`
          if (seen.has(nk)) continue
          seen.add(nk)
          q.push([nr, nc])
        }
      }
      const touchBall = cells.some(([rr, cc]) => balls.has(`${rr},${cc}`))
      if (!touchBall) pockets.push(cells)
    }
  }
  return pockets.flat()
}

function cellKey([r, c]) {
  return `${r},${c}`
}

function fillPockets(p) {
  const toAdd = pocketCells(p)
  if (!toAdd.length) return { puzzle: p, added: [] }
  const have = new Set((p.blocks || []).map(cellKey))
  const added = []
  for (const cell of toAdd) {
    const k = cellKey(cell)
    if (have.has(k)) continue
    have.add(k)
    added.push(cell)
  }
  if (!added.length) return { puzzle: p, added: [] }
  return {
    puzzle: { ...p, blocks: [...(p.blocks || []), ...added] },
    added,
  }
}

const data = (await import(pathToFileURL(PUZZLES_ABS).href + `?t=${Date.now()}`)).default
const tiers = {}
for (const tier of ROLY_POLY_TIER_ORDER) tiers[tier] = [...(data[tier] || [])]

const changes = []
let mismatch = 0
for (const tier of ROLY_POLY_TIER_ORDER) {
  for (let i = 0; i < tiers[tier].length; i++) {
    const before = tiers[tier][i]
    const { puzzle, added } = fillPockets(before)
    if (!added.length) continue
    const analysis = analyzeCanonicalSolution(puzzle)
    if (!analysis) {
      throw new Error(`${tier}#${i + 1} became unsolvable after fill`)
    }
    const next = {
      ...puzzle,
      par: analysis.par,
      solution: analysis.solution,
      dif: analysis.dif,
      solns: analysis.solns,
    }
    const same =
      before.par === next.par &&
      before.solution === next.solution &&
      before.dif === next.dif
    if (!same) mismatch++
    tiers[tier][i] = next
    changes.push({
      tier,
      curate: i + 1,
      added,
      blocksBefore: (before.blocks || []).length,
      blocksAfter: next.blocks.length,
      sameSolution: same,
    })
  }
}

console.log(`Filled pockets on ${changes.length} puzzles (${mismatch} needed solution refresh)`)
for (const c of changes) {
  console.log(
    `  ${c.tier}#${c.curate}: +${JSON.stringify(c.added)} blocks ${c.blocksBefore}→${c.blocksAfter}` +
      (c.sameSolution ? '' : ' (solution refreshed)')
  )
}

const all = []
for (const tier of ROLY_POLY_TIER_ORDER) {
  tiers[tier].forEach((p, i) => {
    all.push({
      tier,
      curate: i + 1,
      blocks: (p.blocks || []).length,
      size: p.size,
      par: p.par,
      dif: p.dif,
    })
  })
}
all.sort((a, b) => b.blocks - a.blocks || a.tier.localeCompare(b.tier) || a.curate - b.curate)
console.log('\nTop 5 by block count:')
for (const row of all.slice(0, 5)) {
  console.log(
    `  ${row.tier}#${row.curate}  ${row.size}x${row.size}  blocks=${row.blocks}  par=${row.par}  dif=${row.dif}`
  )
}

if (WRITE) {
  const parts = []
  for (const tier of ROLY_POLY_TIER_ORDER) {
    parts.push(formatRolyPolyTier(tier, tiers[tier]))
    parts.push('')
  }
  parts.push('}')
  fs.writeFileSync(PUZZLES_ABS, HEADER + parts.join('\n') + '\n', 'utf8')
  console.log(`\nWrote ${PUZZLES_ABS}`)
} else {
  console.log('\nDry run only. Re-run with --write to update puzzles.js')
}
