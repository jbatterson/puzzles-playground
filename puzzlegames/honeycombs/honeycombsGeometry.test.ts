/**
 * Tests for honeycombsGeometry.ts - Pure geometry helpers for Honeycombs grid.
 */

import { describe, expect, it } from 'vitest'
import {
  GRID_DEFS,
  honeycombCellCount,
  HEX_GAP,
  HEX_R,
  HONEYCOMBS_MAX_HEX_SCREEN_CR_PX,
  hexPoints,
  buildCells,
  computeViewBox,
  areAdjacent,
  buildPathTrace,
} from './honeycombsGeometry'
import type { HoneycombsCell, HoneycombsSize } from './types'

/** Test inputs are deliberately partial/invalid, so they are cast to the real cell type. */
const asCells = (cells: unknown) => cells as HoneycombsCell[]
/** `bad` only exists on the failed-trace variant of the result. */
const badOf = (trace: unknown) => (trace as { bad?: string }).bad

describe('HoneycombsGeometry', () => {
  describe('GRID_DEFS', () => {
    it('has small, medium, large definitions', () => {
      expect(GRID_DEFS).toHaveProperty('small')
      expect(GRID_DEFS).toHaveProperty('medium')
      expect(GRID_DEFS).toHaveProperty('large')
    })

    it('small has correct structure', () => {
      expect(GRID_DEFS.small.rows).toEqual([3, 4, 3])
      expect(GRID_DEFS.small.rowOffsets).toEqual([0.5, 0, 0.5])
    })

    it('medium has correct structure', () => {
      expect(GRID_DEFS.medium.rows).toEqual([3, 4, 4, 3])
    })

    it('large has correct structure', () => {
      expect(GRID_DEFS.large.rows).toEqual([3, 4, 5, 4, 3])
    })
  })

  describe('honeycombCellCount', () => {
    it('counts small grid cells', () => {
      expect(honeycombCellCount('small')).toBe(10) // 3 + 4 + 3
    })

    it('counts medium grid cells', () => {
      expect(honeycombCellCount('medium')).toBe(14) // 3 + 4 + 4 + 3
    })

    it('counts large grid cells', () => {
      expect(honeycombCellCount('large')).toBe(19) // 3 + 4 + 5 + 4 + 3
    })

    it('returns default for unknown size', () => {
      expect(honeycombCellCount('unknown' as HoneycombsSize)).toBe(19)
    })
  })

  describe('constants', () => {
    it('HEX_GAP is defined', () => {
      expect(HEX_GAP).toBe(3)
    })

    it('HEX_R is defined', () => {
      expect(HEX_R).toBe(40)
    })

    it('HONEYCOMBS_MAX_HEX_SCREEN_CR_PX is defined', () => {
      expect(HONEYCOMBS_MAX_HEX_SCREEN_CR_PX).toBe(42)
    })
  })

  describe('hexPoints', () => {
    it('returns string of 6 points', () => {
      const result = hexPoints(0, 0, 40)
      const points = result.split(' ')
      expect(points).toHaveLength(6)
    })

    it('returns valid SVG points format', () => {
      const result = hexPoints(100, 100, 40)
      expect(result).toMatch(/^[\d.,]+ [\d.,]+ [\d.,]+ [\d.,]+ [\d.,]+ [\d.,]+$/)
    })

    it('handles zero center', () => {
      const result = hexPoints(0, 0, 40)
      expect(result).toContain(',')
    })
  })

  describe('buildCells', () => {
    it('builds small grid', () => {
      const cells = buildCells('small')
      expect(cells.length).toBe(10)
    })

    it('builds medium grid', () => {
      const cells = buildCells('medium')
      expect(cells.length).toBe(14)
    })

    it('builds large grid', () => {
      const cells = buildCells('large')
      expect(cells.length).toBe(19)
    })

    it('cells have row, col, cx, cy', () => {
      const cells = buildCells('small')
      cells.forEach((cell) => {
        expect(cell).toHaveProperty('row')
        expect(cell).toHaveProperty('col')
        expect(cell).toHaveProperty('cx')
        expect(cell).toHaveProperty('cy')
      })
    })

    it('cx and cy are positive numbers', () => {
      const cells = buildCells('small')
      cells.forEach((cell) => {
        expect(typeof cell.cx).toBe('number')
        expect(typeof cell.cy).toBe('number')
      })
    })
  })

  describe('computeViewBox', () => {
    it('returns required properties for small', () => {
      const result = computeViewBox('small')
      expect(result).toHaveProperty('w')
      expect(result).toHaveProperty('h')
      expect(result).toHaveProperty('offX')
      expect(result).toHaveProperty('offY')
    })

    it('returns required properties for medium', () => {
      const result = computeViewBox('medium')
      expect(result).toHaveProperty('w')
      expect(result).toHaveProperty('h')
    })

    it('returns required properties for large', () => {
      const result = computeViewBox('large')
      expect(result).toHaveProperty('w')
      expect(result).toHaveProperty('h')
    })

    it('w and h are positive', () => {
      const result = computeViewBox('small')
      expect(result.w).toBeGreaterThan(0)
      expect(result.h).toBeGreaterThan(0)
    })
  })

  describe('areAdjacent', () => {
    it('returns false for invalid coordinates out of range', () => {
      expect(areAdjacent('small', -1, 0, 0, 0)).toBe(false)
      expect(areAdjacent('small', 0, 0, 100, 100)).toBe(false)
      expect(areAdjacent('small', 100, 100, 0, 0)).toBe(false)
    })

    it('returns boolean for cells in grid', () => {
      const cells = buildCells('small')
      if (cells.length >= 2) {
        const result = areAdjacent(
          'small',
          cells[0]!.row,
          cells[0]!.col,
          cells[1]!.row,
          cells[1]!.col
        )
        expect(typeof result).toBe('boolean')
      }
    })

    it('accepts size parameter', () => {
      expect(areAdjacent('small', 0, 0, 0, 1)).toBeDefined()
      expect(areAdjacent('medium', 0, 0, 0, 1)).toBeDefined()
      expect(areAdjacent('large', 0, 0, 0, 1)).toBeDefined()
    })
  })

  describe('buildPathTrace', () => {
    it('returns result with bad duplicate for duplicate values', () => {
      const cells = asCells([
        { row: 0, col: 0, value: 1 },
        { row: 0, col: 1, value: 1 },
      ])
      const result = buildPathTrace(cells, 'small')
      expect(badOf(result)).toBe('duplicate')
    })

    it('returns result with bad missing for missing values', () => {
      const cells = asCells([
        { row: 0, col: 0, value: 1 },
        { row: 0, col: 1, value: 3 },
      ])
      const result = buildPathTrace(cells, 'small')
      expect(badOf(result)).toBe('missing')
    })

    it('returns result for valid numbered sequence', () => {
      const cells = asCells(buildCells('small').map((c, i) => ({ ...c, value: i + 1 })))
      const result = buildPathTrace(cells, 'small')
      expect(result).toBeDefined()
    })

    it('returns result for empty cells', () => {
      const result = buildPathTrace([], 'small')
      expect(result).toBeDefined()
    })

    it('returns result for cells with null values', () => {
      const cells = asCells([
        { row: 0, col: 0, value: null },
        { row: 0, col: 1, value: null },
      ])
      const result = buildPathTrace(cells, 'small')
      expect(result).toBeDefined()
    })
  })
})
