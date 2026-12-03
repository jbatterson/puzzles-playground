import { lsGet } from './hubProgress'

export function perfectSolveIntroStorageKey(gameKey) {
  return `perfectSolveIntroSeen:${gameKey}`
}

export function hasSeenPerfectSolveIntro(gameKey) {
  return lsGet(perfectSolveIntroStorageKey(gameKey)) === '1'
}

/**
 * If the player has not yet seen the one-time "Perfect Solve" intro for this game,
 * marks it seen and returns true so the UI can show the modal.
 */
export function consumePerfectSolveIntro(gameKey) {
  if (hasSeenPerfectSolveIntro(gameKey)) return false
  try {
    localStorage.setItem(perfectSolveIntroStorageKey(gameKey), '1')
  } catch {
    return false
  }
  return true
}
