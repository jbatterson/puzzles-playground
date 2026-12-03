import { beforeEach, describe, expect, it, vi } from 'vitest'

const { init, track } = vi.hoisted(() => ({ init: vi.fn(), track: vi.fn() }))

vi.mock('mixpanel-browser', () => ({
  default: { init, track },
}))

import { START_PUZZLE, trackAnalyticsEvent } from '../mixpanel.js'

async function flushAnalytics() {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('trackAnalyticsEvent', () => {
  beforeEach(() => {
    init.mockClear()
    track.mockClear()
  })

  it('initializes Mixpanel once and tracks the prefixed event with its props', async () => {
    trackAnalyticsEvent(START_PUZZLE, 'scurry', 'hard')
    trackAnalyticsEvent(START_PUZZLE, 'scurry', 'easy')
    await flushAnalytics()

    expect(init).toHaveBeenCalledTimes(1)
    expect(track).toHaveBeenNthCalledWith(1, 'BA Puzzle Start', {
      game: 'scurry',
      difficulty: 'hard',
    })
    expect(track).toHaveBeenNthCalledWith(2, 'BA Puzzle Start', {
      game: 'scurry',
      difficulty: 'easy',
    })
  })

  it('omits difficulty when the game has no difficulty levels', async () => {
    trackAnalyticsEvent(START_PUZZLE, 'scurry')
    await flushAnalytics()

    expect(track).toHaveBeenCalledWith('BA Puzzle Start', { game: 'scurry' })
  })
})
