/**
 * Exhaustive pools of Large Honeycombs puzzles with unique solutions and every gap ambiguous (see
 * ambiguousGaps.mjs), plus the group-by-group selection used to build the Bonus tier.
 *
 * Why exhaustive is cheap: walk every full solution once, and for every clue set of size k count how many
 * solutions contain it. Clue sets with exactly one solution are the unique puzzles; only those need the
 * ambiguity test.
 *
 * Features recorded per puzzle (all invariant under the symmetries below, so they are per-class facts):
 *   gapCount  — number of gaps
 *   minGap    — shortest gap, in blank cells
 *   pattern   — gap lengths in value order, folded under reversal (4-3-5-4 and 4-5-3-4 are the same pattern)
 *   middle    — for 3-clue puzzles, the middle clue value, folded under reversal (7 and 13 are the same)
 *   outerGap  — true if some gap's solution fill lies entirely on the outer ring of the board
 *
 * Symmetry: the Large board is a full hexagon, so its 12 rotations/reflections map puzzles to puzzles that
 * look different but play identically; the game also shows each puzzle value-reversed (v -> n+1-v). A puzzle's
 * CLASS is everything reachable that way (up to 24 variants). Selection takes at most one puzzle per class.
 */

import { board, describeGaps } from './ambiguousGaps.mjs'

const SIZE = 'large'
const LARGE = board(SIZE)
const N = LARGE.n

/** Outer ring = cells with fewer than 6 neighbours: 12 of the 19 cells. */
export const OUTER_RING = LARGE.adj.map((nbrs) => nbrs.length < 6)

// ── Symmetry ────────────────────────────────────────────────────────────────

let symmetryCache = null

/** The 12 cell permutations of the Large board (6 rotations x optional reflection). Verified automorphisms. */
export function largeSymmetries() {
  if (symmetryCache) return symmetryCache
  const B = LARGE
  const axial = (cell) => {
    const z = cell.row - 2
    return { q: (cell.x - 5 - z) / 2, z }
  }
  const index = new Map(
    B.cells.map((cell, i) => {
      const { q, z } = axial(cell)
      return [`${q},${z}`, i]
    })
  )
  const toCube = (cell) => {
    const { q, z } = axial(cell)
    return [q, -q - z, z]
  }
  const rotate = ([x, y, z]) => [-z, -x, -y]
  const reflect = ([x, y, z]) => [x, z, y]
  const perms = []
  for (const mirrored of [false, true]) {
    for (let k = 0; k < 6; k++) {
      perms.push(
        B.cells.map((cell) => {
          let p = toCube(cell)
          if (mirrored) p = reflect(p)
          for (let i = 0; i < k; i++) p = rotate(p)
          const j = index.get(`${p[0]},${p[2]}`)
          if (j === undefined) throw new Error('Symmetry maps a cell off the board')
          return j
        })
      )
    }
  }
  for (const perm of perms) {
    if (new Set(perm).size !== N) throw new Error('Symmetry is not a bijection')
    for (let a = 0; a < N; a++) {
      for (const nb of B.adj[a]) {
        if (!B.adj[perm[a]].includes(perm[nb])) {
          throw new Error('Symmetry does not preserve adjacency')
        }
      }
    }
    if (perm.some((cell, i) => OUTER_RING[cell] !== OUTER_RING[i])) {
      throw new Error('Symmetry does not preserve the outer ring')
    }
  }
  if (new Set(perms.map((p) => p.join(','))).size !== 12) {
    throw new Error('Symmetries are not distinct')
  }
  symmetryCache = perms
  return perms
}

/** All variants (<= 24) of a clue set under board symmetry and value reversal. clues: [cellIndex, value][] */
export function symmetryVariants(clues) {
  const out = []
  for (const perm of largeSymmetries()) {
    for (const reversed of [false, true]) {
      out.push(
        clues
          .map(([cell, value]) => [perm[cell], reversed ? N + 1 - value : value])
          .sort((a, b) => a[0] - b[0])
      )
    }
  }
  return out
}

const variantKey = (variant) => variant.map(([cell, value]) => cell * 32 + value).join(',')

/** Same string for every member of a puzzle's class. */
export function canonicalClueKey(clues) {
  let best = null
  for (const variant of symmetryVariants(clues)) {
    const key = variantKey(variant)
    if (best === null || key < best) best = key
  }
  return best
}

// ── Features ────────────────────────────────────────────────────────────────

/** Gap lengths in value order, folded under reversal (the same for a puzzle and its value-reversal). */
export function gapPattern(blanks) {
  const forward = blanks.join('-')
  const backward = [...blanks].reverse().join('-')
  return forward < backward ? forward : backward
}

/** Middle clue value folded under reversal: m and N+1-m are the same puzzle. */
export function foldedValue(value) {
  return Math.min(value, N + 1 - value)
}

// ── Exhaustive enumeration ──────────────────────────────────────────────────

export function enumerateSolutions() {
  const solutions = []
  const cur = []
  const used = new Uint8Array(N)
  const dfs = () => {
    if (cur.length === N) {
      solutions.push(Uint8Array.from(cur))
      return
    }
    const pool = cur.length ? LARGE.adj[cur[cur.length - 1]] : [...Array(N).keys()]
    for (const c of pool) {
      if (used[c]) continue
      used[c] = 1
      cur.push(c)
      dfs()
      cur.pop()
      used[c] = 0
    }
  }
  dfs()
  return solutions
}

