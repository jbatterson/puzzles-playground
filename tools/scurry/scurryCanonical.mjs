const GRID = 5

function toRC(square) {
  return [Math.floor((square - 1) / GRID), (square - 1) % GRID]
}

function toSquare(row, col) {
  return row * GRID + col + 1
}

export function transformSquare(square, reflectH, rotQuarters) {
  let [row, col] = toRC(square)
  if (reflectH) col = GRID - 1 - col
  for (let i = 0; i < rotQuarters; i++) {
    ;[row, col] = [col, GRID - 1 - row]
  }
  return toSquare(row, col)
}

function sorted(values) {
  return [...values].sort((a, b) => a - b)
}

function serialize(maxBugs, targets, prePlaced) {
  return JSON.stringify({ m: maxBugs, t: sorted(targets), p: sorted(prePlaced) })
}

/** Canonical key under the eight rotations/reflections of the 5×5 board. */
export function scurryOrientationKey(puzzle) {
  let best = null
  for (const reflectH of [false, true]) {
    for (let rotation = 0; rotation < 4; rotation++) {
      const targets = puzzle.targets.map((sq) => transformSquare(sq, reflectH, rotation))
      const prePlaced = puzzle.prePlaced.map((sq) => transformSquare(sq, reflectH, rotation))
      const key = serialize(puzzle.maxBugs, targets, prePlaced)
      if (best == null || key < best) best = key
    }
  }
  return best
}

/**
 * Conservative lookalike key: orientation-normalize, then translate the union
 * of targets and starting bugs to the upper-left while preserving their roles.
 */
export function scurryOrientationTranslationKey(puzzle) {
  let best = null
  for (const reflectH of [false, true]) {
    for (let rotation = 0; rotation < 4; rotation++) {
      const targets = puzzle.targets.map((sq) => transformSquare(sq, reflectH, rotation))
      const prePlaced = puzzle.prePlaced.map((sq) => transformSquare(sq, reflectH, rotation))
      const occupied = [...targets, ...prePlaced].map(toRC)
      const minRow = Math.min(...occupied.map(([row]) => row))
      const minCol = Math.min(...occupied.map(([, col]) => col))
      const normalize = (sq) => {
        const [row, col] = toRC(sq)
        return toSquare(row - minRow, col - minCol)
      }
      const key = serialize(puzzle.maxBugs, targets.map(normalize), prePlaced.map(normalize))
      if (best == null || key < best) best = key
    }
  }
  return best
}
