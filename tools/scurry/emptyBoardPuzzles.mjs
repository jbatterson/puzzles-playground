/**
 * Exhaustive search for "empty board" Scurry puzzles: no starting bugs, 5 or 6 placed
 * bugs, and only a few solutions (like hard 84, 127, and 134).
 *
 * With no starting bugs a puzzle is just a set of target squares, so every candidate can
 * be checked at once. A forward pass over the board states reachable from an empty board
 * counts the ordered placement sequences that end on every possible set of 5 or 6 bugs.
 * A set with 1 to EMPTY_BOARD_MAX_SOLUTIONS sequences is a candidate. Its solutions are
 * rebuilt from the recorded moves, and its push score is the lowest total among them (no
 * solution can be connected, because the first placement has nothing to push).
 *
 * Rules for an empty-board puzzle:
 *   - no starting bugs, 5 or 6 placed bugs (targets === placed bugs)
 *   - 1 to 4 solutions
 *   - push score of at least N - 1, where N is the number of bugs (see emptyBoardMinScore)
 *   - not a duplicate of any other Scurry puzzle (rotation, reflection, translation); among
 *     a group of lookalikes the highest-scoring puzzle is kept
 *
 * Dry run:
 *   node tools/scurry/emptyBoardPuzzles.mjs
 *
 * Append the new puzzles to the end of the Bonus tier:
 *   node tools/scurry/emptyBoardPuzzles.mjs --write
 * (The 6-bug boards were later removed from Bonus on purpose, so only the 5-bug boards are
 * in the ledger now; do not --write the full result again.)
 *
 * Split-start puzzles: each 6-bug empty-board board can be copied with its first two
 * placements given as starting bugs, leaving four bugs to place. Every solution of an
 * empty-board puzzle begins with the same two non-touching squares (in either order), so
 * the copy is well defined. The copy's solution count, connected count, solution, and
 * score are recomputed from the solver. Copies with no connected solution are dropped. The
 * 6-bug empty boards themselves are no longer in the ledger; their copies live in the Hard
 * tier, which has since been shuffled (a fresh search regenerates the sources).
 *   node tools/scurry/emptyBoardPuzzles.mjs --split-start          (dry run)
 *   node tools/scurry/emptyBoardPuzzles.mjs --split-start --write  (append to Hard)
 *
 * Seven-bug empty-board puzzles: 7 placed bugs, no starting bugs, exactly 8 solutions,
 * push score of at least N - 1 = 6, lookalike-deduped and near-duplicate clique pruned.
 * Only the single lowest-scoring solution is stored on `solution` (ties broken by earliest
 * square order).
 *   node tools/scurry/emptyBoardPuzzles.mjs --seven-bug            (dry run)
 *   node tools/scurry/emptyBoardPuzzles.mjs --seven-bug --write
 *
 * Seven-bug split-start puzzles: the 7-bug boards above with their first 2 placements given
 * as starting bugs, then their first 3, alternating down the list. The starting board is the
 * state after those placements (pushes applied). Solution count, connected count, score,
 * and solution are recomputed; 2 or fewer solutions are all listed, more list only the
 * lowest-scoring one. Only 2-given puzzles with score 7 and 3-given puzzles with score 6
 * are kept, and any with 2 or more starting bugs that never move is removed. This replaces
 * the 7-bug entries at the end of the Bonus tier.
 *   node tools/scurry/emptyBoardPuzzles.mjs --seven-bug-split      (dry run)
 *   node tools/scurry/emptyBoardPuzzles.mjs --seven-bug-split --write
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  applyMove,
  bitForSquare,
  countConnectedPuzzleSolutions,
  countPuzzleSolutions,
  enumeratePuzzleSolutions,
  prePlacedBugMovement,
} from '../../puzzlegames/scurry/scurrySolver.ts'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import {
  scurryOrientationKey,
  scurryOrientationTranslationKey,
  transformSquare,
} from './scurryCanonical.mjs'
import {
  SCURRY_LEDGER_TIERS,
  formatScurryLedger,
  parseSolutionString,
} from './scurryLedgerFormat.mjs'
import { bonusLedgerFields, scoreSolution } from './scoreBonusPushes.mjs'

export const EMPTY_BOARD_PLACEMENTS = [5, 6]
export const EMPTY_BOARD_MAX_SOLUTIONS = 3
export const SEVEN_BUG_PLACEMENTS = 7
export const SEVEN_BUG_SOLUTIONS = 8

/** Lowest allowed push score for a board of `bugs` bugs: one less than the bug count. */
export function emptyBoardMinScore(bugs) {
  return bugs - 1
}

