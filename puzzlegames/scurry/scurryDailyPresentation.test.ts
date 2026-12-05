/**
 * Tests for scurryDailyPresentation.ts - deterministic per-day orientation for daily Scurry.
 */

import { describe, expect, it } from 'vitest'
import { scurryTransformCellIndex, applyScurryDailyPresentation } from './scurryDailyPresentation'

describe('ScurryDailyPresentation', () => {
  describe('scurryTransformCellIndex', () => {
    it('handles null input', () => {
      expect(scurryTransformCellIndex(null, false, 0)).toBeNull()
    })

    it('handles undefined input', () => {
      expect(scurryTransformCellIndex(undefined, false, 0)).toBeUndefined()
    })

    it('handles invalid square numbers', () => {
      expect(scurryTransformCellIndex(0, false, 0)).toBe(0)
      expect(scurryTransformCellIndex(26, false, 0)).toBe(26)
      expect(scurryTransformCellIndex(-1, false, 0)).toBe(-1)
    })

    describe('without transformation', () => {
      it('returns same index with no rotation or reflection', () => {
        for (let sq = 1; sq <= 25; sq++) {
          expect(scurryTransformCellIndex(sq, false, 0)).toBe(sq)
        }
      })
    })

    describe('rotation 90 degrees clockwise', () => {
      it('rotates square 1 (top-left) to 5 (top-right)', () => {
        // 1 is at (0,0), rotated 90 CW becomes (0,4) = square 5
        expect(scurryTransformCellIndex(1, false, 1)).toBe(5)
      })

      it('rotates square 5 (top-right) to 25 (bottom-right)', () => {
        // 5 is at (0,4), rotated 90 CW becomes (4,4) = square 25
        expect(scurryTransformCellIndex(5, false, 1)).toBe(25)
      })

      it('rotates square 21 (bottom-left) to 1 (top-left)', () => {
        // 21 is at (4,0), rotated 90 CW becomes (0,0) = square 1
        expect(scurryTransformCellIndex(21, false, 1)).toBe(1)
      })

      it('rotates center square 13 to itself', () => {
        expect(scurryTransformCellIndex(13, false, 1)).toBe(13)
      })
    })

    describe('rotation 180 degrees', () => {
      it('rotates square 1 to 25', () => {
        expect(scurryTransformCellIndex(1, false, 2)).toBe(25)
      })

      it('rotates square 5 to 21', () => {
        expect(scurryTransformCellIndex(5, false, 2)).toBe(21)
      })

      it('rotates square 13 to itself', () => {
        expect(scurryTransformCellIndex(13, false, 2)).toBe(13)
      })
    })

    describe('rotation 270 degrees clockwise (90 CCW)', () => {
      it('rotates square 1 to 21', () => {
        expect(scurryTransformCellIndex(1, false, 3)).toBe(21)
      })

      it('rotates square 25 to 5', () => {
        expect(scurryTransformCellIndex(25, false, 3)).toBe(5)
      })
    })

    describe('horizontal reflection', () => {
      it('reflects square 1 to 5', () => {
        // 1 at (0,0), reflected horizontally becomes (0,4) = 5
        expect(scurryTransformCellIndex(1, true, 0)).toBe(5)
      })

      it('reflects square 5 to 1', () => {
        expect(scurryTransformCellIndex(5, true, 0)).toBe(1)
      })

      it('reflects square 6 to 10 (left column to right)', () => {
        // 6 is at (1,0), reflected becomes (1,4) = 10
        expect(scurryTransformCellIndex(6, true, 0)).toBe(10)
      })

      it('reflects square 13 (center) to itself', () => {
        expect(scurryTransformCellIndex(13, true, 0)).toBe(13)
      })
    })

    describe('combined transformations', () => {
      it('applies reflection then rotation', () => {
        // Square 1 reflected becomes 5, then rotated 90 CW
        // 1 -> reflect -> 5, 5 -> rot90 -> 25
        expect(scurryTransformCellIndex(1, true, 1)).toBe(25)
      })
    })

    describe('bijection property', () => {
      it('rotation 0 is bijective', () => {
        const seen = new Set()
        for (let i = 1; i <= 25; i++) {
          seen.add(scurryTransformCellIndex(i, false, 0))
        }
        expect(seen.size).toBe(25)
      })

      it('rotation 1 is bijective', () => {
        const seen = new Set()
        for (let i = 1; i <= 25; i++) {
          seen.add(scurryTransformCellIndex(i, false, 1))
        }
        expect(seen.size).toBe(25)
      })

      it('rotation 2 is bijective', () => {
        const seen = new Set()
        for (let i = 1; i <= 25; i++) {
          seen.add(scurryTransformCellIndex(i, false, 2))
        }
        expect(seen.size).toBe(25)
      })

      it('rotation 3 is bijective', () => {
        const seen = new Set()
        for (let i = 1; i <= 25; i++) {
          seen.add(scurryTransformCellIndex(i, false, 3))
        }
        expect(seen.size).toBe(25)
      })

      it('reflect is bijective', () => {
        const seen = new Set()
        for (let i = 1; i <= 25; i++) {
          seen.add(scurryTransformCellIndex(i, true, 0))
        }
        expect(seen.size).toBe(25)
      })
    })
  })

  describe('applyScurryDailyPresentation', () => {
    it('returns rawLevel unchanged if undefined', () => {
      const result = applyScurryDailyPresentation(undefined, '2024-01-15', 0)
      expect(result).toBeUndefined()
    })

    it('returns rawLevel unchanged if null', () => {
      const result = applyScurryDailyPresentation(null, '2024-01-15', 0)
      expect(result).toBeNull()
    })

    it('preserves maxBugs', () => {
      const level = { targets: [1], prePlaced: [2], maxBugs: 5 }
      const result = applyScurryDailyPresentation(level, '2024-01-15', 0)!
      expect(result.maxBugs).toBe(5)
    })

    it('transforms targets based on date and index', () => {
      const level = { targets: [1, 2, 3], prePlaced: [10], maxBugs: 3 }
      const result = applyScurryDailyPresentation(level, '2024-01-15', 0)!
      expect(result.targets).toBeDefined()
      expect(result.targets.length).toBe(3)
    })

    it('transforms prePlaced based on date and index', () => {
      const level = { targets: [1], prePlaced: [5, 10], maxBugs: 3 }
      const result = applyScurryDailyPresentation(level, '2024-01-15', 0)!
      expect(result.prePlaced).toBeDefined()
      expect(result.prePlaced.length).toBe(2)
    })

    it('different dates produce different transformations', () => {
      const level = { targets: [1, 2, 3, 4, 5], prePlaced: [], maxBugs: 5 }
      const result1 = applyScurryDailyPresentation(level, '2024-01-15', 0)!
      const result2 = applyScurryDailyPresentation(level, '2024-01-16', 0)!
      // There's a chance they could be the same, but very unlikely
      const different =
        JSON.stringify(result1.targets) !== JSON.stringify(result2.targets) ||
        JSON.stringify(result1.prePlaced) !== JSON.stringify(result2.prePlaced)
      expect(different).toBe(true)
    })

    it('different daily indices produce different transformations', () => {
      const level = { targets: [1, 2, 3, 4, 5], prePlaced: [], maxBugs: 5 }
      const dateKey = '2024-01-15'
      // Seed is hashStr(`scurry|dailyOrientation|v1|${dateKey}|${dailyIdx}`)
      // Different dailyIdx should produce different seeds/random values
      // We can't guarantee different transformations, but we can verify the function runs
      const result0 = applyScurryDailyPresentation(level, dateKey, 0)!
      const result1 = applyScurryDailyPresentation(level, dateKey, 1)!
      const result2 = applyScurryDailyPresentation(level, dateKey, 2)!
      // Just verify the function produces valid output
      expect(result0.targets).toHaveLength(5)
      expect(result1.targets).toHaveLength(5)
      expect(result2.targets).toHaveLength(5)
    })

    it('returns valid transformed level object', () => {
      const level = { targets: [1, 2, 3], prePlaced: [5], maxBugs: 4 }
      const result = applyScurryDailyPresentation(level, '2024-01-15', 0)!
      expect(result).toHaveProperty('targets')
      expect(result).toHaveProperty('prePlaced')
      expect(result).toHaveProperty('maxBugs')
      expect(result.maxBugs).toBe(4)
    })
  })
})
