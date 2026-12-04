import { describe, expect, it } from 'vitest'
import { shuffleWithSeed } from './shuffleScurryTier.mjs'

describe('shuffleWithSeed', () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8]

  it('reorders every item without losing or duplicating any', () => {
    const shuffled = shuffleWithSeed(items, 'scurry-hard-2026-12-04')
    expect([...shuffled].sort()).toEqual([...items].sort())
    expect(shuffled).not.toEqual(items)
    // The input is left as it was.
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('repeats the same order for the same seed', () => {
    const seed = 'scurry-hard-2026-12-04'
    expect(shuffleWithSeed(items, seed)).toEqual(shuffleWithSeed(items, seed))
    expect(shuffleWithSeed(items, seed)).not.toEqual(shuffleWithSeed(items, 'another-seed'))
  })
})