const CELL_COUNT = 25

/** True when a puzzle is a 7-bug empty-board Bonus entry (stores a single solution). */
export function isSevenBugEmptyBoardShape(puzzle) {
  return (
    puzzle.prePlaced.length === 0 &&
    puzzle.maxBugs === SEVEN_BUG_PLACEMENTS &&
    puzzle.targets.length === SEVEN_BUG_PLACEMENTS
  )
}

/** Field-level rules for an empty-board puzzle that already carries `solns` and `score`. */
export function meetsEmptyBoardConstraints(puzzle) {
  if (isSevenBugEmptyBoardShape(puzzle)) {
    return (
      puzzle.solns === SEVEN_BUG_SOLUTIONS &&
      Number.isInteger(puzzle.score) &&
      puzzle.score >= emptyBoardMinScore(SEVEN_BUG_PLACEMENTS)
    )
  }
  return (
    puzzle.prePlaced.length === 0 &&
    EMPTY_BOARD_PLACEMENTS.includes(puzzle.maxBugs) &&
    puzzle.targets.length === puzzle.maxBugs &&
    Number.isSafeInteger(puzzle.solns) &&
    puzzle.solns >= 1 &&
    puzzle.solns <= EMPTY_BOARD_MAX_SOLUTIONS &&
    Number.isInteger(puzzle.score) &&
    puzzle.score >= emptyBoardMinScore(puzzle.targets.length)
  )
}

function squaresTouch(a, b) {
  const rowA = Math.floor((a - 1) / 5)
  const colA = (a - 1) % 5
  const rowB = Math.floor((b - 1) / 5)
  const colB = (b - 1) % 5
  return Math.abs(rowA - rowB) <= 1 && Math.abs(colA - colB) <= 1
}

/** Boards of a split-start puzzle: 6 bugs, 4 to place, 2 non-touching starting bugs. */
export const SPLIT_START_BUGS = 6
export const SPLIT_START_PLACEMENTS = 4
export const SPLIT_START_PRE_PLACED = 2

/**
 * Shape of a split-start puzzle. The two starting bugs must not touch, which tells these
 * puzzles apart from standard 4/2 Bonus puzzles (whose starting bugs form a touching cluster).
 */
export function isSplitStartShape(puzzle) {
  return (
    puzzle.targets.length === SPLIT_START_BUGS &&
    puzzle.maxBugs === SPLIT_START_PLACEMENTS &&
    puzzle.prePlaced.length === SPLIT_START_PRE_PLACED &&
    !squaresTouch(puzzle.prePlaced[0], puzzle.prePlaced[1])
  )
}

/** Field-level rules for a split-start puzzle that already carries `solns` and `score`. */
export function meetsSplitStartConstraints(puzzle) {
  return (
    isSplitStartShape(puzzle) &&
    Number.isSafeInteger(puzzle.solns) &&
    puzzle.solns >= 1 &&
    Number.isInteger(puzzle.score) &&
    puzzle.score >= emptyBoardMinScore(SPLIT_START_BUGS)
  )
}

/**
 * Copy a 6-bug empty-board puzzle with its first two placements given as starting bugs.
 * Every solution must begin with the same two non-touching squares, in either order.
 * Returns the puzzle with `solns`, `conn`, `score`, and `solution` recomputed.
 */
export function splitStartPuzzle(puzzle) {
  if (puzzle.prePlaced.length !== 0 || puzzle.targets.length !== SPLIT_START_BUGS) {
    throw new Error('Split-start puzzles are made from 6-bug empty-board puzzles')
  }
  const firstPairs = new Set(
    parseSolutionString(puzzle.solution).map((moves) =>
      [moves[0], moves[1]].sort((a, b) => a - b).join(',')
    )
  )
  if (firstPairs.size !== 1) {
    throw new Error(`Solutions of ${JSON.stringify(puzzle.targets)} start with different squares`)
  }
  const prePlaced = [...firstPairs][0].split(',').map(Number)
  const base = {
    targets: [...puzzle.targets],
    maxBugs: puzzle.maxBugs - SPLIT_START_PRE_PLACED,
    prePlaced,
  }
  if (!isSplitStartShape(base)) {
    throw new Error(`First two squares of ${JSON.stringify(puzzle.targets)} touch each other`)
  }
  const solns = countPuzzleSolutions(base)
  const conn = countConnectedPuzzleSolutions(base)
  return { ...base, solns, conn, ...bonusLedgerFields({ ...base, solns, conn }) }
}

