/**
 * Replace the 7 easy puzzles that allow both fill orders at par.
 * For each deleted slot, generate candidates matching balls/blocks/par (5x5, dif < 52),
 * reject both-orders-at-par and ledger dupes, keep closest dif.
 *
 *   node tools/rolypoly/replaceEasyOrderIndifferent.mjs
 *   node tools/rolypoly/replaceEasyOrderIndifferent.mjs --write
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { analyzeCanonicalSolution } from './rolyPolyBfsSolver.mjs'
import { formatRolyPolyTier, ROLY_POLY_TIER_ORDER } from './rolyPolyPuzzleLedgerFormat.mjs'
import { gridSizeOf } from './rolyPolyDifScale.mjs'

const repoRoot = path.resolve(import.meta.dirname, '..', '..')
const PUZZLES_ABS = path.join(repoRoot, 'puzzlegames/rolypoly/puzzles.js')
const WRITE = process.argv.includes('--write')
const CANDIDATES_PER_SLOT = 50
const GRID = 5
const MAX_DIF = 51

/** 1-based curate numbers to remove (both fill orders at par). */
const DELETE_CURATE = [1, 4, 9, 24, 40, 42, 49]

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

function fingerprint(p) {
  return JSON.stringify({
    sz: Number.isFinite(p.size) ? p.size : GRID,
    b: p.balls,
    t: p.targets,
    bl: p.blocks,
  })
}

function pickRandom(n, exclude) {
  const used = new Set(exclude.map(([r, c]) => r * GRID + c))
  const chosen = []
  let safety = 0
  while (chosen.length < n && safety++ < 40_000) {
    const r = Math.floor(Math.random() * GRID)
    const c = Math.floor(Math.random() * GRID)
    const key = r * GRID + c
    if (used.has(key)) continue
    used.add(key)
    chosen.push([r, c])
  }
  return chosen
}

function generateLayout(numBalls, numBlocks) {
  const balls = pickRandom(numBalls, [])
  const targets = pickRandom(numBalls, balls)
  const blocks = pickRandom(numBlocks, [...balls, ...targets])
  return { size: GRID, balls, targets, blocks }
}

function initFromPuzzle(p) {
  const balls = p.balls.map(([r, c], i) => ({ id: i, row: r, col: c, locked: false }))
  const targets = p.targets.map(([r, c]) => ({ row: r, col: c }))
  const blocks = p.blocks.map(([r, c]) => ({ row: r, col: c }))
  return { balls, targets, blocks }
}

function isBlockAt(blocks, r, c) {
  return blocks.some((b) => b.row === r && b.col === c)
}

function slide(dir, ballsIn, targets, blocks, gridSize) {
  const next = ballsIn.map((b) => ({ ...b }))
  let sorted
  if (dir === 'left') sorted = next.slice().sort((a, b) => a.col - b.col)
  if (dir === 'right') sorted = next.slice().sort((a, b) => b.col - a.col)
  if (dir === 'up') sorted = next.slice().sort((a, b) => a.row - b.row)
  if (dir === 'down') sorted = next.slice().sort((a, b) => b.row - a.row)
  let moved = false
  sorted.forEach((ball) => {
    if (ball.locked) return
    let r = ball.row
    let c = ball.col
    while (true) {
      let nr = r
      let nc = c
      if (dir === 'left') nc--
      if (dir === 'right') nc++
      if (dir === 'up') nr--
      if (dir === 'down') nr++
      if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) break
      if (isBlockAt(blocks, nr, nc)) break
      if (next.some((o) => o.id !== ball.id && o.row === nr && o.col === nc)) break
      r = nr
      c = nc
      if (targets.some((t) => t.row === r && t.col === c)) {
        ball.locked = true
        break
      }
    }
    if (r !== ball.row || c !== ball.col) moved = true
    ball.row = r
    ball.col = c
  })
  return { moved, balls: next }
}

function checkSolved(balls, targets) {
  return targets.every((t) => balls.some((b) => b.locked && b.row === t.row && b.col === t.col))
}

function stateKey(balls) {
  return [...balls]
    .sort((a, b) => a.id - b.id)
    .map((b) => `${b.row},${b.col},${b.locked ? 1 : 0}`)
    .join('|')
}

function occupiedMask(balls, targets) {
  let mask = 0
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    if (balls.some((b) => b.locked && b.row === t.row && b.col === t.col)) mask |= 1 << i
  }
  return mask
}

const DIRS = ['left', 'right', 'up', 'down']

