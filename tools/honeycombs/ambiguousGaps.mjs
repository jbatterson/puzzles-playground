/**
 * Honeycombs difficulty metric: ambiguous gaps.
 *
 * A puzzle's clues split the path 1…n into GAPS of blank values:
 *   - a leading gap   (values 1 … firstClue-1)   — its start is FREE (the 1 is not given),
 *   - between gaps    (values a+1 … b-1 for consecutive clues a < b),
 *   - a trailing gap  (values lastClue+1 … n)    — its end is FREE (the n is not given).
 * Every gap can be filled in several ways that are legal walks. A fill is KEPT only if it does not strand a
 * hexagon (the ENTRANCE RULE below). A gap is AMBIGUOUS when two or more fills are kept.
 *
 *   ambGaps  = number of ambiguous gaps
 *   ambCells = number of blank cells inside those ambiguous gaps
 *
 * Entrance rule. With the clues plus one candidate fill treated as known, known values form segments of
 * consecutive values. A segment end is OPEN when the next value is unknown. Each region of still-empty cells
 * (known cells act as walls) must be usable by the path:
 *   - it touches the open ends of at least two different segments (the path can run through it), or
 *   - it touches only one segment and is a dead-end tail at the path's real start or end whose size equals that
 *     tail's length exactly (or, if that segment is the whole known path, holds both tails: size = their sum).
 * Otherwise some hexagon in the region could never be reached and left again along the path.
 *
 * Deliberately NOT considered: how fills in neighbouring gaps interact. Puzzles are unique, so a deep enough
 * analysis would call every gap unambiguous; this is a cheap, local measure of how much a player must weigh.
 *
 * The metric is symmetric under the daily complement (v → n+1−v), so it describes a puzzle either way round.
 */

import fs from 'node:fs'

/** Keep in sync with GRID_DEFS in puzzlegames/honeycombs/honeycombsGeometry.ts (a test checks this). */
export const GRIDS = {
  small: { rows: [3, 4, 3], rowOffsets: [0.5, 0, 0.5] },
  medium: { rows: [3, 4, 4, 3], rowOffsets: [0.5, 0, 0.5, 1.0] },
  large: { rows: [3, 4, 5, 4, 3], rowOffsets: [1.0, 0.5, 0, 0.5, 1.0] },
}

const boards = new Map()

/**
 * Cells in row-major order with integer positions measured in half hexagon widths, so adjacency is exact:
 * neighbours in a row are 2 apart; neighbours in adjacent rows are 1 apart.
 */
export function board(size) {
  const cached = boards.get(size)
  if (cached) return cached
  const def = GRIDS[size]
  if (!def) throw new Error(`Unknown Honeycombs size: ${size}`)
  const cells = []
  def.rows.forEach((len, row) => {
    for (let col = 0; col < len; col++) {
      cells.push({ row, col, x: def.rowOffsets[row] * 2 + col * 2 + 1 })
    }
  })
  const adj = cells.map((a, i) =>
    cells
      .map((b, j) => {
        if (i === j) return -1
        const dr = Math.abs(a.row - b.row)
        const dx = Math.abs(a.x - b.x)
        return (dr === 0 && dx === 2) || (dr === 1 && dx === 1) ? j : -1
      })
      .filter((j) => j >= 0)
  )
  const built = { cells, adj, n: cells.length }
  boards.set(size, built)
  return built
}

function cellIndex(B, row, col) {
  const i = B.cells.findIndex((c) => c.row === row && c.col === col)
  if (i < 0) throw new Error(`No cell at row ${row}, col ${col}`)
  return i
}

/** @returns {Map<number, number>} cell index -> clue value */
function clueMap(B, puzzle) {
  return new Map(puzzle.clues.map(([r, c, v]) => [cellIndex(B, r, c), v]))
}

/**
 * Entrance rule: may the path still cover every empty cell given this partial assignment?
 * @param {{adj: number[][], n: number}} B
 * @param {Map<number, number>} known cell -> value (clues plus the fill under test)
 */