/**
 * Split-start copies of the given 6-bug empty-board puzzles (by default, the ones a fresh
 * search finds), skipping any whose board already appears (under rotation, reflection, or
 * translation) in `existing`. Copies with no connected solution are dropped: a puzzle with
 * starting bugs needs one. Returns `{ puzzles, skipped, dropped }`.
 */
export function deriveSplitStartPuzzles({
  existing = SCURRY_LEDGER_TIERS.flatMap((tier) => puzzleData[tier] || []),
  source = findEmptyBoardPuzzles({ existing }).puzzles.filter(
    (puzzle) => puzzle.targets.length === SPLIT_START_BUGS
  ),
} = {}) {
  const known = duplicateKeysFor(existing)
  const puzzles = []
  let skipped = 0
  let dropped = 0
  for (const puzzle of source) {
    const copy = splitStartPuzzle(puzzle)
    if (!(copy.conn >= 1)) {
      dropped += 1
      continue
    }
    const orientationKey = scurryOrientationKey(copy)
    const translationKey = scurryOrientationTranslationKey(copy)
    if (known.orientation.has(orientationKey) || known.translation.has(translationKey)) {
      skipped += 1
      continue
    }
    known.orientation.add(orientationKey)
    known.translation.add(translationKey)
    puzzles.push(copy)
  }
  return { puzzles, skipped, dropped }
}

function popcount(mask) {
  let value = mask >>> 0
  let count = 0
  while (value) {
    value &= value - 1
    count += 1
  }
  return count
}

function squaresFromMask(mask) {
  const squares = []
  for (let square = 1; square <= CELL_COUNT; square++) {
    if (mask & bitForSquare(square)) squares.push(square)
  }
  return squares
}

function compareMoves(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return a.length - b.length
}

/**
 * Walk forward from an empty board. Layer `step` maps each board of exactly `step` bugs
 * (no bug has fallen off) to the number of placement sequences reaching it, and
 * `edges[step]` maps it to the packed `(previousBoard << 5) | click` moves that lead there.
 */
function buildLayers(maxPlacements) {
  const counts = [new Map([[0, 1]])]
  const edges = [null]
  for (let step = 1; step <= maxPlacements; step++) {
    const nextCounts = new Map()
    const nextEdges = new Map()
    for (const [mask, count] of counts[step - 1]) {
      for (let square = 1; square <= CELL_COUNT; square++) {
        if (mask & bitForSquare(square)) continue
        const next = applyMove(mask, square)
        // A bug pushed off the board can never be replaced, so the sequence is a dead end.
        if (next == null || popcount(next) !== step) continue
        nextCounts.set(next, (nextCounts.get(next) ?? 0) + count)
        const list = nextEdges.get(next)
        const packed = (mask << 5) | square
        if (list) list.push(packed)
        else nextEdges.set(next, [packed])
      }
    }
    counts.push(nextCounts)
    edges.push(nextEdges)
  }
  return { counts, edges }
}

/** Every placement sequence (ascending square order) that builds `mask` in `step` moves. */
function solutionsFor(edges, mask, step) {
  if (step === 0) return [[]]
  const solutions = []
  for (const packed of edges[step].get(mask) ?? []) {
    for (const earlier of solutionsFor(edges, packed >>> 5, step - 1)) {
      solutions.push([...earlier, packed & 31])
    }
  }
  return solutions.sort(compareMoves)
}

function duplicateKeysFor(puzzles) {
  const orientation = new Set()
  const translation = new Set()
  for (const puzzle of puzzles) {
    orientation.add(scurryOrientationKey(puzzle))
    translation.add(scurryOrientationTranslationKey(puzzle))
  }
  return { orientation, translation }
}

function compareCandidates(a, b) {
  return a.maxBugs - b.maxBugs || a.score - b.score || compareMoves(a.targets, b.targets)
}

/**
 * Find every qualifying empty-board puzzle that is not already in `existing`.
 * Pass `pruneFiveBugCliques: true` (the default) to also drop near-duplicate cliques
 * among the 5-bug boards.
 * Returns the puzzles (with `solns`, `conn`, `score`, and `solution`) and search counts.
 */
