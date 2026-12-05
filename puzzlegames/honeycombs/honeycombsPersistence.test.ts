/**
 * Tests for honeycombsPersistence.ts - localStorage persistence for Honeycombs.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  puzzleFingerprint,
  completionKey,
  gameStateKey,
  clearGameState,
  markSolved,
  saveGameState,
} from './honeycombsPersistence'
import type { HoneycombsPuzzle } from './types'

describe('HoneycombsPersistence', () => {
  describe('puzzleFingerprint', () => {
    it('returns null for null puzzle', () => {
      expect(puzzleFingerprint(null)).toBeNull()
    })

    it('returns null for undefined puzzle', () => {
      expect(puzzleFingerprint(undefined)).toBeNull()
    })

    it('returns JSON string for valid puzzle', () => {
      const puzzle = { size: 'small', clues: [1, 2, 3] } as unknown as HoneycombsPuzzle
      const result = puzzleFingerprint(puzzle)
      expect(result).toContain('small')
      expect(result).toContain('clues')
    })

    it('returns consistent fingerprint for same puzzle', () => {
      const puzzle = { size: 'medium', clues: [1, 2] } as unknown as HoneycombsPuzzle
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

  describe('when localStorage is full', () => {
    const TODAY = '2026-11-15'
    const OLD_DAY = '2026-11-14'
    let spy: { mockRestore: () => void } | null = null

    /** Fake a per-site quota (in characters) on top of jsdom's localStorage. */
    function limitStorageTo(capacityChars: number) {
      const proto = Object.getPrototypeOf(localStorage) as Storage
      const original = proto.setItem
      return vi.spyOn(proto, 'setItem').mockImplementation(function (
        this: Storage,
        key: string,
        value: string
      ) {
        let used = 0
        for (let i = 0; i < this.length; i++) {
          const k = this.key(i) as string
          if (k !== key) used += k.length + (this.getItem(k)?.length ?? 0)
        }
        if (used + key.length + String(value).length > capacityChars) {
          throw new DOMException('full', 'QuotaExceededError')
        }
        return original.call(this, key, value)
      })
    }

    beforeEach(() => {
      localStorage.clear()
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-11-15T20:00:00Z'))
    })

    afterEach(() => {
      spy?.mockRestore()
      spy = null
      vi.useRealTimers()
    })

    it('markSolved records the win by dropping a past-day resume board', () => {
      localStorage.setItem(`honeycombs:${OLD_DAY}:0:gameState`, 'x'.repeat(500))
      spy = limitStorageTo(540)

      expect(() => markSolved(0, false, TODAY, true)).not.toThrow()
      expect(localStorage.getItem(`honeycombs:${TODAY}:0`)).toBe('2')
      expect(localStorage.getItem(`honeycombs:${OLD_DAY}:0:gameState`)).toBeNull()
    })

    it('markSolved does not throw when nothing can be freed', () => {
      spy = limitStorageTo(5)
      expect(() => markSolved(0, false, TODAY, true)).not.toThrow()
    })

    it('saveGameState drops a past-day resume board to make room', () => {
      localStorage.setItem(`honeycombs:${OLD_DAY}:0:gameState`, 'x'.repeat(500))
      spy = limitStorageTo(700)

      saveGameState({
        idx: 0,
        puzzle: { size: 'large', clues: [[0, 0, 1]] } as never,
        cells: Array.from({ length: 8 }, (_, i) => ({
          row: 0,
          col: i,
          cx: 0,
          cy: 0,
          value: i === 0 ? 1 : null,
          isClue: i === 0,
        })) as never,
        solved: false,
        activeDigit: null,
        moveHistory: [],
        usedUndoOrReset: false,
        dateKey: TODAY,
      })
      expect(localStorage.getItem(`honeycombs:${TODAY}:0:gameState`)).not.toBeNull()
      expect(localStorage.getItem(`honeycombs:${OLD_DAY}:0:gameState`)).toBeNull()
    })
  })
})
