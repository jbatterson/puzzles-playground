/**
 * Deterministic Scurry Bonus candidate generator.
 *
 * Rules for a Bonus puzzle:
 *   - 1 or 2 ordered solutions
 *   - 6-8 bugs on the solved board
 *   - 4-5 bugs placed by the player and 2-4 pre-placed, with at most 8 bugs in total
 *     (five types: 4/2, 4/3, 4/4, 5/2, 5/3)
 *   - every pre-placed bug is pushed at least once in every solution
 *   - at least one connected solution (every placement pushes an existing bug); a
 *     second solution is allowed to be disconnected
 *   - push score of at least MIN_PUSH_SCORE: the lower total of the connected solutions,
 *     where each placement scores the number of bugs it pushes (scoreBonusPushes.mjs)
 *   - not a duplicate of any other Scurry puzzle (rotation, reflection, translation)
 *
 * Candidates are built with the original architect rules (daily-puzzles
 * ScurryPuzzleFinder): pre-placed bugs form a touching cluster inside the central
 * 3x3, every player placement must touch an existing bug, and no bug may be
 * pushed off the board. That makes the generating solution connected by construction.
 *
 * The search rotates through every allowed (placed, pre-placed) combination and
 * stops looking for a combination once it has found --per-combo-cap new puzzles.
 * Existing Bonus puzzles that still satisfy the rules are kept; the rest are removed
 * on --write. Empty-board puzzles (no starting bugs), split-start puzzles (an empty-board
 * puzzle with its first two bugs given), and 7-bug split-start puzzles (first 2 or 3 bugs
 * given), all added by emptyBoardPuzzles.mjs, are kept when they meet their own rules. By default kept puzzles do not count toward the caps. Pass
 * --count-existing-in-cap to count them, so the cap becomes the final number of
 * puzzles of each type in the Bonus tier.
 *
 * Dry run:
 *   npm run generate:scurry-bonus -- --seed=scurry-bonus-v5 --count=36 --per-combo-cap=19 --count-existing-in-cap
 *
 * Replace the Bonus tier with the surviving puzzles plus the new ones:
 *   npm run generate:scurry-bonus -- --seed=scurry-bonus-v5 --count=36 --per-combo-cap=19 --count-existing-in-cap --write
 *
 * Pass --allow-shortfall to keep whatever was found when the attempt budget or the
 * per-combination caps run out before --count puzzles are found.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hashStr, mulberry32 } from '../../shared-contracts/prng.js'
import {
  applyMove,
  bitForSquare,
  countConnectedPuzzleSolutions,
  countPuzzleSolutions,
  countPuzzleSolutionsUpTo,
  enumeratePuzzleSolutions,
  isSolved,
  prePlacedBugMovement,
  toMask,
} from '../../puzzlegames/scurry/scurrySolver.ts'
import puzzleData from '../../puzzlegames/scurry/puzzles.js'
import {
  SEVEN_BUG_MAX_STATIC_START,
  isSplitStartShape,
  meetsEmptyBoardConstraints,
  meetsSevenBugSplitConstraints,
  meetsSplitStartConstraints,
  mostStaticStartingBugs,
  sevenBugSplitPuzzlesIn,
} from './emptyBoardPuzzles.mjs'
import { scurryOrientationKey, scurryOrientationTranslationKey } from './scurryCanonical.mjs'
import { formatScurryLedger, formatScurryPuzzle } from './scurryLedgerFormat.mjs'
import { bonusLedgerFields, pushScoreFromSolutions } from './scoreBonusPushes.mjs'

const TIERS = ['tutorial', 'easy', 'medium', 'hard']
const ALL_SQUARES = Array.from({ length: 25 }, (_, index) => index + 1)

const MIN_TOTAL_BUGS = 6
const MAX_TOTAL_BUGS = 8
const MIN_PLACEMENTS = 4
const MAX_PLACEMENTS = 5
const MIN_STARTING_BUGS = 2
const MAX_STARTING_BUGS = 4
export const DEFAULT_PER_COMBO_CAP = 10
/** Lowest allowed push score (see scoreBonusPushes.mjs); Bonus puzzles below this felt too easy. */
export const MIN_PUSH_SCORE = 6

