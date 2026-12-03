import { describe, expect, it } from 'vitest'
import {
  scurryOrientationKey,
  scurryOrientationTranslationKey,
  transformSquare,
} from './scurryCanonical.mjs'

const puzzle = {
  targets: [1, 3, 9, 17, 20, 24],
  maxBugs: 4,
  prePlaced: [8, 14],
}

describe('Scurry canonical puzzle keys', () => {
  it('treats all eight rotations/reflections as the same puzzle', () => {
    const expected = scurryOrientationKey(puzzle)
    for (const reflectH of [false, true]) {
      for (let rotation = 0; rotation < 4; rotation++) {
        const transformed = {
          ...puzzle,
          targets: puzzle.targets.map((sq) => transformSquare(sq, reflectH, rotation)),
          prePlaced: puzzle.prePlaced.map((sq) => transformSquare(sq, reflectH, rotation)),
        }
        expect(scurryOrientationKey(transformed)).toBe(expected)
      }
    }
  })

  it('uses translation only for the conservative shape key', () => {
    const a = { targets: [1, 2, 7, 8, 13, 14], maxBugs: 4, prePlaced: [7, 8] }
    const b = { targets: [7, 8, 13, 14, 19, 20], maxBugs: 4, prePlaced: [13, 14] }

    expect(scurryOrientationKey(a)).not.toBe(scurryOrientationKey(b))
    expect(scurryOrientationTranslationKey(a)).toBe(scurryOrientationTranslationKey(b))
  })

  it('preserves target/start roles and maxBugs', () => {
    const swapped = { ...puzzle, targets: puzzle.prePlaced, prePlaced: puzzle.targets }
    const differentMoves = { ...puzzle, maxBugs: puzzle.maxBugs + 1 }

    expect(scurryOrientationTranslationKey(swapped)).not.toBe(
      scurryOrientationTranslationKey(puzzle)
    )
    expect(scurryOrientationTranslationKey(differentMoves)).not.toBe(
      scurryOrientationTranslationKey(puzzle)
    )
  })
})
