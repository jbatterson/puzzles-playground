/**
 * Tests for honeycombsPersistence.ts - localStorage persistence for Honeycombs.
 */

import {
  puzzleFingerprint,
  completionKey,
  gameStateKey,
  clearGameState,
} from './honeycombsPersistence'

describe('HoneycombsPersistence', () => {
  describe('puzzleFingerprint', () => {
    it('returns null for null puzzle', () => {
      expect(puzzleFingerprint(null)).toBeNull()
    })

    it('returns null for undefined puzzle', () => {
      expect(puzzleFingerprint(undefined)).toBeNull()
    })

    it('returns JSON string for valid puzzle', () => {
      const puzzle = { size: 'small', clues: [1, 2, 3] }
      const result = puzzleFingerprint(puzzle)
      expect(result).toContain('small')
      expect(result).toContain('clues')
    })

    it('returns consistent fingerprint for same puzzle', () => {
      const puzzle = { size: 'medium', clues: [1, 2] }
      expect(puzzleFingerprint(puzzle)).toBe(puzzleFingerprint(puzzle))
    })
  })

  describe('completionKey', () => {
    it('returns null when trackCompletion is false', () => {
      expect(completionKey(0, '2024-01-15', false)).toBeNull()
    })

    it('returns key format for trackCompletion true', () => {
      const result = completionKey(0, '2024-01-15', true)
      expect(result).toBe('honeycombs:2024-01-15:0')
    })

    it('includes index in key', () => {
      expect(completionKey(1, '2024-01-15', true)).toContain(':1')
      expect(completionKey(2, '2024-01-15', true)).toContain(':2')
    })
  })

  describe('gameStateKey', () => {
    it('returns key format', () => {
      const result = gameStateKey(0, '2024-01-15')
      expect(result).toBe('honeycombs:2024-01-15:0:gameState')
    })

    it('includes index in key', () => {
      expect(gameStateKey(1, '2024-01-15')).toContain(':1:')
      expect(gameStateKey(2, '2024-01-15')).toContain(':2:')
    })
  })

  describe('clearGameState', () => {
    beforeEach(() => {
      // Clear any test keys from localStorage
      localStorage.removeItem('honeycombs:2024-01-15:0:gameState')
      localStorage.removeItem('honeycombs:2024-01-15:1:gameState')
    })

    it('does not throw when key does not exist', () => {
      expect(() => clearGameState(0, '2024-01-15')).not.toThrow()
    })

    it('removes existing game state', () => {
      localStorage.setItem('honeycombs:2024-01-15:0:gameState', '{"test":true}')
      clearGameState(0, '2024-01-15')
      expect(localStorage.getItem('honeycombs:2024-01-15:0:gameState')).toBeNull()
    })
  })
})