/** Every allowed (placed, pre-placed) pairing, in rotation order. */
export const SCURRY_BONUS_COMBINATIONS = []
for (let placements = MIN_PLACEMENTS; placements <= MAX_PLACEMENTS; placements++) {
  for (let startingBugs = MIN_STARTING_BUGS; startingBugs <= MAX_STARTING_BUGS; startingBugs++) {
    const totalBugs = placements + startingBugs
    if (totalBugs < MIN_TOTAL_BUGS || totalBugs > MAX_TOTAL_BUGS) continue
    SCURRY_BONUS_COMBINATIONS.push({ totalBugs, placements, startingBugs })
  }
}

/** "placed/pre-placed", e.g. "4/3" for four placements and three starting bugs. */
export function comboKey(puzzle) {
  return `${puzzle.maxBugs}/${puzzle.prePlaced.length}`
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
  return ALL_SQUARES.filter((square) => (mask & bitForSquare(square)) !== 0)
}

/** Central 3x3 squares the architect draws pre-placed bugs from. */
const CENTRAL_SQUARES = [7, 8, 9, 12, 13, 14, 17, 18, 19]
/** Final boards need at least this many bugs that touch another bug (architect default). */
const MIN_TOUCHING_BUGS = 2

function squaresTouch(a, b) {
  const ra = Math.floor((a - 1) / 5)
  const ca = (a - 1) % 5
  const rb = Math.floor((b - 1) / 5)
  const cb = (b - 1) % 5
  return Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1
}

function touchesBug(squares, square) {
  return squares.some((other) => other !== square && squaresTouch(square, other))
}

function buildPrePlacedCluster(random, count) {
  const cluster = [CENTRAL_SQUARES[Math.floor(random() * CENTRAL_SQUARES.length)]]
  while (cluster.length < count) {
    const candidates = CENTRAL_SQUARES.filter(
      (square) => !cluster.includes(square) && touchesBug(cluster, square)
    )
    if (candidates.length === 0) return null
    cluster.push(candidates[Math.floor(random() * candidates.length)])
  }
  return cluster
}

function buildCandidate(seed, attempt, combination) {
  const random = mulberry32(hashStr(`${seed}:${attempt}`))
  const prePlaced = buildPrePlacedCluster(random, combination.startingBugs)
  if (!prePlaced) return null
  let mask = toMask(prePlaced)
  const witness = []

  for (let moveIndex = 0; moveIndex < combination.placements; moveIndex++) {
    const legal = []
    const bugSquares = squaresFromMask(mask)
    for (const square of ALL_SQUARES) {
      if (mask & bitForSquare(square)) continue
      if (!touchesBug(bugSquares, square)) continue
      const nextMask = applyMove(mask, square)
      if (nextMask != null && popcount(nextMask) === popcount(mask) + 1) {
        legal.push({ square, nextMask })
      }
    }
    if (legal.length === 0) return null
    const choice = legal[Math.floor(random() * legal.length)]
    witness.push(choice.square)
    mask = choice.nextMask
  }

  const finalBugs = squaresFromMask(mask)
  const touchingCount = finalBugs.filter((square) => touchesBug(finalBugs, square)).length
  if (touchingCount < MIN_TOUCHING_BUGS) return null

  return {
    puzzle: {
      targets: finalBugs,
      maxBugs: combination.placements,
      prePlaced: [...prePlaced].sort((a, b) => a - b),
    },
    witness,
  }
}

/**
 * Field-level rules (counts only). At least one solution must be connected
 * (`conn >= 1`); the remaining solution, if any, may be disconnected.
 */
