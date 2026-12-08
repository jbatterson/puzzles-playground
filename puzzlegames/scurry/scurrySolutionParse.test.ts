import { describe, it, expect } from 'vitest'
import { parseScurrySolutionSquares } from './scurrySolutionParse'

describe('parseScurrySolutionSquares', () => {
  it('parses comma-separated squares', () => {
    expect(parseScurrySolutionSquares('7, 16')).toEqual([7, 16])
    expect(parseScurrySolutionSquares('18, 17, 16')).toEqual([18, 17, 16])
  })

  it('takes the first alternate when bonus lists several', () => {
    expect(parseScurrySolutionSquares('7, 1 | 9, 3')).toEqual([7, 1])
  })

  it('returns empty for missing or invalid input', () => {
    expect(parseScurrySolutionSquares(undefined)).toEqual([])
    expect(parseScurrySolutionSquares('')).toEqual([])
    expect(parseScurrySolutionSquares('0, 99')).toEqual([])
  })
})