export function fillIsValid(B, known) {
  const { adj, n } = B
  const cellOfVal = new Map([...known].map(([cell, val]) => [val, cell]))
  const values = [...cellOfVal.keys()].sort((a, b) => a - b)
  const segments = []
  for (const val of values) {
    const last = segments[segments.length - 1]
    if (last && last.high === val - 1) last.high = val
    else segments.push({ low: val, high: val })
  }
  const ends = []
  segments.forEach((s, si) => {
    if (s.low > 1) {
      ends.push({
        seg: si,
        cell: cellOfVal.get(s.low),
        role: si === 0 ? 'start' : 'link',
        tail: s.low - 1,
      })
    }
    if (s.high < n) {
      ends.push({
        seg: si,
        cell: cellOfVal.get(s.high),
        role: si === segments.length - 1 ? 'end' : 'link',
        tail: n - s.high,
      })
    }
  })
  const seen = new Set()
  for (let start = 0; start < n; start++) {
    if (known.has(start) || seen.has(start)) continue
    const region = new Set([start])
    seen.add(start)
    const stack = [start]
    while (stack.length) {
      const c = stack.pop()
      for (const nb of adj[c]) {
        if (!known.has(nb) && !seen.has(nb)) {
          seen.add(nb)
          region.add(nb)
          stack.push(nb)
        }
      }
    }
    const touching = ends.filter((e) => adj[e.cell].some((nb) => region.has(nb)))
    if (touching.length === 0) return false
    if (new Set(touching.map((e) => e.seg)).size >= 2) continue
    // One segment only: the region can only be a dead-end tail at the path's real start or end — or, when the
    // segment is the whole known path, one region holding both the leading and the trailing tail.
    const tails = touching.filter((e) => e.role !== 'link')
    if (tails.some((e) => region.size === e.tail)) continue
    const startEnd = tails.find((e) => e.role === 'start')
    const endEnd = tails.find((e) => e.role === 'end')
    if (startEnd && endEnd && region.size === startEnd.tail + endEnd.tail) continue
    return false
  }
  return true
}

/** All simple paths of exactly (hi - lo) edges between two clue cells; interior avoids clue cells. */
function forEachInteriorFill(B, clueCell, cellOfVal, lo, hi, visit) {
  const start = cellOfVal.get(lo)
  const end = cellOfVal.get(hi)
  const length = hi - lo
  const path = [start]
  const used = new Set([start])
  let stop = false
  const dfs = (cur) => {
    if (stop) return
    if (path.length - 1 === length) {
      if (cur === end && visit(path.slice(1, -1))) stop = true
      return
    }
    const finalStep = path.length === length
    for (const nb of B.adj[cur]) {
      if (used.has(nb)) continue
      if (finalStep ? nb !== end : clueCell.has(nb)) continue
      used.add(nb)
      path.push(nb)
      dfs(nb)
      path.pop()
      used.delete(nb)
      if (stop) return
    }
  }
  dfs(start)
}

/** Walks of `length` steps leaving a clue cell through non-clue cells; the far end is free. */
function forEachFreeEndFill(B, clueCell, from, length, visit) {
  const path = []
  const used = new Set([from])
  let stop = false
  const dfs = (cur) => {
    if (stop) return
    if (path.length === length) {
      if (visit([...path])) stop = true
      return
    }
    for (const nb of B.adj[cur]) {
      if (used.has(nb) || clueCell.has(nb)) continue
      used.add(nb)
      path.push(nb)
      dfs(nb)
      path.pop()
      used.delete(nb)
      if (stop) return
    }
  }
  dfs(from)
}

/**
 * Describe each gap of a puzzle. `valid` is capped at `cap` (default 2 — all we need is "ambiguous or not").
 * @returns {{ kind: 'start'|'between'|'end', from: number, to: number, blanks: number, valid: number }[]}
 *   `from`/`to` are the values on each side (0 / n+1 for the free ends).
 */
export function describeGaps(puzzle, cap = 2) {
  const B = board(puzzle.size)
  const clueCell = clueMap(B, puzzle)
  const cellOfVal = new Map([...clueCell].map(([cell, val]) => [val, cell]))
  const values = [...cellOfVal.keys()].sort((a, b) => a - b)
  if (values.length === 0) return []
  const gaps = []

  const countValid = (forEach, assign) => {
    let valid = 0
    forEach((fill) => {
      const known = new Map(clueCell)
      fill.forEach((cell, i) => known.set(cell, assign(i)))
      if (fillIsValid(B, known)) valid++
      return valid >= cap
    })
    return valid
  }

  const first = values[0]
  if (first > 1) {
    const valid = countValid(
      (visit) => forEachFreeEndFill(B, clueCell, cellOfVal.get(first), first - 1, visit),
      (i) => first - 1 - i
    )
    gaps.push({ kind: 'start', from: 0, to: first, blanks: first - 1, valid })
  }
  for (let i = 0; i < values.length - 1; i++) {
    const lo = values[i]
    const hi = values[i + 1]
    if (hi - lo < 2) continue
    const valid = countValid(
      (visit) => forEachInteriorFill(B, clueCell, cellOfVal, lo, hi, visit),
      (j) => lo + 1 + j
    )
    gaps.push({ kind: 'between', from: lo, to: hi, blanks: hi - lo - 1, valid })
  }
  const last = values[values.length - 1]
  if (last < B.n) {
    const valid = countValid(
      (visit) => forEachFreeEndFill(B, clueCell, cellOfVal.get(last), B.n - last, visit),
      (i) => last + 1 + i
    )
    gaps.push({ kind: 'end', from: last, to: B.n + 1, blanks: B.n - last, valid })
  }
  return gaps
}