export function findEmptyBoardPuzzles({
  existing = SCURRY_LEDGER_TIERS.flatMap((tier) => puzzleData[tier] || []),
  pruneFiveBugCliques = true,
} = {}) {
  const maxPlacements = Math.max(...EMPTY_BOARD_PLACEMENTS)
  const { counts, edges } = buildLayers(maxPlacements)
  const stats = {
    boards: 0,
    fewSolutions: 0,
    lowScore: 0,
    existingDuplicates: 0,
    lookalikeGroups: 0,
    nearDuplicatePruned: 0,
    perPlacements: {},
  }

  const known = duplicateKeysFor(existing)
  const groups = new Map()

  for (const placements of EMPTY_BOARD_PLACEMENTS) {
    stats.perPlacements[placements] = { fewSolutions: 0, lowScore: 0, kept: 0 }
    for (const [mask, solns] of counts[placements]) {
      stats.boards += 1
      if (solns > EMPTY_BOARD_MAX_SOLUTIONS) continue
      stats.fewSolutions += 1
      stats.perPlacements[placements].fewSolutions += 1

      const puzzle = { targets: squaresFromMask(mask), maxBugs: placements, prePlaced: [] }
      const solutions = solutionsFor(edges, mask, placements)
      if (solutions.length !== solns) {
        throw new Error(`Solution rebuild mismatch for ${JSON.stringify(puzzle)}`)
      }
      const score = Math.min(...solutions.map((moves) => scoreSolution(puzzle, moves).total))
      if (score < emptyBoardMinScore(placements)) {
        stats.lowScore += 1
        stats.perPlacements[placements].lowScore += 1
        continue
      }

      const candidate = {
        ...puzzle,
        solns,
        conn: 0,
        score,
        solution: solutions.map((moves) => moves.join(', ')).join(' | '),
      }
      const translationKey = scurryOrientationTranslationKey(candidate)
      if (
        known.orientation.has(scurryOrientationKey(candidate)) ||
        known.translation.has(translationKey)
      ) {
        stats.existingDuplicates += 1
        continue
      }
      const group = groups.get(translationKey)
      if (group) group.push(candidate)
      else groups.set(translationKey, [candidate])
    }
  }

  // Each group holds rotations, reflections, and translations of one shape. Keep its
  // highest-scoring member (ties go to the lowest square list).
  const puzzles = []
  for (const group of groups.values()) {
    group.sort((a, b) => b.score - a.score || compareMoves(a.targets, b.targets))
    puzzles.push(group[0])
    stats.perPlacements[group[0].maxBugs].kept += 1
  }
  stats.lookalikeGroups = groups.size
  puzzles.sort(compareCandidates)

  if (!pruneFiveBugCliques) return { puzzles, stats }

  // Prune each bug count separately: 5-bug boards against 5-bug boards, 6-bug against 6-bug.
  const kept = []
  for (const placements of EMPTY_BOARD_PLACEMENTS) {
    const group = puzzles.filter((puzzle) => puzzle.maxBugs === placements)
    const result = pruneNearDuplicateCliques(group)
    kept.push(...result.kept)
    stats.nearDuplicatePruned += group.length - result.kept.length
    stats.perPlacements[placements].kept = result.kept.length
  }
  return { puzzles: kept, stats }
}

/**
 * Find every qualifying 7-bug empty-board puzzle: 0 starting bugs, 7 placed bugs,
 * exactly `SEVEN_BUG_SOLUTIONS` (= 8) ordered solutions, push score >= N - 1 (= 6),
 * not a duplicate of `existing`, lookalike-deduped (highest score kept), and pruned
 * with `pruneNearDuplicateCliques` unless `pruneCliques` is false.
 *
 * Unlike 5- and 6-bug Bonus entries, `solution` stores only the single lowest-scoring
 * solution (ties go to the earliest sequence in square order).
 */