export function meetsScurryBonusConstraints(puzzle) {
  return (
    puzzle.targets.length >= MIN_TOTAL_BUGS &&
    puzzle.targets.length <= MAX_TOTAL_BUGS &&
    puzzle.maxBugs >= MIN_PLACEMENTS &&
    puzzle.maxBugs <= MAX_PLACEMENTS &&
    puzzle.prePlaced.length >= MIN_STARTING_BUGS &&
    puzzle.prePlaced.length <= MAX_STARTING_BUGS &&
    puzzle.targets.length === puzzle.prePlaced.length + puzzle.maxBugs &&
    (puzzle.solns === 1 || puzzle.solns === 2) &&
    Number.isSafeInteger(puzzle.conn) &&
    puzzle.conn >= 1 &&
    puzzle.conn <= puzzle.solns
  )
}

/** The easiest connected solution must reach MIN_PUSH_SCORE pushes in total. */
export function meetsMinimumPushScore(puzzle, solutions = enumeratePuzzleSolutions(puzzle)) {
  const score = pushScoreFromSolutions(puzzle, solutions)
  return score !== null && score >= MIN_PUSH_SCORE
}

/** Every pre-placed bug is pushed at least once in every solution. */
export function everyPrePlacedBugMovesInAllSolutions(puzzle) {
  const solutions = enumeratePuzzleSolutions(puzzle)
  if (solutions.length === 0) return false
  return solutions.every((moves) => prePlacedBugMovement(puzzle, moves).every(Boolean))
}

export function replayScurryWitness(puzzle, witness) {
  let mask = toMask(puzzle.prePlaced)
  for (const square of witness) {
    const nextMask = applyMove(mask, square)
    if (nextMask == null) return false
    mask = nextMask
  }
  return isSolved(mask, toMask(puzzle.targets))
}