/** @returns {{ ambGaps: number, ambCells: number }} */
export function ambiguityMetric(puzzle) {
  const ambiguous = describeGaps(puzzle).filter((g) => g.valid >= 2)
  return { ambGaps: ambiguous.length, ambCells: ambiguous.reduce((sum, g) => sum + g.blanks, 0) }
}

/** Solutions consistent with the clues, up to `limit` (cell index per value 1…n, in order). */
export function solveHoneycomb(puzzle, limit = 2) {
  const B = board(puzzle.size)
  const clueCell = clueMap(B, puzzle)
  const cellOfVal = new Map([...clueCell].map(([cell, val]) => [val, cell]))
  const found = []
  const path = []
  const used = new Set()
  const go = () => {
    if (found.length >= limit) return
    const value = path.length + 1
    if (value > B.n) {
      found.push([...path])
      return
    }
    const forced = cellOfVal.get(value)
    const pool = path.length === 0 ? B.cells.map((_, i) => i) : B.adj[path[path.length - 1]]
    for (const cell of pool) {
      if (used.has(cell)) continue
      if (forced !== undefined ? cell !== forced : clueCell.has(cell)) continue
      path.push(cell)
      used.add(cell)
      go()
      used.delete(cell)
      path.pop()
      if (found.length >= limit) return
    }
  }
  go()
  return found
}

/**
 * Sanity check for the rule: the puzzle's real solution must pass it in every gap, otherwise the rule is
 * rejecting legal play. Returns the gaps (as `from–to`) where it does not, or null if the puzzle is not unique.
 */
export function gapsRejectingTrueFill(puzzle) {
  const solutions = solveHoneycomb(puzzle, 2)
  if (solutions.length !== 1) return null
  const truth = solutions[0]
  const B = board(puzzle.size)
  const clueCell = clueMap(B, puzzle)
  const values = [...clueCell.values()].sort((a, b) => a - b)
  const spans = []
  if (values[0] > 1) spans.push([1, values[0] - 1])
  for (let i = 0; i < values.length - 1; i++) {
    if (values[i + 1] - values[i] >= 2) spans.push([values[i] + 1, values[i + 1] - 1])
  }
  if (values[values.length - 1] < B.n) spans.push([values[values.length - 1] + 1, B.n])
  const failing = []
  for (const [lo, hi] of spans) {
    const known = new Map(clueCell)
    for (let v = lo; v <= hi; v++) known.set(truth[v - 1], v)
    if (!fillIsValid(B, known)) failing.push(`${lo}–${hi}`)
  }
  return failing
}

// ── Ledger labelling ─────────────────────────────────────────────────────────

const PUZZLE_LINE =
  /^(\s*)\{ size: '(small|medium|large)', clues: (\[\[.*?\]\])(?:, ambGaps: \d+, ambCells: \d+)? \}(,?)(\s*)$/

/**
 * Rewrite a puzzles.js text so every puzzle line carries `ambGaps` and `ambCells`. Comments, blank lines and
 * every other character are left exactly as they were; running it twice changes nothing.
 * @returns {{ text: string, labelled: number, byTier: Record<string, { ambGaps: number, ambCells: number }[]> }}
 */
export function labelLedgerText(text) {
  const byTier = {}
  let tier = null
  let labelled = 0
  const out = text.split('\n').map((line) => {
    const header = line.match(/^ {2}(\w+): \[\s*$/)
    if (header) {
      tier = header[1]
      return line
    }
    const m = line.match(PUZZLE_LINE)
    if (!m) return line
    const [, indent, size, cluesText, comma, trailing] = m
    const clues = JSON.parse(cluesText)
    const { ambGaps, ambCells } = ambiguityMetric({ size, clues })
    labelled++
    ;(byTier[tier] ||= []).push({ ambGaps, ambCells })
    return `${indent}{ size: '${size}', clues: ${cluesText}, ambGaps: ${ambGaps}, ambCells: ${ambCells} }${comma}${trailing}`
  })
  return { text: out.join('\n'), labelled, byTier }
}

export function labelLedgerFile(file, { write = false } = {}) {
  const raw = fs.readFileSync(file, 'utf8')
  const crlf = raw.includes('\r\n')
  const result = labelLedgerText(raw.replace(/\r\n/g, '\n'))
  const text = crlf ? result.text.replace(/\n/g, '\r\n') : result.text
  if (write && text !== raw) fs.writeFileSync(file, text)
  return { ...result, changed: text !== raw }
}