export function findSevenBugEmptyBoardPuzzles({
  existing = SCURRY_LEDGER_TIERS.flatMap((tier) => puzzleData[tier] || []),
  pruneCliques = true,
} = {}) {
  const { counts, edges } = buildLayers(SEVEN_BUG_PLACEMENTS)
  const minScore = emptyBoardMinScore(SEVEN_BUG_PLACEMENTS)
  const known = duplicateKeysFor(existing)
  const groups = new Map()
  const stats = {
    boards: counts[SEVEN_BUG_PLACEMENTS].size,
    matchingSolutions: 0,
    lowScore: 0,
    existingDuplicates: 0,
    lookalikeGroups: 0,
    nearDuplicatePruned: 0,
    kept: 0,
  }

  for (const [mask, solns] of counts[SEVEN_BUG_PLACEMENTS]) {
    if (solns !== SEVEN_BUG_SOLUTIONS) continue
    stats.matchingSolutions += 1

    const puzzle = {
      targets: squaresFromMask(mask),
      maxBugs: SEVEN_BUG_PLACEMENTS,
      prePlaced: [],
    }
    const solutions = solutionsFor(edges, mask, SEVEN_BUG_PLACEMENTS)
    if (solutions.length !== solns) {
      throw new Error(`Solution rebuild mismatch for ${JSON.stringify(puzzle)}`)
    }
    const scored = solutions.map((moves) => ({
      moves,
      total: scoreSolution(puzzle, moves).total,
    }))
    // `solutions` is already sorted in ascending square order, so `<` keeps the earliest tie.
    const best = scored.reduce((lowest, item) => (item.total < lowest.total ? item : lowest))
    if (best.total < minScore) {
      stats.lowScore += 1
      continue
    }

    const candidate = {
      ...puzzle,
      solns,
      conn: 0,
      score: best.total,
      solution: best.moves.join(', '),
    }
    const translationKey = scurryOrientationTranslationKey(candidate)
    if (
      known.orientation.has(scurryOrientationKey(candidate)) ||
      known.translation.has(translationKey)
    ) {
      stats.existingDuplicates += 1
      continue
    }
    const group = groups.get(translationKey)
    if (group) group.push(candidate)
    else groups.set(translationKey, [candidate])
  }

  const deduped = []
  for (const group of groups.values()) {
    group.sort((a, b) => b.score - a.score || compareMoves(a.targets, b.targets))
    deduped.push(group[0])
  }
  stats.lookalikeGroups = groups.size
  deduped.sort(compareCandidates)

  if (!pruneCliques) {
    stats.kept = deduped.length
    return { puzzles: deduped, stats }
  }

  const { kept } = pruneNearDuplicateCliques(deduped)
  stats.nearDuplicatePruned = deduped.length - kept.length
  stats.kept = kept.length
  return { puzzles: kept, stats }
}

/** How many opening placements are given as starting bugs, alternating down the list. */
export const SEVEN_BUG_SPLIT_PREFIXES = [2, 3]

/** Shape of a 7-bug board with its first 2 or 3 placements given as starting bugs. */
export function isSevenBugSplitShape(puzzle) {
  return (
    puzzle.targets.length === SEVEN_BUG_PLACEMENTS &&
    SEVEN_BUG_SPLIT_PREFIXES.includes(puzzle.prePlaced.length) &&
    puzzle.maxBugs === SEVEN_BUG_PLACEMENTS - puzzle.prePlaced.length
  )
}

/**
 * Which 7-bug split-start puzzles are kept, by how many placements are given: 2 given keeps
 * score 7, 3 given keeps score 6. Everything else is dropped.
 */
export const SEVEN_BUG_KEEP_SCORE = { 2: 7, 3: 6 }

/** Field-level rules for a 7-bug split-start puzzle that already carries `solns` and `score`. */
export function meetsSevenBugSplitConstraints(puzzle) {
  return (
    isSevenBugSplitShape(puzzle) &&
    Number.isSafeInteger(puzzle.solns) &&
    puzzle.solns >= 1 &&
    Number.isInteger(puzzle.score) &&
    SEVEN_BUG_KEEP_SCORE[puzzle.prePlaced.length] === puzzle.score
  )
}

/** A 7-bug split-start puzzle may have at most this many starting bugs that never move. */
export const SEVEN_BUG_MAX_STATIC_START = 1

/**
 * The most starting bugs that are never pushed in a single solution of `puzzle`. A puzzle
 * with 2 or more is too easy (those bugs are already in place), so it is removed.
 */
export function mostStaticStartingBugs(puzzle) {
  return Math.max(
    0,
    ...enumeratePuzzleSolutions(puzzle).map(
      (moves) => prePlacedBugMovement(puzzle, moves).filter((moved) => !moved).length
    )
  )
}

/**
 * The 7-bug split-start puzzles in a Bonus list. A standard 5/2 or 4/3 puzzle has the same
 * shape, so only entries after the first empty-board puzzle count (standard puzzles come first).
 */
export function sevenBugSplitPuzzlesIn(bonus) {
  const firstEmpty = bonus.findIndex((puzzle) => puzzle.prePlaced.length === 0)
  const found = new Set()
  if (firstEmpty < 0) return found
  bonus.forEach((puzzle, index) => {
    if (index > firstEmpty && isSevenBugSplitShape(puzzle)) found.add(puzzle)
  })
  return found
}

