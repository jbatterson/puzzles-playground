import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import puzzleData from './puzzles.js'
import '../../src/shared/gridBoard.css'
import './scurry.css'
import { applyScurryDailyPresentation } from './scurryDailyPresentation'
import { solvePuzzle } from './scurrySolver'
import type {
  ScurryBug,
  ScurryLevel,
  ScurryMode,
  ScurryPuzzle,
  ReplayParams,
  WipState,
} from './types'
import TopBar from '@shared/TopBar'
import DiceFace from '@shared/DiceFace'
import SharedModalShell from '@shared/SharedModalShell'
import {
  InstructionsTitle,
  InstructionsBody,
  InstructionsIcon,
  InstructionsActions,
} from '@shared/GameInstructions'
import SimpleGameStatsModal from '@shared/SimpleGameStatsModal'
import SuiteGameCompletionModal from '@shared/SuiteGameCompletionModal'
import PerfectSolveIntroModal from '@shared/PerfectSolveIntroModal'
import useSuiteCompletionTimer from '@shared/useSuiteCompletionTimer'
import useBonusCompletionTimer from '@shared/useBonusCompletionTimer'
import useInstructionsGate from '@shared/useInstructionsGate'
import { finalizeBonusGameTimer } from '@shared-contracts/bonusCompletionTimer'
import { BONUS_SLOT, isBonusComplete, isBonusUnlocked } from '@shared-contracts/bonusPuzzle'
import { MODAL_INTENTS } from '@shared-contracts/modalIntents'
import { GAME_KEYS, getGameChrome } from '@shared-contracts/gameChrome'
import {
  PUZZLE_SUITE_CORRECT_GREEN,
  PUZZLE_SUITE_INK,
  PUZZLE_SUITE_PRACTICE_BLUE,
  PUZZLE_SUITE_SURFACE_INCOMPLETE,
} from '@shared-contracts/chromeUi'
import { CTA_LABELS } from '@shared-contracts/ctaLabels'
import { parseHubDailyPuzzleIndexFromUrl, persistHubDailySlot } from '@shared-contracts/hubEntry'
import {
  clampDailyIndexToTierPrefs,
  getEnabledTierIndices,
  isSuiteCompleteForPrefs,
  nextIncompleteEnabledTierExcluding,
  resolveHubDailySlotWithPrefs,
} from '@shared-contracts/suiteDashboardPreferences'
import useSuitePrefsEpoch from '@shared/useSuitePrefsEpoch'
import { getInitialTutorialNav, persistTutorialResumeState } from '@shared-contracts/tutorialResume'
import { hasShareableHubProgress } from '@shared-contracts/hubSharePlaintext'
import { useHubNavigate } from '@shared/useHubNavigate'
import GameShareNavButton from '@shared/GameShareNavButton'
import { useE2EStateOverride } from '@dev/useE2EStateOverride'
import BugIconPuzzle from '@shared/icons/BugIconPuzzle'
import DismissibleHintToast from '@shared/DismissibleHintToast'
import { buildTierRoster, formatCurateClipboard } from '@shared/curateRoster'
import { useCurateModeFromRoster } from '@shared/useCurateMode'
import { CurateCopyToast, CurateLevelNav } from '@shared/CurateModeChrome'
import YesterdaySolutionNavButton from '@shared/YesterdaySolutionNavButton'
import SmartRightButton from '@shared/SmartRightButton'
import { parseScurrySolutionSquares } from './scurrySolutionParse'
import { useScurrySolutionPlayback } from './useScurrySolutionPlayback'
import { getDailyKey, getDateLabel, getDayIndex } from '@shared-contracts/dailyPuzzleDate'
import {
  getYesterdayCalendarKey,
  getYesterdayNavDateLabel,
  isYesterdayPracticePath,
  toPracticeStorageDateKey,
} from '@shared-contracts/yesterdayPractice'
import { useYesterdayPracticePath } from '@shared/useYesterdayPracticePath'
import { consumePerfectSolveIntro } from '@shared-contracts/perfectSolveIntro'
import { safeSetItem } from '@shared-contracts/safeStorage.js'
import {
  trackAnalyticsEvent,
  START_PUZZLE,
  COMPLETE_PUZZLE,
  UNDO_PUZZLE,
  RETRY_PUZZLE,
  PUZZLE_DIFFICULTY_TIERS,
} from '@shared-contracts/mixpanel.js'

/** After the last winning placement: 300ms pre-celebration + 800ms `celebrating-bug` (see `placeBug`). */
const SCURRY_SUITE_MODAL_AFTER_WIN_MS = 300 + 800 + 150
/** Bottom CTA text pulse starts after settle + celebration (see `placeBug` timeouts). */
const SCURRY_POST_WIN_CTA_PULSE_MS = 500 + 300 + 800 + 50
/** Keep the Bonus rotation independent from the Hard puzzle rotation. */
const SCURRY_BONUS_DAY_OFFSET = 11
/**
 * Rotation offsets for Medium and Hard. Puzzles were appended to the end of both tiers
 * (Medium 119 -> 127; Hard 134 -> 138 -> 175 -> 183 -> 184). The Medium offset keeps the puzzle
 * shown on 2026-12-03, and the days around it, as it was before that tier grew. Hard was shuffled
 * on 2026-12-04; the offset was later bumped so 2026-12-13 still shows the same Hard puzzle after
 * today's former Bonus was appended.
 */
const SCURRY_MEDIUM_DAY_OFFSET = 41
const SCURRY_HARD_DAY_OFFSET = 52

function getScurryDifficulty(idx: number): string {
  return idx === BONUS_SLOT ? 'bonus' : (PUZZLE_DIFFICULTY_TIERS[idx] ?? 'unknown')
}

const SCURRY_TUTORIAL_HINTS = [
  {
    idx: 0,
    message:
      'Tap a yellow square to place a bug in it.\nThe bug on the grid will scurry one square away.',
  },
  {
    idx: 1,
    message: 'This puzzle takes 2 bugs to solve.\nTry to get all bugs into the target squares.',
  },
  {
    idx: 3,
    message: 'One bug can push two bugs into target squares.',
  },
  {
    idx: 4,
    message: 'Use what you learned in the last puzzle to help you solve this one.',
  },
  {
    idx: 6,
    message: 'Bugs do not need to be placed next to other bugs.',
  },
  {
    idx: 8,
    message: 'If two bugs are side-by-side, pushing one into the other will move them both.',
  },
  {
    idx: 9,
    message: 'On daily puzzles, earn a ★ by solving without using an Undo or Reset.',
  },
]

// ── Replay URL parsing ───────────────────────────────────────────────────────