/** Min moves for each full fill-order string among completing plays. */
function minMovesPerOrder(p) {
  const gs = gridSizeOf(p)
  const { balls: start, targets, blocks } = initFromPuzzle(p)
  const dist = new Map([[`${stateKey(start)}|`, 0]])
  const queue = [{ balls: start.map((b) => ({ ...b })), order: '', d: 0 }]
  const best = new Map()
  let head = 0
  while (head < queue.length) {
    const { balls, order, d } = queue[head++]
    if (checkSolved(balls, targets)) {
      if (!best.has(order) || best.get(order) > d) best.set(order, d)
      continue
    }
    const fromMask = occupiedMask(balls, targets)
    for (const dir of DIRS) {
      const { moved, balls: nb } = slide(dir, balls, targets, blocks, gs)
      if (!moved) continue
      const toMask = occupiedMask(nb, targets)
      let nextOrder = order
      for (let i = 0; i < targets.length; i++) {
        if (toMask & (1 << i) && !(fromMask & (1 << i))) {
          const parts = nextOrder === '' ? [] : nextOrder.split(',').map(Number)
          if (!parts.includes(i)) {
            nextOrder = nextOrder === '' ? String(i) : `${nextOrder},${i}`
          }
        }
      }
      const k = `${stateKey(nb)}|${nextOrder}`
      if (dist.has(k)) continue
      dist.set(k, d + 1)
      queue.push({ balls: nb, order: nextOrder, d: d + 1 })
    }
  }
  return best
}

function bothOrdersAtPar(p) {
  if (p.targets.length !== 2) return false
  const best = minMovesPerOrder(p)
  return best.get('0,1') === p.par && best.get('1,0') === p.par
}

function cloneTiers(data) {
  const out = {}
  for (const tier of ROLY_POLY_TIER_ORDER) out[tier] = [...(data[tier] || [])]
  return out
}

function buildSeen(tiers) {
  const seen = new Set()
  for (const tier of ROLY_POLY_TIER_ORDER) {
    for (const p of tiers[tier] || []) seen.add(fingerprint(p))
  }
  return seen
}

function writeLedger(tiers) {
  const parts = []
  for (const tier of ROLY_POLY_TIER_ORDER) {
    parts.push(formatRolyPolyTier(tier, tiers[tier] || []))
    parts.push('')
  }
  parts.push('}')
  fs.writeFileSync(PUZZLES_ABS, HEADER + parts.join('\n') + '\n', 'utf8')
}

const data = (await import(pathToFileURL(PUZZLES_ABS).href + `?t=${Date.now()}`)).default
const tiers = cloneTiers(data)

const targets = DELETE_CURATE.map((c) => {
  const p = data.easy[c - 1]
  if (!p) throw new Error(`missing easy #${c}`)
  return {
    curate: c,
    balls: p.balls.length,
    blocks: p.blocks.length,
    par: p.par,
    dif: p.dif,
    old: p,
  }
})

console.log('Replace slots (match balls/blocks/par, closest dif, reject both-orders-at-par):')
for (const t of targets) {
  console.log(
    `  #${t.curate}: ${t.balls} balls, ${t.blocks} blocks, par ${t.par}, dif ${t.dif}`
  )
}

const deleteSet = new Set(DELETE_CURATE.map((c) => c - 1))
tiers.easy = data.easy.filter((_, i) => !deleteSet.has(i))
const seen = buildSeen(tiers)
const replacements = []

for (const slot of targets) {
  const pool = []
  let attempts = 0
  const maxAttempts = 200_000
  while (pool.length < CANDIDATES_PER_SLOT && attempts < maxAttempts) {
    attempts++
    const layout = generateLayout(slot.balls, slot.blocks)
    const fp = fingerprint(layout)
    if (seen.has(fp)) continue
    const analysis = analyzeCanonicalSolution(layout)
    if (!analysis) continue
    if (analysis.par !== slot.par) continue
    if (analysis.dif > MAX_DIF) continue
    const puzzle = {
      size: GRID,
      balls: layout.balls,
      targets: layout.targets,
      blocks: layout.blocks,
      par: analysis.par,
      solution: analysis.solution,
      dif: analysis.dif,
      solns: analysis.solns,
    }
    if (bothOrdersAtPar(puzzle)) continue
    pool.push(puzzle)
    seen.add(fp) // reserve so later slots / later candidates don't collide
  }

  if (!pool.length) {
    throw new Error(
      `No qualifying candidates for #${slot.curate} (balls=${slot.balls}, blocks=${slot.blocks}, par=${slot.par}) after ${attempts} attempts`
    )
  }

  pool.sort(
    (a, b) =>
      Math.abs(a.dif - slot.dif) - Math.abs(b.dif - slot.dif) ||
      a.dif - b.dif ||
      a.solns - b.solns
  )
  const pick = pool[0]
  replacements.push({ slot, pick, poolSize: pool.length, attempts })
  console.log(
    `\n#${slot.curate} → pick dif ${pick.dif} (target ${slot.dif}, Δ${Math.abs(pick.dif - slot.dif)}) from ${pool.length} quals / ${attempts} attempts`
  )
  console.log(
    `  ${JSON.stringify({ balls: pick.balls, targets: pick.targets, blocks: pick.blocks, par: pick.par, solution: pick.solution, dif: pick.dif, solns: pick.solns })}`
  )
}

tiers.easy.push(...replacements.map((r) => r.pick))
tiers.easy.sort((a, b) => a.dif - b.dif || (a.par ?? 0) - (b.par ?? 0))

console.log(`\nEasy pool: ${data.easy.length} → ${tiers.easy.length} (sorted by dif)`)

if (WRITE) {
  writeLedger(tiers)
  console.log(`Wrote ${PUZZLES_ABS}`)
} else {
  console.log('Dry run only. Re-run with --write to update puzzles.js')
}