/** The Bonus list without 7-bug empty-board or 7-bug split-start puzzles. */
function bonusWithoutSevenBug(bonus) {
  const split = sevenBugSplitPuzzlesIn(bonus)
  return bonus.filter((puzzle) => !isSevenBugEmptyBoardShape(puzzle) && !split.has(puzzle))
}

/**
 * Give a 7-bug empty-board puzzle its first `prefixLength` placements (from its stored
 * lowest-scoring solution) as starting bugs. The starting board is where those placements
 * leave the bugs, so any pushing between them is already applied. Solution count, connected
 * count, score, and solution are recomputed. With 2 or fewer solutions all are listed;
 * with more, only the lowest-scoring one.
 */
export function sevenBugSplitPuzzle(puzzle, prefixLength) {
  if (!isSevenBugEmptyBoardShape(puzzle)) {
    throw new Error('Split-start 7-bug puzzles are made from 7-bug empty-board puzzles')
  }
  const [moves] = parseSolutionString(puzzle.solution)
  let mask = 0
  for (const square of moves.slice(0, prefixLength)) mask = applyMove(mask, square)
  const base = {
    targets: [...puzzle.targets],
    maxBugs: puzzle.maxBugs - prefixLength,
    prePlaced: squaresFromMask(mask),
  }
  if (!isSevenBugSplitShape(base)) {
    throw new Error(`Unexpected starting board for ${JSON.stringify(puzzle.targets)}`)
  }
  const solns = countPuzzleSolutions(base)
  const conn = countConnectedPuzzleSolutions(base)
  return { ...base, solns, conn, ...bonusLedgerFields({ ...base, solns, conn }) }
}

/**
 * Alternate the first two and first three placements down `source` (2, 3, 2, 3, ...),
 * keeping only the results that meet `meetsSevenBugSplitConstraints` (2 given with score 7,
 * 3 given with score 6) and have at most one starting bug that never moves, and skipping any
 * that match a puzzle in `existing` or an earlier result.
 */
export function deriveSevenBugSplitPuzzles({
  source,
  existing = SCURRY_LEDGER_TIERS.flatMap((tier) => puzzleData[tier] || []),
} = {}) {
  const known = duplicateKeysFor(existing)
  const puzzles = []
  let skipped = 0
  let dropped = 0
  source.forEach((puzzle, index) => {
    const copy = sevenBugSplitPuzzle(puzzle, SEVEN_BUG_SPLIT_PREFIXES[index % 2])
    if (
      !meetsSevenBugSplitConstraints(copy) ||
      mostStaticStartingBugs(copy) > SEVEN_BUG_MAX_STATIC_START
    ) {
      dropped += 1
      return
    }
    const orientationKey = scurryOrientationKey(copy)
    const translationKey = scurryOrientationTranslationKey(copy)
    if (known.orientation.has(orientationKey) || known.translation.has(translationKey)) {
      skipped += 1
      return
    }
    known.orientation.add(orientationKey)
    known.translation.add(translationKey)
    puzzles.push(copy)
  })
  return { puzzles, skipped, dropped }
}

/** True when two boards of the same size share all but one square under some board symmetry. */
export function sharesAllButOneSquare(a, b) {
  if (a.targets.length !== b.targets.length) return false
  const targetCount = a.targets.length
  const first = new Set(a.targets)
  for (const reflectH of [false, true]) {
    for (let rotation = 0; rotation < 4; rotation++) {
      let overlap = 0
      for (const sq of b.targets) {
        if (first.has(transformSquare(sq, reflectH, rotation))) overlap += 1
      }
      if (overlap === targetCount - 1) return true
    }
  }
  return false
}

function compareIndexLists(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return a.length - b.length
}

/**
 * Repeatedly find the largest clique of puzzles that have the same score and share all
 * but one square under rotation/reflection, keeping only the member with the fewest
 * solutions (ties go to the earliest index in `puzzles`). Stops once no pair remains.
 */