function parseMoves(raw: string | null | undefined): number[] {
  if (!raw) return []
  return raw
    .split(/[.,]/)
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 25)
}

function parseReplayParams(search: string): ReplayParams | null {
  const params = new URLSearchParams(search)
  const movesBySlot: Record<number, number[]> = {}
  let hasAny = false
  for (const [key, val] of params.entries()) {
    const m = key.match(/^m(\d+)$/)
    if (m && m[1] !== undefined) {
      const slot = parseInt(m[1], 10) - 1
      movesBySlot[slot] = parseMoves(val)
      hasAny = true
    }
  }
  if (!hasAny) {
    const movesRaw = (params.get('moves') || '').trim()
    if (!movesRaw) return null
    const pRaw = parseInt(params.get('p') || '1', 10)
    const slot = Number.isFinite(pRaw) ? pRaw - 1 : 0
    movesBySlot[slot] = parseMoves(movesRaw)
  }
  const delayRaw = parseInt(params.get('replayDelay') || '850', 10)
  const delayMs = Number.isFinite(delayRaw) && delayRaw >= 0 ? delayRaw : 850
  const dateRaw = (params.get('date') || '').trim()
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null
  return { movesBySlot, delayMs, dateKey }
}

// ── Daily puzzle selection ───────────────────────────────────────────────────

function getDailyPuzzles(forcedDateKey: string | null = null): {
  puzzles: (ScurryPuzzle | undefined)[]
  key: string
} {
  const key = forcedDateKey || getDailyKey()
  const dayIndex = getDayIndex(key)
  const easy = puzzleData.easy || []
  const medium = puzzleData.medium || []
  const hard = puzzleData.hard || []
  const bonus = puzzleData.bonus || []
  return {
    puzzles: [
      easy.length > 0 ? easy[dayIndex % easy.length] : undefined,
      medium.length > 0 ? medium[(dayIndex + SCURRY_MEDIUM_DAY_OFFSET) % medium.length] : undefined,
      hard.length > 0 ? hard[(dayIndex + SCURRY_HARD_DAY_OFFSET) % hard.length] : undefined,
      bonus.length > 0 ? bonus[(dayIndex + SCURRY_BONUS_DAY_OFFSET) % bonus.length] : undefined,
    ],
    key,
  }
}

// ── Completion tracking ──────────────────────────────────────────────────────
function loadCompletions(dateKey: string): boolean[] {
  return [0, 1, 2, BONUS_SLOT].map((i) => {
    const v = localStorage.getItem(`scurry:${dateKey}:${i}`)
    return v === '1' || v === '2'
  })
}

function loadPerfects(dateKey: string): boolean[] {
  return [0, 1, 2, BONUS_SLOT].map((i) => localStorage.getItem(`scurry:${dateKey}:${i}`) === '2')
}

function markComplete(dateKey: string, idx: number, isPerfect: boolean): void {
  const key = `scurry:${dateKey}:${idx}`
  const existing = localStorage.getItem(key)
  if (existing === '1' || existing === '2') return
  // Quota-safe: a full localStorage must not lose the win.
  safeSetItem(key, isPerfect ? '2' : '1')
}

function scurryWipKey(dateKey: string, idx: number): string {
  return `scurry:${dateKey}:${idx}:wip`
}

function scurryLevelFingerprint(level: ScurryLevel | null | undefined): string {
  if (!level) return ''
  return JSON.stringify({ t: level.targets, p: level.prePlaced, m: level.maxBugs })
}

function clearScurryWip(dateKey: string, idx: number): void {
  try {
    localStorage.removeItem(scurryWipKey(dateKey, idx))
  } catch {
    // ignore
  }
}

function loadScurryWip(
  dateKey: string,
  idx: number,
  level: ScurryLevel | null | undefined
): WipState | null {
  const fp = scurryLevelFingerprint(level)
  if (!fp) return null
  try {
    const raw = localStorage.getItem(scurryWipKey(dateKey, idx))
    if (!raw) return null
    const d = JSON.parse(raw)
    if (
      !d ||
      d.v !== 1 ||
      d.fp !== fp ||
      !Array.isArray(d.bugs) ||
      typeof d.bugsPlacedCount !== 'number' ||
      !Array.isArray(d.history)
    ) {
      return null
    }
    return {
      bugs: d.bugs,
      bugsPlacedCount: d.bugsPlacedCount,
      history: d.history,
      usedUndoOrReset: d.usedUndoOrReset,
    }
  } catch {
    return null
  }
}

function saveScurryWip(
  dateKey: string,
  idx: number,
  level: ScurryLevel | null | undefined,
  bugs: ScurryBug[],
  bugsPlacedCount: number,
  history: ScurryBug[][],
  usedUndoOrReset: boolean
): void {
  const fp = scurryLevelFingerprint(level)
  if (!fp) return
  // safeSetItem frees past-day resume boards if storage is full; never throws.
  safeSetItem(
    scurryWipKey(dateKey, idx),
    JSON.stringify({ v: 1, fp, bugs, bugsPlacedCount, history, usedUndoOrReset })
  )
}

// ── Bug component ────────────────────────────────────────────────────────────
interface BugProps {
  isMoving: boolean
  isFalling: boolean
  isCelebrating: boolean
  size?: number
}
const Bug = ({ isMoving, isFalling, isCelebrating, size = 42 }: BugProps) => (
  <div className={`${isFalling ? 'falling-bug' : ''} ${isCelebrating ? 'celebrating-bug' : ''}`}>
    <BugIconPuzzle size={size} className={isMoving ? 'moving-bug' : ''} />
  </div>
)

// ── Puzzle number boxes ──────────────────────────────────────────────────────
interface PuzzleBoxesProps {
  current: number
  completions: boolean[]
  perfects: boolean[]
  onChange: (idx: number) => void
  tierSlots?: number[]
  doneColor?: string
}
function PuzzleBoxes({
  current,
  completions,
  perfects,
  onChange,
  tierSlots = [0, 1, 2],
  doneColor = PUZZLE_SUITE_CORRECT_GREEN,
}: PuzzleBoxesProps) {
  return (
    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
      {tierSlots.map((i) => (
        <button
          key={i}
          type="button"
          onClick={() => onChange(i)}
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '6px',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: completions[i]
              ? doneColor
              : current === i
                ? PUZZLE_SUITE_INK
                : PUZZLE_SUITE_SURFACE_INCOMPLETE,
            color: completions[i] || current === i ? '#fff' : PUZZLE_SUITE_INK,
            fontWeight: 900,
            fontSize: '1.06rem',
            cursor: 'pointer',
            transition: 'all 0.2s',
            transform: current === i ? 'scale(1.1)' : 'scale(1)',
            transformOrigin: 'center center',
          }}
        >
          {completions[i] ? (
            perfects && perfects[i] ? (
              '★'
            ) : (
              '✓'
            )
          ) : i === BONUS_SLOT ? (
            '!'
          ) : (
            <DiceFace count={i + 1} size={20} />
          )}
        </button>
      ))}
    </div>
  )
}

