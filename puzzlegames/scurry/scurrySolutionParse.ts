/**
 * Parse a Scurry ledger `solution` string into click squares (1–25).
 * Bonus entries may list several solutions separated by ` | `; playback uses the first.
 */
export function parseScurrySolutionSquares(solution?: string | null): number[] {
  if (!solution) return []
  const first = String(solution).split('|')[0]?.trim() ?? ''
  if (!first) return []
  return first
    .split(/[.,]/)
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 25)
}