export function pruneNearDuplicateCliques(puzzles) {
  const n = puzzles.length
  const neighbors = Array.from({ length: n }, () => new Set())
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (puzzles[i].score !== puzzles[j].score) continue
      if (sharesAllButOneSquare(puzzles[i], puzzles[j])) {
        neighbors[i].add(j)
        neighbors[j].add(i)
      }
    }
  }

  const alive = new Set(Array.from({ length: n }, (_, index) => index))
  const steps = []

  for (;;) {
    const cliques = []
    const expand = (clique, candidates, excluded) => {
      if (candidates.size === 0 && excluded.size === 0) {
        if (clique.length >= 2) cliques.push([...clique].sort((a, b) => a - b))
        return
      }
      const union = [...candidates, ...excluded]
      const pivot = union.reduce((best, v) => {
        const deg = (x) => [...neighbors[x]].filter((y) => alive.has(y)).length
        return deg(v) > deg(best) ? v : best
      })
      for (const v of [...candidates].filter((x) => !neighbors[pivot].has(x))) {
        expand(
          [...clique, v],
          new Set([...candidates].filter((x) => neighbors[v].has(x))),
          new Set([...excluded].filter((x) => neighbors[v].has(x)))
        )
        candidates.delete(v)
        excluded.add(v)
      }
    }
    expand([], new Set(alive), new Set())
    if (cliques.length === 0) break

    const maxSize = Math.max(...cliques.map((c) => c.length))
    const chosen = cliques.filter((c) => c.length === maxSize).sort(compareIndexLists)[0]
    const winner = [...chosen].sort((a, b) => puzzles[a].solns - puzzles[b].solns || a - b)[0]
    const dropped = chosen.filter((index) => index !== winner)
    for (const index of dropped) alive.delete(index)
    steps.push({ kept: winner, dropped })
  }

  const keptIndices = [...alive].sort((a, b) => a - b)
  return {
    kept: keptIndices.map((index) => puzzles[index]),
    keptIndices,
    steps,
  }
}

function formatHistogram(puzzles) {
  const lines = []
  for (const placements of EMPTY_BOARD_PLACEMENTS) {
    const byScore = new Map()
    for (const puzzle of puzzles.filter((p) => p.maxBugs === placements)) {
      byScore.set(puzzle.score, (byScore.get(puzzle.score) ?? 0) + 1)
    }
    lines.push(`${placements} placed:`)
    for (const score of [...byScore.keys()].sort((a, b) => a - b)) {
      lines.push(`  score ${score}: ${byScore.get(score)}`)
    }
  }
  return lines.join('\n')
}

/** Append `puzzles` to the end of the Bonus tier. */
function appendToBonus(puzzles) {
  appendToTier('bonus', puzzles)
}

/** Append `puzzles` to the end of the given tier. */
function appendToTier(tier, puzzles) {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..')
  const puzzlesPath = path.join(repoRoot, 'puzzlegames', 'scurry', 'puzzles.js')
  const tempPath = `${puzzlesPath}.tmp`
  const nextData = { ...puzzleData, [tier]: [...puzzleData[tier], ...puzzles] }
  fs.writeFileSync(tempPath, formatScurryLedger(nextData), 'utf8')
  try {
    fs.renameSync(tempPath, puzzlesPath)
  } finally {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath)
  }
}

/** Replace every 7-bug puzzle in the Bonus tier with `puzzles`, placed at the very end. */
function replaceSevenBugPuzzles(puzzles) {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..')
  const puzzlesPath = path.join(repoRoot, 'puzzlegames', 'scurry', 'puzzles.js')
  const tempPath = `${puzzlesPath}.tmp`
  const bonus = [...bonusWithoutSevenBug(puzzleData.bonus), ...puzzles]
  fs.writeFileSync(tempPath, formatScurryLedger({ ...puzzleData, bonus }), 'utf8')
  try {
    fs.renameSync(tempPath, puzzlesPath)
  } finally {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath)
  }
}

function runSevenBugSplitCli() {
  const existing = SCURRY_LEDGER_TIERS.flatMap((tier) =>
    tier === 'bonus' ? bonusWithoutSevenBug(puzzleData.bonus) : puzzleData[tier] || []
  )
  const { puzzles: source } = findSevenBugEmptyBoardPuzzles({ existing })
  const { puzzles, skipped, dropped } = deriveSevenBugSplitPuzzles({ source, existing })
  const histogram = new Map()
  for (const puzzle of puzzles) {
    const key = `${puzzle.prePlaced.length} given, solns ${puzzle.solns > 2 ? '3+' : puzzle.solns}`
    histogram.set(key, (histogram.get(key) ?? 0) + 1)
  }
  const scores = new Map()
  for (const puzzle of puzzles) {
    const key = `${puzzle.prePlaced.length} given, score ${puzzle.score}`
    scores.set(key, (scores.get(key) ?? 0) + 1)
  }
  console.error(
    `7-bug split-start puzzles: ${puzzles.length} kept (from ${source.length} boards, ` +
      `${dropped} dropped by the score and never-moving-bug rules, ${skipped} skipped as duplicates).`
  )
  for (const [key, count] of [...histogram].sort()) console.error(`  ${key}: ${count}`)
  for (const [key, count] of [...scores].sort()) console.error(`  ${key}: ${count}`)

  if (process.argv.includes('--write')) {
    replaceSevenBugPuzzles(puzzles)
    console.error(`Replaced the 7-bug puzzles at the end of the Scurry bonus tier.`)
  } else {
    console.error('Dry run only. Pass --write to update puzzles.js.')
  }
}

