import { describe, expect, it } from 'vitest'
import puzzles from './puzzles.js'
import { solveHoneycombsPuzzle, solutionPlaybackSteps } from './honeycombsSolver'
import { honeycombCellCount } from './honeycombsGeometry'

describe('solveHoneycombsPuzzle', () => {
  it('solves a fully clued small path', () => {
    const puzzle = {
      size: 'small' as const,
      clues: [
        [0, 0, 1],
        [0, 1, 2],
        [0, 2, 3],
        [1, 3, 4],
        [1, 2, 5],
        [1, 1, 6],
        [1, 0, 7],
        [2, 0, 8],
        [2, 1, 9],
        [2, 2, 10],
      ],
    }
    const sol = solveHoneycombsPuzzle(puzzle)
    expect(sol).toHaveLength(10)
    expect(sol?.map((s) => s.value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(solutionPlaybackSteps(puzzle)).toEqual([])
  })

  it('returns non-clue steps for the first bonus puzzle', () => {
    const puzzle = puzzles.bonus[0]
    expect(puzzle).toBeTruthy()
    const sol = solveHoneycombsPuzzle(puzzle)
    expect(sol).toHaveLength(honeycombCellCount(puzzle.size))
    const steps = solutionPlaybackSteps(puzzle)
    const clueValues = new Set(puzzle.clues.map(([, , v]) => v))
    expect(steps.length).toBe(honeycombCellCount(puzzle.size) - clueValues.size)
    expect(steps.every((s) => !clueValues.has(s.value))).toBe(true)
  })
})
