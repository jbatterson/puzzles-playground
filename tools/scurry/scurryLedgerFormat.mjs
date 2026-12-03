/**
 * Shared formatting for the Scurry puzzle ledger (`puzzlegames/scurry/puzzles.js`).
 * Every tool that rewrites the ledger must use this so optional fields such as
 * `solution` are never dropped.
 */
import {
  enumeratePuzzleSolutions,
  isConnectedSolution,
} from '../../puzzlegames/scurry/scurrySolver.ts'

export const SCURRY_LEDGER_TIERS = ['tutorial', 'easy', 'medium', 'hard', 'bonus']

function compareMoves(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return a.length - b.length
}

/**
 * Every solution as "18, 25, 12". Multiple solutions are joined with " | ",
 * connected solutions first, then in ascending square order.
 */
export function solutionStringFor(puzzle) {
  const solutions = enumeratePuzzleSolutions(puzzle).map((moves) => ({
    moves,
    connected: isConnectedSolution(puzzle, moves),
  }))
  solutions.sort((a, b) => {
    if (a.connected !== b.connected) return a.connected ? -1 : 1
    return compareMoves(a.moves, b.moves)
  })
  return solutions.map(({ moves }) => moves.join(', ')).join(' | ')
}

/** Parse a ledger `solution` string back into move arrays. */
export function parseSolutionString(solution) {
  return solution.split('|').map((part) =>
    part
      .split(',')
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value))
  )
}

export function formatScurryPuzzle(puzzle) {
  let line =
    `{ targets: ${JSON.stringify(puzzle.targets)}, maxBugs: ${puzzle.maxBugs}, ` +
    `prePlaced: ${JSON.stringify(puzzle.prePlaced)}, solns: ${puzzle.solns}, conn: ${puzzle.conn}`
  if (typeof puzzle.solution === 'string' && puzzle.solution.length) {
    line += `, solution: ${JSON.stringify(puzzle.solution)}`
  }
  return `${line} }`
}

export function formatScurryLedger(data, tiers = SCURRY_LEDGER_TIERS) {
  const blocks = tiers.map((tier) => {
    const lines = (data[tier] || []).map((puzzle) => `    ${formatScurryPuzzle(puzzle)},`)
    return `  ${tier}: [\n${lines.join('\n')}\n  ],`
  })
  return `export default {\n${blocks.join('\n\n')}\n}\n`
}