function runSplitStartCli() {
  const { puzzles, skipped, dropped } = deriveSplitStartPuzzles()
  const histogram = new Map()
  for (const puzzle of puzzles) {
    const key = `solns ${puzzle.solns}, conn ${puzzle.conn}, score ${puzzle.score}`
    histogram.set(key, (histogram.get(key) ?? 0) + 1)
  }
  console.error(
    `Split-start puzzles: ${puzzles.length} new, ${dropped} dropped (no connected solution), ` +
      `${skipped} skipped as duplicates.`
  )
  for (const [key, count] of [...histogram].sort()) console.error(`  ${key}: ${count}`)

  if (process.argv.includes('--write')) {
    appendToTier('hard', puzzles)
    console.error(`Appended ${puzzles.length} puzzles to the end of the Scurry hard tier.`)
  } else {
    console.error('Dry run only. Pass --write to update puzzles.js.')
  }
}

function runSevenBugCli() {
  const startedAt = performance.now()
  const { puzzles, stats } = findSevenBugEmptyBoardPuzzles()
  const byScore = new Map()
  for (const puzzle of puzzles) {
    byScore.set(puzzle.score, (byScore.get(puzzle.score) ?? 0) + 1)
  }
  console.error(
    `Checked ${stats.boards} 7-bug boards in ${(performance.now() - startedAt).toFixed(0)} ms.`
  )
  console.error(
    `${stats.matchingSolutions} have ${SEVEN_BUG_SOLUTIONS} solutions; ` +
      `${stats.lowScore} score below N-1; ` +
      `${stats.existingDuplicates} duplicate an existing puzzle; ` +
      `${stats.lookalikeGroups} lookalike groups; ` +
      `${stats.nearDuplicatePruned} near-duplicates pruned.`
  )
  console.error(`New 7-bug puzzles: ${puzzles.length}`)
  for (const score of [...byScore.keys()].sort((a, b) => a - b)) {
    console.error(`  score ${score}: ${byScore.get(score)}`)
  }

  if (process.argv.includes('--write')) {
    appendToBonus(puzzles)
    console.error(`Appended ${puzzles.length} puzzles to the end of the Scurry bonus tier.`)
  } else {
    console.error('Dry run only. Pass --write to update puzzles.js.')
  }
}

function runCli() {
  if (process.argv.includes('--split-start')) {
    runSplitStartCli()
    return
  }
  if (process.argv.includes('--seven-bug-split')) {
    runSevenBugSplitCli()
    return
  }
  if (process.argv.includes('--seven-bug')) {
    runSevenBugCli()
    return
  }
  const startedAt = performance.now()
  const { puzzles, stats } = findEmptyBoardPuzzles()
  console.error(
    `Checked ${stats.boards} boards of ${EMPTY_BOARD_PLACEMENTS.join(' or ')} bugs in ` +
      `${(performance.now() - startedAt).toFixed(0)} ms.`
  )
  console.error(
    `${stats.fewSolutions} have 1-${EMPTY_BOARD_MAX_SOLUTIONS} solutions; ` +
      `${stats.lowScore} score below N-1; ` +
      `${stats.existingDuplicates} duplicate an existing puzzle; ` +
      `${stats.lookalikeGroups} lookalike groups remain.`
  )
  for (const [placements, info] of Object.entries(stats.perPlacements)) {
    console.error(
      `  ${placements} placed: ${info.fewSolutions} few-solution boards, ` +
        `${info.lowScore} low score, ${info.kept} new puzzles`
    )
  }
  console.error(`New puzzles: ${puzzles.length}`)
  console.error(formatHistogram(puzzles))

  if (process.argv.includes('--write')) {
    appendToBonus(puzzles)
    console.error(`Appended ${puzzles.length} puzzles to the end of the Scurry bonus tier.`)
  } else {
    console.error('Dry run only. Pass --write to update puzzles.js.')
  }
}

const isMain =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
if (isMain) runCli()