// ── Main component ───────────────────────────────────────────────────────────
const Scurry = () => {
  const chrome = getGameChrome(GAME_KEYS.SCURRY)
  const todayKey = useMemo(() => getDailyKey(), [])
  // Query-param solution autoplay only (`?moves=` / `?m1=`); `/yesterday` is interactive practice.
  const replay = useMemo(() => {
    if (typeof window === 'undefined') return null
    return parseReplayParams(window.location.search)
  }, [])
  const roster = useMemo(() => buildTierRoster(puzzleData), [])
  const { curateMode, curateIdx, setCurateIdx, exitCurateHref } = useCurateModeFromRoster(roster)

  const usedUndoOrResetRef = useRef<boolean>(false)
  const boardVersionRef = useRef<number>(0)
  const settleTimeoutRef = useRef<number | null>(null)
  const ringFadeTimeoutRef = useRef<number | null>(null)
  const celebrateStartTimeoutRef = useRef<number | null>(null)
  const celebrateEndTimeoutRef = useRef<number | null>(null)
  const [mode, setMode] = useState<ScurryMode>((): ScurryMode => {
    if (replay || (typeof window !== 'undefined' && isYesterdayPracticePath())) return 'daily'
    return getInitialTutorialNav(GAME_KEYS.SCURRY, puzzleData.tutorial ?? []).mode as ScurryMode
  })
  const [tutorialIdx, setTutorialIdx] = useState<number>(
    () => getInitialTutorialNav(GAME_KEYS.SCURRY, puzzleData.tutorial ?? []).tutorialIdx
  )
  const [showCompletionModal, setShowCompletionModal] = useState(false)
  const [dailyIdx, setDailyIdx] = useState<number>(() => {
    const search = typeof window !== 'undefined' ? window.location.search : ''
    if (replay) {
      const fromUrl = parseHubDailyPuzzleIndexFromUrl(search)
      if (fromUrl != null) return fromUrl
      const slots = Object.keys(replay.movesBySlot)
        .map(Number)
        .sort((a, b) => a - b)
      return slots[0] ?? 0
    }
    if (typeof window !== 'undefined' && isYesterdayPracticePath()) {
      const pk = toPracticeStorageDateKey(getYesterdayCalendarKey())
      const first = nextIncompleteEnabledTierExcluding(GAME_KEYS.SCURRY, pk, -1)
      return first ?? clampDailyIndexToTierPrefs(GAME_KEYS.SCURRY, 0, undefined, pk) ?? 0
    }
    return resolveHubDailySlotWithPrefs(GAME_KEYS.SCURRY, getDailyKey(), search) ?? 0
  })

  const applyEnterYesterday = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    const pk = toPracticeStorageDateKey(getYesterdayCalendarKey())
    const first = nextIncompleteEnabledTierExcluding(GAME_KEYS.SCURRY, pk, -1)
    setDailyIdx(first ?? clampDailyIndexToTierPrefs(GAME_KEYS.SCURRY, 0, undefined, pk) ?? 0)
  }, [])
  const applyExitYesterday = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.SCURRY, 0, undefined, todayKey) ?? 0)
  }, [todayKey])
  const { viewingYesterday, exitToToday, toggleYesterday } = useYesterdayPracticePath({
    onEnter: applyEnterYesterday,
    onExit: applyExitYesterday,
  })

  const daily = useMemo(() => {
    if (replay?.dateKey) return getDailyPuzzles(replay.dateKey)
    if (replay) return getDailyPuzzles(null)
    return getDailyPuzzles(viewingYesterday ? getYesterdayCalendarKey() : todayKey)
  }, [replay, viewingYesterday, todayKey])
  const progressKey = viewingYesterday ? toPracticeStorageDateKey(daily.key) : daily.key
  const dateLabel = useMemo(
    () =>
      daily.key === 'curate'
        ? ''
        : viewingYesterday
          ? getYesterdayNavDateLabel(daily.key)
          : getDateLabel(daily.key),
    [viewingYesterday, daily.key]
  )

  const suitePrefsEpoch = useSuitePrefsEpoch()
  const [completions, setCompletions] = useState(() => loadCompletions(todayKey))
  const [perfects, setPerfects] = useState(() => loadPerfects(todayKey))
  // Practice (and live) unlock from the same progress key so Yesterday never
  // shows the bonus die from official Sunday completions.
  const bonusUnlocked = useMemo(() => {
    void completions
    void perfects
    return isBonusUnlocked(GAME_KEYS.SCURRY, progressKey)
  }, [progressKey, completions, perfects])
  const tierSlots = useMemo(() => {
    void suitePrefsEpoch
    const base = getEnabledTierIndices(GAME_KEYS.SCURRY)
    return bonusUnlocked ? [...base, BONUS_SLOT] : base
  }, [suitePrefsEpoch, bonusUnlocked])
  const canShareHub = useMemo(() => {
    void completions
    if (viewingYesterday) return false
    return hasShareableHubProgress(GAME_KEYS.SCURRY, todayKey)
  }, [todayKey, completions, viewingYesterday])
  const { hasSeenInstructions, showInstructions, setShowInstructions, closeInstructions } =
    useInstructionsGate('scurry:hasSeenInstructions', {
      openOnMount: !curateMode && !replay,
      completionStoragePrefix: 'scurry',
      initiallyClosed: curateMode || !!replay,
    })
  const [showStats, setShowStats] = useState(false)
  const [curateCopyHint, setCurateCopyHint] = useState<string | null>(null)
  const [showPerfectSolveIntro, setShowPerfectSolveIntro] = useState(false)
  const allDailyDoneCompletionRef = useRef<boolean | null>(null)
  const bonusUnlockedModalRef = useRef<boolean | null>(null)
  const bonusCompleteModalRef = useRef<boolean | null>(null)
  const pendingCompletionModalRef = useRef<number | null>(null)
  useE2EStateOverride({ onCompleted: () => setShowCompletionModal(true) })

  const [tutorialHintsDismissed, setTutorialHintsDismissed] = useState<Record<number, boolean>>(
    () => Object.fromEntries(SCURRY_TUTORIAL_HINTS.map(({ idx }) => [idx, false]))
  )

  useEffect(() => {
    if (!curateMode) persistTutorialResumeState(GAME_KEYS.SCURRY, mode, tutorialIdx)
  }, [curateMode, mode, tutorialIdx])

  useEffect(() => {
    if (pendingCompletionModalRef.current != null) {
      window.clearTimeout(pendingCompletionModalRef.current)
      pendingCompletionModalRef.current = null
    }
    setCompletions(loadCompletions(progressKey))
    setPerfects(loadPerfects(progressKey))
    allDailyDoneCompletionRef.current = isSuiteCompleteForPrefs(GAME_KEYS.SCURRY, progressKey)
    bonusUnlockedModalRef.current = isBonusUnlocked(GAME_KEYS.SCURRY, progressKey)
    bonusCompleteModalRef.current = isBonusComplete(GAME_KEYS.SCURRY, progressKey)
  }, [progressKey])

  // Don't pop the previous puzzle's success modal over the one the player moved to (e.g. Bonus).
  useEffect(() => {
    if (pendingCompletionModalRef.current != null) {
      window.clearTimeout(pendingCompletionModalRef.current)
      pendingCompletionModalRef.current = null
    }
  }, [dailyIdx])

  useEffect(() => {
    if (curateMode || mode !== 'daily' || viewingYesterday) return
    persistHubDailySlot(GAME_KEYS.SCURRY, daily.key, dailyIdx)
  }, [curateMode, mode, daily.key, dailyIdx, viewingYesterday])

  useEffect(() => {
    if (replay) return
    if (curateMode || mode !== 'daily') return
    const c: number =
      clampDailyIndexToTierPrefs(GAME_KEYS.SCURRY, dailyIdx, undefined, progressKey) ?? 0
    if (c !== dailyIdx) queueMicrotask(() => setDailyIdx(c))
  }, [replay, curateMode, mode, suitePrefsEpoch, dailyIdx, progressKey, bonusUnlocked])

  useEffect(() => {
    if (curateMode || mode !== 'daily' || viewingYesterday) return
    trackAnalyticsEvent(START_PUZZLE, 'scurry', getScurryDifficulty(dailyIdx))
  }, [dailyIdx, mode, curateMode, viewingYesterday])

  const [bugs, setBugs] = useState<ScurryBug[]>([])
  const [bugsPlacedCount, setBugsPlacedCount] = useState(0)
  const [isAnimating, setIsAnimating] = useState(false)
  const [isCelebrating, setIsCelebrating] = useState(false)
  const [scurryPostWinCtaAttention, setScurryPostWinCtaAttention] = useState(false)
  const [history, setHistory] = useState<ScurryBug[][]>([])
  const [lastPlacedSquare, setLastPlacedSquare] = useState<number | null>(null)
  const placeBugRef = useRef<((sq: number) => void) | null>(null)

  const clearPendingAnimationTimeouts = useCallback(() => {
    if (settleTimeoutRef.current != null) {
      window.clearTimeout(settleTimeoutRef.current)
      settleTimeoutRef.current = null
    }
    if (ringFadeTimeoutRef.current != null) {
      window.clearTimeout(ringFadeTimeoutRef.current)
      ringFadeTimeoutRef.current = null
    }
    if (celebrateStartTimeoutRef.current != null) {
      window.clearTimeout(celebrateStartTimeoutRef.current)
      celebrateStartTimeoutRef.current = null
    }
    if (celebrateEndTimeoutRef.current != null) {
      window.clearTimeout(celebrateEndTimeoutRef.current)
      celebrateEndTimeoutRef.current = null
    }
  }, [])

  const level = useMemo<ScurryLevel | null | undefined>(() => {
    if (curateMode) return roster[curateIdx]?.puzzle
    if (mode === 'tutorial') return puzzleData.tutorial[tutorialIdx]
    const raw = daily.puzzles[dailyIdx]
    return applyScurryDailyPresentation(raw, daily.key, dailyIdx)
  }, [curateMode, curateIdx, roster, mode, tutorialIdx, dailyIdx, daily])

  const applyFreshBoard = useCallback(() => {
    if (!level) return
    boardVersionRef.current += 1
    clearPendingAnimationTimeouts()
    const initial: ScurryBug[] = level.prePlaced.map((sq, i) => ({
      id: `pre-${i}-${Date.now()}`,
      square: sq,
      isMoving: false,
      isFalling: false,
      virtualPos: null,
    }))
    setBugs(initial)
    setBugsPlacedCount(0)
    setHistory([])
    setIsAnimating(false)
    setIsCelebrating(false)
    setLastPlacedSquare(null)
  }, [clearPendingAnimationTimeouts, level])

  const resetLevel = useCallback(() => {
    if (curateMode) clearScurryWip('curate', curateIdx)
    else if (mode === 'daily') clearScurryWip(progressKey, dailyIdx)
    applyFreshBoard()
    // Need to resave after applying fresh board to persist `usedUndoOrReset`.
    if (curateMode) {
      saveScurryWip(
        'curate',
        curateIdx,
        level,
        bugs,
        bugsPlacedCount,
        history,
        usedUndoOrResetRef.current
      )
    } else if (mode === 'daily') {
      saveScurryWip(
        progressKey,
        dailyIdx,
        level,
        bugs,
        bugsPlacedCount,
        history,
        usedUndoOrResetRef.current
      )
    }
  }, [
    curateMode,
    curateIdx,
    mode,
    progressKey,
    dailyIdx,
    applyFreshBoard,
    level,
    bugs,
    bugsPlacedCount,
    history,
  ])

  useEffect(() => {
    boardVersionRef.current += 1
    clearPendingAnimationTimeouts()

    if (replay) {
      clearScurryWip(progressKey, dailyIdx)
      queueMicrotask(() => {
        applyFreshBoard()
        usedUndoOrResetRef.current = false
      })
      return
    }
    if (curateMode) {
      const loaded = loadScurryWip('curate', curateIdx, level)
      if (loaded) {
        queueMicrotask(() => {
          setBugs(loaded.bugs)
          setBugsPlacedCount(loaded.bugsPlacedCount)
          setHistory(loaded.history)
          setIsAnimating(false)
          setIsCelebrating(false)
          usedUndoOrResetRef.current = loaded.usedUndoOrReset || false
        })
        return
      }
      queueMicrotask(() => {
        applyFreshBoard()
        usedUndoOrResetRef.current = false
      })
      return
    }
    if (mode === 'tutorial') {
      queueMicrotask(() => {
        applyFreshBoard()
        usedUndoOrResetRef.current = false
      })
      return
    }
    const loaded = loadScurryWip(progressKey, dailyIdx, level)
    if (loaded) {
      queueMicrotask(() => {
        setBugs(loaded.bugs)
        setBugsPlacedCount(loaded.bugsPlacedCount)
        setHistory(loaded.history)
        setIsAnimating(false)
        setIsCelebrating(false)
        usedUndoOrResetRef.current = loaded.usedUndoOrReset || false
      })
      return
    }
    queueMicrotask(() => {
      applyFreshBoard()
      usedUndoOrResetRef.current = false
    })
  }, [
    curateMode,
    curateIdx,
    mode,
    tutorialIdx,
    progressKey,
    dailyIdx,
    level,
    applyFreshBoard,
    clearPendingAnimationTimeouts,
    replay,
  ])

  useEffect(() => {
    return () => {
      clearPendingAnimationTimeouts()
    }
  }, [clearPendingAnimationTimeouts])

  useEffect(() => {
    if (replay) return
    if (!level || isAnimating) return
    if (curateMode) {
      saveScurryWip(
        'curate',
        curateIdx,
        level,
        bugs,
        bugsPlacedCount,
        history,
        usedUndoOrResetRef.current
      )
      return
    }
    if (mode !== 'daily') return
    saveScurryWip(
      progressKey,
      dailyIdx,
      level,
      bugs,
      bugsPlacedCount,
      history,
      usedUndoOrResetRef.current
    )
  }, [
    replay,
    curateMode,
    curateIdx,
    mode,
    progressKey,
    dailyIdx,
    level,
    bugs,
    bugsPlacedCount,
    history,
    isAnimating,
  ])

  useEffect(() => {
    const filled =
      (level?.targets?.length ?? 0) > 0 &&
      (level?.targets.every((t) => bugs.some((b) => b.square === t)) ?? false)
    if (!filled) {
      queueMicrotask(() => setScurryPostWinCtaAttention(false))
      return
    }
    const tid = window.setTimeout(
      () => setScurryPostWinCtaAttention(true),
      SCURRY_POST_WIN_CTA_PULSE_MS
    )
    return () => clearTimeout(tid)
  }, [level, bugs])

  const allTargetsFilled =
    (level?.targets.length ?? 0) > 0 &&
    (level?.targets.every((t) => bugs.some((b) => b.square === t)) ?? false)

  const bugsLeft = Math.max(0, (level?.maxBugs ?? 0) - bugsPlacedCount)
  const isOutOfBugs = bugsPlacedCount >= (level?.maxBugs ?? 0) && !allTargetsFilled

  const getPos = (sq: number): { row: number; col: number } => ({
    row: Math.floor((sq - 1) / 5),
    col: (sq - 1) % 5,
  })
  const getSq = (r: number, c: number): number | null =>
    r < 0 || r > 4 || c < 0 || c > 4 ? null : r * 5 + c + 1

  const resolveScurry = (clickSq: number, currentBugs: ScurryBug[]): ScurryBug[] => {
    const workingBugs: ScurryBug[] = currentBugs.map((b) => ({ ...b }))
    const cp = getPos(clickSq)
    const neighbors = workingBugs.filter((b) => {
      const bp = getPos(b.square)
      return Math.abs(bp.row - cp.row) <= 1 && Math.abs(bp.col - cp.col) <= 1
    })
    neighbors.forEach((neighbor) => {
      const np = getPos(neighbor.square)
      const dr = np.row - cp.row,
        dc = np.col - cp.col
      const chain: ScurryBug[] = []
      let target: ScurryBug | undefined = neighbor
      while (target) {
        chain.push(target)
        const tp = getPos(target.square)
        const nextSq = getSq(tp.row + dr, tp.col + dc)
        target = workingBugs.find((b) => b.square === nextSq && !chain.includes(b))
      }
      chain.reverse().forEach((b) => {
        const bp = getPos(b.square)
        const nr = bp.row + dr,
          nc = bp.col + dc
        const nextSq = getSq(nr, nc)
        b.square = nextSq || -100
        b.virtualPos = { row: nr, col: nc }
        b.isFalling = !nextSq
        b.isMoving = true
      })
    })
    return workingBugs
  }

  const placeBug = (square: number): void => {
    if (isAnimating || isCelebrating) return
    if (bugsPlacedCount >= (level?.maxBugs ?? 0)) return
    if (bugs.some((b) => b.square === square)) return

    const placementBoardVersion = boardVersionRef.current
    setHistory((prev) => [...prev, bugs.map((b) => ({ ...b }))])
    setLastPlacedSquare(square)
    if (ringFadeTimeoutRef.current != null) {
      window.clearTimeout(ringFadeTimeoutRef.current)
      ringFadeTimeoutRef.current = null
    }
    ringFadeTimeoutRef.current = window.setTimeout(() => {
      if (placementBoardVersion !== boardVersionRef.current) return
      setLastPlacedSquare(null)
      ringFadeTimeoutRef.current = null
    }, 1000)
    setIsAnimating(true)

    const scurriedBugs = resolveScurry(square, bugs)
    const newBug: ScurryBug = {
      id: Date.now(),
      square,
      isMoving: false,
      isFalling: false,
      virtualPos: null,
    }
    const updatedBugs = [...scurriedBugs, newBug]
    setBugs(updatedBugs)
    setBugsPlacedCount((prev) => prev + 1)

    settleTimeoutRef.current = window.setTimeout(() => {
      if (placementBoardVersion !== boardVersionRef.current) return
      const finalBugs = updatedBugs
        .filter((b) => !b.isFalling)
        .map((b) => ({ ...b, isMoving: false, virtualPos: null }))
      setBugs(finalBugs)
      setIsAnimating(false)

      const won =
        !!level &&
        level.targets.length > 0 &&
        level.targets.every((t) => finalBugs.some((b) => b.square === t))
      if (won) {
        if (mode === 'daily') {
          const completionKey = `scurry:${progressKey}:${dailyIdx}`
          const prevCompletion = localStorage.getItem(completionKey)
          const isPerfect = !usedUndoOrResetRef.current
          markComplete(progressKey, dailyIdx, isPerfect)
          if (
            !curateMode &&
            !viewingYesterday &&
            dailyIdx === BONUS_SLOT &&
            prevCompletion !== '1' &&
            prevCompletion !== '2'
          ) {
            finalizeBonusGameTimer(GAME_KEYS.SCURRY, todayKey)
          }
          if (
            !curateMode &&
            !viewingYesterday &&
            isPerfect &&
            prevCompletion !== '1' &&
            prevCompletion !== '2' &&
            !isSuiteCompleteForPrefs(GAME_KEYS.SCURRY, progressKey) &&
            consumePerfectSolveIntro(GAME_KEYS.SCURRY)
          ) {
            setShowPerfectSolveIntro(true)
          }
          if (!curateMode && !viewingYesterday)
            trackAnalyticsEvent(COMPLETE_PUZZLE, 'scurry', getScurryDifficulty(dailyIdx))
          setCompletions(loadCompletions(progressKey))
          setPerfects(loadPerfects(progressKey))
        }
        celebrateStartTimeoutRef.current = window.setTimeout(() => {
          if (placementBoardVersion !== boardVersionRef.current) return
          setIsCelebrating(true)
          celebrateEndTimeoutRef.current = window.setTimeout(() => {
            if (placementBoardVersion !== boardVersionRef.current) return
            setIsCelebrating(false)
            celebrateEndTimeoutRef.current = null
          }, 800)
          celebrateStartTimeoutRef.current = null
        }, 300)
      }
      settleTimeoutRef.current = null
    }, 350)
  }

  useEffect(() => {
    placeBugRef.current = placeBug
  })

  const solutionPlaybackActive = (curateMode || viewingYesterday) && !replay
  const solutionSteps = useMemo(() => {
    if (!solutionPlaybackActive || !level) return []
    if (curateMode) return parseScurrySolutionSquares(level.solution)
    // Daily presentation remaps cells but not the ledger solution string — solve the board.
    return solvePuzzle(level) ?? []
  }, [solutionPlaybackActive, curateMode, level])

  const {
    playbackStatus,
    playbackEnabled,
    togglePlayback,
    noteManualInteraction,
    stopPlayback,
  } = useScurrySolutionPlayback({
    active: solutionPlaybackActive,
    stepCount: solutionSteps.length,
    resetKey: curateMode ? curateIdx : `${progressKey}:${dailyIdx}`,
    isInitial: history.length === 0 && !allTargetsFilled,
    bugsPlacedCount,
    isAnimating,
    isCelebrating,
    onPlaceNext: (stepIndex) => {
      const sq = solutionSteps[stepIndex]
      if (sq === undefined) return
      placeBugRef.current?.(sq)
    },
  })

  // Ring during query-param replay, curate, and Yesterday practice.
  const showLastPlacedRing =
    lastPlacedSquare != null &&
    (Boolean(replay) || curateMode || viewingYesterday || playbackStatus !== 'off')

  const replayMoves = useMemo(() => replay?.movesBySlot[dailyIdx] ?? [], [replay, dailyIdx])

  useEffect(() => {
    if (!replay || !level || replayMoves.length === 0) return
    if (isAnimating || isCelebrating) return
    if (bugsPlacedCount >= replayMoves.length) return
    const sq = replayMoves[bugsPlacedCount]
    if (sq === undefined || !Number.isInteger(sq)) return
    const delay = bugsPlacedCount === 0 ? 500 : replay.delayMs
    const tid = window.setTimeout(() => {
      placeBugRef.current?.(sq)
    }, delay)
    return () => clearTimeout(tid)
  }, [replay, level, replayMoves, bugsPlacedCount, isAnimating, isCelebrating])

  const disableUndo = useMemo(
    () => isAnimating || isCelebrating || history.length === 0,
    [isAnimating, isCelebrating, history]
  )

  const undo = (): void => {
    noteManualInteraction()
    usedUndoOrResetRef.current = true
    if (disableUndo) return
    const prev = history[history.length - 1]
    if (!prev) return
    trackAnalyticsEvent(UNDO_PUZZLE, 'scurry', getScurryDifficulty(dailyIdx))
    setBugs(prev)
    setHistory((h) => h.slice(0, -1))
    setBugsPlacedCount((c) => c - 1)
    setLastPlacedSquare(null)
    if (curateMode) {
      saveScurryWip(
        'curate',
        curateIdx,
        level,
        bugs,
        bugsPlacedCount,
        history,
        usedUndoOrResetRef.current
      )
    } else if (mode === 'daily') {
      saveScurryWip(
        progressKey,
        dailyIdx,
        level,
        bugs,
        bugsPlacedCount,
        history,
        usedUndoOrResetRef.current
      )
    }
  }

  const base = import.meta.env.BASE_URL

  const handlePrimaryClick = () => {
    if (allTargetsFilled) {
      if (curateMode) {
        clearScurryWip('curate', curateIdx)
        if (curateIdx < roster.length - 1) setCurateIdx((j) => j + 1)
        return
      }
      if (mode === 'daily') clearScurryWip(progressKey, dailyIdx)
      if (mode === 'tutorial') {
        if (tutorialIdx < puzzleData.tutorial.length - 1) setTutorialIdx((i) => i + 1)
        else {
          exitToToday()
        }
      } else if (mode === 'daily') {
        if (
          isSuiteCompleteForPrefs(GAME_KEYS.SCURRY, progressKey) &&
          isBonusUnlocked(GAME_KEYS.SCURRY, progressKey) &&
          !completions[BONUS_SLOT]
        ) {
          setDailyIdx(BONUS_SLOT)
        } else {
          const nextUnsolved = nextIncompleteEnabledTierExcluding(
            GAME_KEYS.SCURRY,
            progressKey,
            dailyIdx
          )
          if (nextUnsolved !== null) setDailyIdx(nextUnsolved)
        }
      }
    } else if (isOutOfBugs) {
      usedUndoOrResetRef.current = true
      if (!viewingYesterday)
        trackAnalyticsEvent(RETRY_PUZZLE, 'scurry', getScurryDifficulty(dailyIdx))
      resetLevel()
    }
  }

  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    const done = isSuiteCompleteForPrefs(GAME_KEYS.SCURRY, progressKey)
    const unlocked = isBonusUnlocked(GAME_KEYS.SCURRY, progressKey)
    // Storage, not `completions` state: state lags one render after switching days.
    const bonusDoneNow = isBonusComplete(GAME_KEYS.SCURRY, progressKey)
    const primed =
      allDailyDoneCompletionRef.current !== null &&
      bonusUnlockedModalRef.current !== null &&
      bonusCompleteModalRef.current !== null

    if (primed) {
      const lateBonusUnlock =
        unlocked && !bonusUnlockedModalRef.current && allDailyDoneCompletionRef.current === true
      const suiteJustFinished = done && !allDailyDoneCompletionRef.current
      const bonusJustFinished = bonusDoneNow && !bonusCompleteModalRef.current
      if (lateBonusUnlock || suiteJustFinished || bonusJustFinished) {
        if (pendingCompletionModalRef.current != null) {
          window.clearTimeout(pendingCompletionModalRef.current)
        }
        pendingCompletionModalRef.current = window.setTimeout(() => {
          pendingCompletionModalRef.current = null
          setShowCompletionModal(true)
        }, SCURRY_SUITE_MODAL_AFTER_WIN_MS)
      }
    }

    allDailyDoneCompletionRef.current = done
    bonusUnlockedModalRef.current = unlocked
    bonusCompleteModalRef.current = bonusDoneNow
  }, [curateMode, mode, completions, perfects, progressKey, suitePrefsEpoch])

  const suiteDone = isSuiteCompleteForPrefs(GAME_KEYS.SCURRY, progressKey)
  const bonusDone = !!completions[BONUS_SLOT]
  const primaryLabel = allTargetsFilled
    ? curateMode
      ? curateIdx < roster.length - 1
        ? CTA_LABELS.NEXT_PUZZLE
        : null
      : mode === 'tutorial'
        ? tutorialIdx < puzzleData.tutorial.length - 1
          ? CTA_LABELS.NEXT_PUZZLE
          : CTA_LABELS.PLAY_TODAY
        : mode === 'daily'
          ? suiteDone
            ? bonusUnlocked && !bonusDone
              ? CTA_LABELS.BONUS_PUZZLE
              : CTA_LABELS.ALL_PUZZLES
            : CTA_LABELS.NEXT_PUZZLE
          : null
    : isOutOfBugs
      ? 'Retry Puzzle'
      : null

  useSuiteCompletionTimer(GAME_KEYS.SCURRY, todayKey, {
    countingUnsolvedPuzzle:
      !curateMode &&
      !viewingYesterday &&
      mode === 'daily' &&
      dailyIdx !== BONUS_SLOT &&
      !completions[dailyIdx] &&
      !allTargetsFilled,
  })

  useBonusCompletionTimer(GAME_KEYS.SCURRY, todayKey, {
    countingUnsolvedBonus:
      !curateMode &&
      !viewingYesterday &&
      mode === 'daily' &&
      dailyIdx === BONUS_SLOT &&
      !completions[BONUS_SLOT] &&
      !allTargetsFilled,
  })

  const goHome = useHubNavigate()

  const goToBonusPuzzle = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    setDailyIdx(BONUS_SLOT)
  }, [])

  const handleStatsClick = useCallback(() => {
    if (curateMode) {
      const entry = roster[curateIdx]
      if (!entry || !level) return
      const text = formatCurateClipboard('scurry', entry.tier, entry.indexInTier + 1, level)
      void navigator.clipboard.writeText(text).then(
        () => {
          setCurateCopyHint('Copied puzzle id')
          window.setTimeout(() => setCurateCopyHint(null), 2500)
        },
        () => {
          setCurateCopyHint('Copy failed')
          window.setTimeout(() => setCurateCopyHint(null), 2500)
        }
      )
      return
    }
    setShowStats(true)
  }, [curateMode, roster, curateIdx, level])

  return (
    <div className="game-container scurry">
      <TopBar
        title={chrome.title}
        onHome={() => {
          goHome()
        }}
        puzzleChrome={{
          gameKey: GAME_KEYS.SCURRY,
          onStats: handleStatsClick,
          onHelp: () => setShowInstructions(true),
          onTutorial: () => {
            exitToToday()
            setMode('tutorial')
            setTutorialIdx(0)
          },
          hasTutorial: (puzzleData.tutorial?.length ?? 0) > 0,
          showYesterdayToggle: !curateMode && mode === 'daily' && !replay,
          viewingYesterday,
          onToggleYesterday: toggleYesterday,
        }}
      />
      <CurateCopyToast message={curateCopyHint} />

      {/* INFO BAR */}
      {curateMode ? (
        <CurateLevelNav
          exitCurateHref={exitCurateHref}
          curateIdx={curateIdx}
          setCurateIdx={setCurateIdx}
          roster={roster}
          puzzleData={puzzleData}
          metricsSlot={
            <>
              <span className="stats-label">Bugs</span>
              <span className="stats-num">{bugsLeft}</span>
            </>
          }
          rightSlot={
            <YesterdaySolutionNavButton
              playbackEnabled={playbackEnabled}
              playbackStatus={playbackStatus}
              onTogglePlayback={togglePlayback}
              onReset={() => {
                stopPlayback()
                if (curateMode) clearScurryWip('curate', curateIdx)
                applyFreshBoard()
              }}
              canReset={history.length > 0 || allTargetsFilled}
            />
          }
        />
      ) : mode === 'tutorial' ? (
        <div className="level-nav">
          <div className="stats-group stats-group--left">
            <span className="stats-label">Bugs</span>
            <span className="stats-num">{bugsLeft}</span>
          </div>
          <div className="selector-group">
            <button
              className={`nav-arrow ${tutorialIdx === 0 ? 'disabled' : ''}`}
              onClick={() => {
                if (tutorialIdx > 0) setTutorialIdx((i) => i - 1)
              }}
            >
              ←
            </button>
            <div
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              <div className="level-label">
                <span className="sub">Tutorial</span>
                <span className="num">{tutorialIdx + 1}</span>
              </div>
              {SCURRY_TUTORIAL_HINTS.map(({ idx, message }) =>
                tutorialIdx === idx && !tutorialHintsDismissed[idx] ? (
                  <DismissibleHintToast
                    key={idx}
                    message={message}
                    align="center"
                    onDismiss={() => {
                      setTutorialHintsDismissed((d) => ({ ...d, [idx]: true }))
                    }}
                  />
                ) : null
              )}
            </div>
            <button
              className={`nav-arrow ${tutorialIdx === puzzleData.tutorial.length - 1 ? 'disabled' : ''}`}
              onClick={() => {
                if (tutorialIdx < puzzleData.tutorial.length - 1) setTutorialIdx((i) => i + 1)
              }}
            >
              →
            </button>
          </div>
          <div className="level-nav__right-slot">
            <button
              type="button"
              className="skip-link"
              onClick={() => exitToToday()}
            >
              {CTA_LABELS.SKIP_TUTORIAL}
            </button>
          </div>
        </div>
      ) : (
        <div className="level-nav">
          <div className="stats-group stats-group--left">
            <span className="stats-label">Bugs</span>
            <span className="stats-num">{bugsLeft}</span>
          </div>
          <div
            className="selector-group"
            style={{ flexDirection: 'column', gap: 'var(--level-nav-stack-gap)' }}
          >
            <div className="level-label" style={{ textAlign: 'center' }}>
              <span className="sub">{dateLabel}</span>
            </div>
            <div
              className="game-dice-share-anchor"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <PuzzleBoxes
                current={dailyIdx}
                completions={completions}
                perfects={perfects}
                onChange={setDailyIdx}
                tierSlots={tierSlots}
                doneColor={
                  viewingYesterday ? PUZZLE_SUITE_PRACTICE_BLUE : PUZZLE_SUITE_CORRECT_GREEN
                }
              />
            </div>
          </div>
          <div className="level-nav__right-slot">
            {viewingYesterday ? (
              <YesterdaySolutionNavButton
                playbackEnabled={playbackEnabled}
                playbackStatus={playbackStatus}
                onTogglePlayback={togglePlayback}
                onReset={() => {
                  stopPlayback()
                  clearScurryWip(progressKey, dailyIdx)
                  applyFreshBoard()
                }}
                canReset={history.length > 0 || allTargetsFilled}
              />
            ) : (
              <GameShareNavButton
                gameKey={GAME_KEYS.SCURRY}
                dateKey={todayKey}
                canShare={canShareHub}
              />
            )}
          </div>
        </div>
      )}

      {/* GAME BOARD */}
      <div className="game-stage" data-testid="game-board">
        <div id="canvas-wrapper" className="board-frame">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gridTemplateRows: 'repeat(5, 1fr)',
              width: '100%',
              height: '100%',
              position: 'absolute',
              top: 0,
              left: 0,
            }}
          >
            {[...Array(25)].map((_, i) => {
              const sq = i + 1
              const isTarget = level?.targets.includes(sq)
              const isLastPlaced = showLastPlacedRing && sq === lastPlacedSquare
              return (
                <div
                  key={sq}
                  onClick={() => {
                    if (replay) return
                    noteManualInteraction()
                    placeBug(sq)
                  }}
                  onTouchStart={(e) => {
                    if (replay) return
                    if (e.cancelable) e.preventDefault()
                    noteManualInteraction()
                    placeBug(sq)
                  }}
                  className={`grid-line ${isTarget ? 'target-square' : ''} ${isLastPlaced ? 'last-placed-square' : ''} ${i % 5 === 4 ? 'grid-line--edge-right' : ''} ${i >= 20 ? 'grid-line--edge-bottom' : ''}`}
                  style={{
                    position: 'relative',
                    cursor: replay ? 'default' : 'pointer',
                    padding: '5px',
                  }}
                />
              )
            })}
          </div>
          {bugs.map((bug) => {
            const pos = bug.virtualPos || getPos(bug.square)
            return (
              <div
                key={bug.id}
                className="bug-layer"
                style={{
                  left: `${pos.col * 20}%`,
                  top: `${pos.row * 20}%`,
                  width: '20%',
                  height: '20%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px',
                }}
              >
                <Bug
                  isMoving={bug.isMoving}
                  isFalling={bug.isFalling}
                  isCelebrating={isCelebrating && (level?.targets.includes(bug.square) ?? false)}
                />
              </div>
            )
          })}
        </div>
      </div>

      {/* BUTTONS */}
      <div className="button-tray" data-testid="game-tray">
        {replay ? (
          <>
            <button
              className="btn-secondary"
              onClick={() => {
                applyFreshBoard()
              }}
              disabled={isAnimating || bugsPlacedCount === 0}
            >
              Replay
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                window.location.href = window.location.pathname.replace(/\/yesterday\/?$/, '/')
              }}
            >
              Today&rsquo;s Puzzle
            </button>
          </>
        ) : (
          <>
            <button className="btn-secondary" onClick={undo} disabled={disableUndo}>
              Undo
            </button>
            <SmartRightButton
              primaryLabel={primaryLabel}
              primaryHref={
                primaryLabel === CTA_LABELS.ALL_PUZZLES ||
                primaryLabel === CTA_LABELS.ALL_PUZZLES_UPPER
                  ? base
                  : undefined
              }
              onPrimaryClick={handlePrimaryClick}
              attention={scurryPostWinCtaAttention}
              resetDisabled={history.length === 0}
              onReset={() => {
                noteManualInteraction()
                usedUndoOrResetRef.current = true
                resetLevel()
              }}
            />
          </>
        )}
      </div>

      {/* INSTRUCTIONS */}
      <SharedModalShell
        show={showInstructions}
        onClose={closeInstructions}
        intent={MODAL_INTENTS.INSTRUCTIONS}
      >
        <InstructionsTitle>Scurry</InstructionsTitle>
        <InstructionsBody>
          <InstructionsIcon>
            <BugIconPuzzle size={64} />
          </InstructionsIcon>
          <p>
            Fill highlighted squares with bugs. Placed bugs scurry their neighbors away by one
            square.
          </p>
        </InstructionsBody>
        <InstructionsActions>
          {!hasSeenInstructions ? (
            <button
              className="btn-primary"
              onClick={() => {
                closeInstructions()
                setMode('tutorial')
                setTutorialIdx(0)
              }}
            >
              {CTA_LABELS.PLAY_TUTORIAL_UPPER}
            </button>
          ) : (puzzleData.tutorial?.length ?? 0) > 0 ? (
            <>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  closeInstructions()
                  exitToToday()
                }}
              >
                {CTA_LABELS.PLAY_TODAYS_PUZZLES_UPPER}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  closeInstructions()
                  exitToToday()
                  setMode('tutorial')
                  setTutorialIdx(0)
                }}
              >
                {CTA_LABELS.PLAY_TUTORIAL_UPPER}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                closeInstructions()
                exitToToday()
              }}
            >
              {CTA_LABELS.PLAY_TODAYS_PUZZLES_UPPER}
            </button>
          )}
        </InstructionsActions>
      </SharedModalShell>

      <SimpleGameStatsModal
        show={showStats}
        onClose={() => setShowStats(false)}
        gameKey={GAME_KEYS.SCURRY}
        dailySuiteFooter={{
          dateKey: todayKey,
          completions: viewingYesterday ? loadCompletions(todayKey) : completions,
          perfects: viewingYesterday ? loadPerfects(todayKey) : perfects,
        }}
      />
      <SuiteGameCompletionModal
        show={showCompletionModal && !curateMode}
        onClose={() => setShowCompletionModal(false)}
        gameKey={GAME_KEYS.SCURRY}
        dateKey={daily.key}
        hubDiceCompletions={completions}
        hubDicePerfects={perfects}
        practiceMode={viewingYesterday}
        onTodaysPuzzle={exitToToday}
        bonusUnlocked={bonusUnlocked}
        bonusComplete={bonusDone}
        onBonusPuzzle={goToBonusPuzzle}
      />
      <PerfectSolveIntroModal
        show={showPerfectSolveIntro}
        onClose={() => setShowPerfectSolveIntro(false)}
        onNextPuzzle={(() => {
          const n = nextIncompleteEnabledTierExcluding(GAME_KEYS.SCURRY, progressKey, dailyIdx)
          return n == null
            ? undefined
            : () => {
                setDailyIdx(n)
                setShowPerfectSolveIntro(false)
              }
        })()}
      />
    </div>
  )
}

export default Scurry
