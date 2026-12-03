// mixpanel-browser is ~1 MB unminified, so it is loaded on first use instead of being
// bundled into every page that tracks events (only Scurry does today).

// Use Dev Token for Testing
const prodProjectToken = 'bc09bbd0948cece151490b637145edf2'
const devProjectToken = '1e283d07e000460bff6f1aa9a24de8a9'

const isProduction = window.location.hostname === 'beastacademy.com'
const token = isProduction ? prodProjectToken : devProjectToken

const eventPrefix = 'BA Puzzle'

export const START_PUZZLE = `Start`
export const COMPLETE_PUZZLE = `Complete`
export const UNDO_PUZZLE = `Undo`
export const RETRY_PUZZLE = `Retry`
export const SHARE_PUZZLE = `Share`
export const OPEN_SHARE_MODAL = `Open Share Modal`

// Maps numeric dailyIdx (0/1/2) to difficulty text for use in analytics events
export const PUZZLE_DIFFICULTY_TIERS = ['easy', 'medium', 'hard']

let mixpanelPromise = null

function loadMixpanel() {
  if (!mixpanelPromise) {
    mixpanelPromise = import('mixpanel-browser').then(({ default: mixpanel }) => {
      mixpanel.init(token, {
        autocapture: false,
        debug: !isProduction,
      })
      return mixpanel
    })
  }
  return mixpanelPromise
}

// difficulty: 'easy' | 'medium' | 'hard' — omit for games without difficulty levels (e.g. All Ten)
export function trackAnalyticsEvent(event, game, difficulty) {
  const props = { game }
  if (difficulty !== undefined) props.difficulty = difficulty
  loadMixpanel()
    .then((mixpanel) => mixpanel.track(`${eventPrefix} ${event}`, props))
    .catch((error) => {
      if (!isProduction) {
        console.error(`Error sending analytics event: ${error.message}`)
      }
    })
}