/** All increasing k-tuples of values 1..N. */
function valueTuples(k) {
  const out = []
  const rec = (start, acc) => {
    if (acc.length === k) {
      out.push([...acc])
      return
    }
    for (let v = start; v <= N; v++) rec(v + 1, [...acc, v])
  }
  rec(1, [])
  return out
}

export function poolName(k, gapCount, minGap) {
  return `k${k}-gaps${gapCount}` + (gapCount === 4 ? `-min${minGap}` : '')
}

/**
 * Every unique Large puzzle with k clues (k = 2 or 3) whose gaps are ALL ambiguous.
 * @returns {{ solutionCount: number, uniqueCount: number, entries: object[] }}
 *   Each entry: { k, clues, cells, key, gapCount, minGap, pattern, middle, outerGap, pool }
 *   `clues` are [row, col, value]; `cells` are [cellIndex, value] sorted by value.
 */
export function enumerateAmbiguousClueSets(k, { onProgress } = {}) {
  const solutions = enumerateSolutions()
  const tuples = valueTuples(k)
  const span = N ** k
  const keys = tuples.length * span

  // count saturates at 2: 0 = no solution, 1 = unique, 2 = several. who[key] = the solution when unique.
  const count = new Uint8Array(keys)
  const who = new Int32Array(keys)
  solutions.forEach((sol, si) => {
    for (let t = 0; t < tuples.length; t++) {
      let code = 0
      for (const v of tuples[t]) code = code * N + sol[v - 1]
      const key = t * span + code
      if (count[key] === 0) {
        count[key] = 1
        who[key] = si
      } else if (count[key] === 1) {
        count[key] = 2
      }
    }
  })

  let uniqueCount = 0
  const entries = []
  for (let key = 0; key < keys; key++) {
    if (count[key] !== 1) continue
    uniqueCount++
    const sol = solutions[who[key]]
    const values = tuples[Math.floor(key / span)]
    const cells = values.map((value) => [sol[value - 1], value])
    const clues = cells.map(([cell, value]) => [
      LARGE.cells[cell].row,
      LARGE.cells[cell].col,
      value,
    ])
    const gaps = describeGaps({ size: SIZE, clues })
    if (gaps.length === 0 || !gaps.every((g) => g.valid >= 2)) continue

    const blanks = gaps.map((g) => g.blanks)
    // A gap's solution fill is the values strictly between its two ends (from+1 … to-1).
    const outerGap = gaps.some((g) => {
      for (let v = g.from + 1; v <= g.to - 1; v++) if (!OUTER_RING[sol[v - 1]]) return false
      return true
    })
    const minGap = Math.min(...blanks)
    entries.push({
      k,
      clues,
      cells,
      key: canonicalClueKey(cells),
      gapCount: gaps.length,
      minGap,
      pattern: gapPattern(blanks),
      middle: k === 3 ? foldedValue(values[1]) : null,
      outerGap,
      pool: poolName(k, gaps.length, minGap),
    })
    if (onProgress && uniqueCount % 20000 === 0) onProgress(uniqueCount)
  }
  return { solutionCount: solutions.length, uniqueCount, entries }
}

// ── Selection ───────────────────────────────────────────────────────────────

/** Small deterministic PRNG (mulberry32). */
export function makeRng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle(list, rng) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Choose puzzles group by group, in order.
 *
 * Constraints (all enforced while choosing):
 *   - one puzzle per symmetry class, across all groups;
 *   - cap.pattern: at most this many puzzles per gap pattern within the group;
 *   - cap.middle: at most this many puzzles per folded middle clue within the group;
 *   - cap.minFour: at most this many puzzles with shortest gap 4 within the group;
 *   - outer ring: at most `outerBudget` puzzles overall have a gap filled entirely on the outer ring.
 *     Candidates without an outer-ring gap are tried first, so outer-ring puzzles only fill what remains.
 *
 * @param {object[]} entries from enumerateAmbiguousClueSets (all clue counts together)
 * @param {{ id: string, label: string, count: number, match: (e: object) => boolean, cap?: object }[]} groups
 * @param {{ seed: number, outerBudget: number }} options
 * @returns {{ id: string, label: string, count: number, picks: object[] }[]}
 */
export function selectByGroups(entries, groups, { seed, outerBudget }) {
  const rng = makeRng(seed)
  const usedClasses = new Set()
  let outerUsed = 0
  return groups.map((group) => {
    const pool = shuffle(entries.filter(group.match), rng)
    const ordered = [...pool.filter((e) => !e.outerGap), ...pool.filter((e) => e.outerGap)]
    const cap = group.cap ?? {}
    const patterns = new Map()
    const middles = new Map()
    let minFour = 0
    const picks = []
    for (const e of ordered) {
      if (picks.length >= group.count) break
      if (usedClasses.has(e.key)) continue
      if (cap.pattern && (patterns.get(e.pattern) ?? 0) >= cap.pattern) continue
      if (cap.middle && e.middle !== null && (middles.get(e.middle) ?? 0) >= cap.middle) continue
      if (cap.minFour !== undefined && e.minGap === 4 && minFour >= cap.minFour) continue
      if (e.outerGap && outerUsed >= outerBudget) continue

      usedClasses.add(e.key)
      patterns.set(e.pattern, (patterns.get(e.pattern) ?? 0) + 1)
      if (e.middle !== null) middles.set(e.middle, (middles.get(e.middle) ?? 0) + 1)
      if (e.minGap === 4) minFour++
      if (e.outerGap) outerUsed++
      picks.push(e)
    }
    return { id: group.id, label: group.label, count: group.count, picks }
  })
}