/** Split the current Bonus tier into puzzles that satisfy every rule and ones that do not. */
export function classifyExistingBonus(bonus = puzzleData.bonus || []) {
  const survivors = []
  const removed = []
  const sevenBugSplit = sevenBugSplitPuzzlesIn(bonus)
  for (const puzzle of bonus) {
    // 7-bug empty boards with their first 2 or 3 placements given (see emptyBoardPuzzles.mjs).
    if (sevenBugSplit.has(puzzle)) {
      if (
        meetsSevenBugSplitConstraints(puzzle) &&
        mostStaticStartingBugs(puzzle) <= SEVEN_BUG_MAX_STATIC_START
      ) {
        survivors.push(puzzle)
      } else {
        removed.push({ puzzle, reasons: ['7-bug split-start rules'] })
      }
      continue
    }
    // Empty-board puzzles (no starting bugs) follow their own rules; see emptyBoardPuzzles.mjs.
    if (puzzle.prePlaced.length === 0) {
      if (meetsEmptyBoardConstraints(puzzle)) survivors.push(puzzle)
      else removed.push({ puzzle, reasons: ['empty-board rules'] })
      continue
    }
    // Split-start puzzles (an empty-board puzzle with its first two bugs given) also follow
    // their own rules; their starting bugs do not touch, unlike a standard cluster.
    if (isSplitStartShape(puzzle)) {
      if (meetsSplitStartConstraints(puzzle)) survivors.push(puzzle)
      else removed.push({ puzzle, reasons: ['split-start rules'] })
      continue
    }
    const reasons = []
    if (!(puzzle.conn >= 1)) reasons.push('no connected solution')
    else if (!meetsScurryBonusConstraints(puzzle)) reasons.push('count rules')
    if (!everyPrePlacedBugMovesInAllSolutions(puzzle)) reasons.push('pre-placed bug never moves')
    if (!meetsMinimumPushScore(puzzle)) reasons.push('push score below minimum')
    if (reasons.length === 0) survivors.push(puzzle)
    else removed.push({ puzzle, reasons })
  }
  return { survivors, removed }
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

function nonBonusPuzzles() {
  return TIERS.flatMap((tier) => puzzleData[tier] || [])
}

export function generateScurryBonus({
  seed = 'scurry-bonus-v5',
  count = 20,
  maxAttempts = 200_000,
  perComboCap = DEFAULT_PER_COMBO_CAP,
  survivors = classifyExistingBonus().survivors,
  allowShortfall = false,
  countSurvivorsInCap = false,
} = {}) {
  const duplicateKeys = duplicateKeysFor([...nonBonusPuzzles(), ...survivors])
  const seenCandidates = new Set()
  const accepted = []
  const comboKeyOf = (c) => `${c.placements}/${c.startingBugs}`
  // Caps apply to newly found puzzles unless `countSurvivorsInCap` also counts the kept ones.
  const comboCounts = new Map(SCURRY_BONUS_COMBINATIONS.map((c) => [comboKeyOf(c), 0]))
  if (countSurvivorsInCap) {
    const sevenBugSplit = sevenBugSplitPuzzlesIn(puzzleData.bonus || [])
    for (const puzzle of survivors) {
      // Split-start puzzles share a standard label (4/2, 5/2, 4/3) but are not standard types.
      if (isSplitStartShape(puzzle) || sevenBugSplit.has(puzzle)) continue
      const key = comboKey(puzzle)
      if (comboCounts.has(key)) comboCounts.set(key, comboCounts.get(key) + 1)
    }
  }
  const stats = {
    attempts: 0,
    repeated: 0,
    duplicates: 0,
    tooManySolutions: 0,
    staticPrePlaced: 0,
    lowPushScore: 0,
    perCombo: Object.fromEntries(
      SCURRY_BONUS_COMBINATIONS.map((c) => [comboKeyOf(c), { attempts: 0, accepted: 0 }])
    ),
  }

  let rotation = 0
  while (stats.attempts < maxAttempts && accepted.length < count) {
    const open = SCURRY_BONUS_COMBINATIONS.filter(
      (c) => (comboCounts.get(comboKeyOf(c)) ?? 0) < perComboCap
    )
    if (open.length === 0) break

    const combination = open[rotation % open.length]
    rotation += 1
    const attempt = stats.attempts
    stats.attempts += 1
    stats.perCombo[comboKeyOf(combination)].attempts += 1

    const built = buildCandidate(seed, attempt, combination)
    if (!built) continue

    const exactKey = JSON.stringify(built.puzzle)
    if (seenCandidates.has(exactKey)) {
      stats.repeated += 1
      continue
    }
    seenCandidates.add(exactKey)

    const orientationKey = scurryOrientationKey(built.puzzle)
    const translationKey = scurryOrientationTranslationKey(built.puzzle)
    if (
      duplicateKeys.orientation.has(orientationKey) ||
      duplicateKeys.translation.has(translationKey)
    ) {
      stats.duplicates += 1
      continue
    }

    const cappedCount = countPuzzleSolutionsUpTo(built.puzzle, 3)
    if (cappedCount < 1 || cappedCount > 2) {
      stats.tooManySolutions += 1
      continue
    }

    if (!everyPrePlacedBugMovesInAllSolutions(built.puzzle)) {
      stats.staticPrePlaced += 1
      continue
    }

    if (!meetsMinimumPushScore(built.puzzle)) {
      stats.lowPushScore += 1
      continue
    }

    const solns = countPuzzleSolutions(built.puzzle)
    const conn = countConnectedPuzzleSolutions(built.puzzle)
    const puzzle = { ...built.puzzle, solns, conn }
    if (!meetsScurryBonusConstraints(puzzle) || !replayScurryWitness(puzzle, built.witness)) {
      continue
    }

    accepted.push({ ...puzzle, ...bonusLedgerFields(puzzle), witness: built.witness })
    comboCounts.set(comboKey(puzzle), (comboCounts.get(comboKey(puzzle)) ?? 0) + 1)
    stats.perCombo[comboKeyOf(combination)].accepted += 1
    duplicateKeys.orientation.add(orientationKey)
    duplicateKeys.translation.add(translationKey)
  }

  if (accepted.length !== count && !allowShortfall) {
    throw new Error(
      `Found ${accepted.length}/${count} Scurry Bonus puzzles after ${stats.attempts} attempts`
    )
  }
  return { puzzles: accepted, stats, comboCounts: Object.fromEntries(comboCounts) }
}

const formatPuzzle = formatScurryPuzzle

/** Replace the Bonus tier with the surviving puzzles followed by the new ones. */
function writeBonusTier(survivors, generated) {
  const repoRoot = path.resolve(import.meta.dirname, '..', '..')
  const puzzlesPath = path.join(repoRoot, 'puzzlegames', 'scurry', 'puzzles.js')
  const tempPath = `${puzzlesPath}.tmp`
  const nextData = {
    ...puzzleData,
    bonus: [...survivors, ...generated.map(({ witness: _witness, ...puzzle }) => puzzle)].map(
      (puzzle) => ({ ...puzzle, ...bonusLedgerFields(puzzle) })
    ),
  }
  fs.writeFileSync(tempPath, formatScurryLedger(nextData), 'utf8')
  try {
    fs.renameSync(tempPath, puzzlesPath)
  } finally {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath)
  }
}

function readOption(name, fallback) {
  const prefix = `--${name}=`
  const arg = process.argv.find((value) => value.startsWith(prefix))
  return arg ? arg.slice(prefix.length) : fallback
}

function runCli() {
  const seed = readOption('seed', 'scurry-bonus-v5')
  const count = Number(readOption('count', '20'))
  const maxAttempts = Number(readOption('max-attempts', '200000'))
  const perComboCap = Number(readOption('per-combo-cap', String(DEFAULT_PER_COMBO_CAP)))
  const allowShortfall = process.argv.includes('--allow-shortfall')
  const countSurvivorsInCap = process.argv.includes('--count-existing-in-cap')

  const { survivors, removed } = classifyExistingBonus()
  console.error(`Existing Bonus: keeping ${survivors.length}, removing ${removed.length}.`)
  for (const { puzzle, reasons } of removed) {
    console.error(`  remove ${formatPuzzle(puzzle)} (${reasons.join(', ')})`)
  }

  const { puzzles, stats } = generateScurryBonus({
    seed,
    count,
    maxAttempts,
    perComboCap,
    survivors,
    allowShortfall,
    countSurvivorsInCap,
  })

  for (const puzzle of puzzles) {
    console.log(`    ${formatPuzzle(puzzle)}, // witness ${puzzle.witness.join(',')}`)
  }
  console.error(
    `Found ${puzzles.length} puzzles in ${stats.attempts} attempts ` +
      `(duplicates ${stats.duplicates}, repeated ${stats.repeated}, 3+ solutions ${stats.tooManySolutions}, ` +
      `unmoved pre-placed bug ${stats.staticPrePlaced}, push score below ${MIN_PUSH_SCORE} ${stats.lowPushScore}).`
  )
  if (puzzles.length < count) {
    console.error(`Shortfall: found ${puzzles.length} of the ${count} requested puzzles.`)
  }
  console.error(
    'Combination (placed/pre-placed): new found, total in Bonus after run (cap), attempts'
  )
  for (const [key, info] of Object.entries(stats.perCombo)) {
    const sevenBugSplit = sevenBugSplitPuzzlesIn(puzzleData.bonus || [])
    const kept = survivors.filter(
      (puzzle) =>
        comboKey(puzzle) === key && !isSplitStartShape(puzzle) && !sevenBugSplit.has(puzzle)
    ).length
    console.error(
      `  ${key}: ${info.accepted} new, ${kept + info.accepted} total (cap ${perComboCap}` +
        `${countSurvivorsInCap ? ', counting existing' : ', new only'}), ${info.attempts} attempts`
    )
  }

  if (process.argv.includes('--write')) {
    writeBonusTier(survivors, puzzles)
    console.error(
      `Wrote ${survivors.length + puzzles.length} puzzles to the Scurry bonus tier ` +
        `(${survivors.length} kept + ${puzzles.length} new).`
    )
  } else {
    console.error('Dry run only. Pass --write to update puzzles.js.')
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) runCli()
