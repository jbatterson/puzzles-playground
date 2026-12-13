import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react'
import rawPuzzleData from './puzzles.js'
import '../../src/shared/gridBoard.css'
import './tumblebug.css'
import {
  DEFAULT_SIZE,
  clone,
  normalizePuzzleInput,
  getParPushes,
  pieceAtIn,
  pieceTypeClass,
  tryMove,
  findWalkPath,
  checkWon,
  puzzleFingerprint,
  initPlayState,
} from './engine.js'
import TopBar from '../../src/shared/TopBar.jsx'
import { isKeyboardUndo } from '../../src/shared/keyboardUndo.js'
import DiceFace from '../../src/shared/DiceFace.jsx'
import SharedModalShell from '../../src/shared/SharedModalShell.jsx'
import SimpleGameStatsModal from '../../src/shared/SimpleGameStatsModal.jsx'
import SuiteGameCompletionModal from '../../src/shared/SuiteGameCompletionModal.jsx'
import useSuiteCompletionTimer from '../../src/shared/useSuiteCompletionTimer.js'
import useBonusCompletionTimer from '../../src/shared/useBonusCompletionTimer.js'
import PlaygroundLinksModal from '../../src/shared/PlaygroundLinksModal.jsx'
import { finalizeBonusGameTimer } from '@shared-contracts/bonusCompletionTimer.js'
import { BONUS_SLOT, isBonusComplete, isBonusUnlocked } from '@shared-contracts/bonusPuzzle.js'
import { useYesterdayPracticePath } from '@shared/useYesterdayPracticePath'
import useInstructionsGate from '../../src/shared/useInstructionsGate.js'
import { MODAL_INTENTS } from '@shared-contracts/modalIntents.js'
import { GAME_KEYS, getGameChrome } from '@shared-contracts/gameChrome.js'
import { safeSetItem } from '@shared-contracts/safeStorage.js'
import {
  PUZZLE_SUITE_CORRECT_GREEN,
  PUZZLE_SUITE_INK,
  PUZZLE_SUITE_PRACTICE_BLUE,
  PUZZLE_SUITE_SURFACE_INCOMPLETE,
} from '@shared-contracts/chromeUi.js'
import { CTA_LABELS } from '@shared-contracts/ctaLabels.js'
import { persistHubDailySlot } from '@shared-contracts/hubEntry.js'
import {
  clampDailyIndexToTierPrefs,
  getEnabledTierIndices,
  isSuiteCompleteForPrefs,
  nextIncompleteEnabledTierExcluding,
  resolveHubDailySlotWithPrefs,
} from '@shared-contracts/suiteDashboardPreferences.js'
import useSuitePrefsEpoch from '../../src/shared/useSuitePrefsEpoch.js'
import {
  getInitialTutorialNav,
  persistTutorialResumeState,
} from '@shared-contracts/tutorialResume.js'
import { hasShareableHubProgress } from '@shared-contracts/hubSharePlaintext.js'
import GameShareNavButton from '../../src/shared/GameShareNavButton.jsx'
import YesterdaySolutionNavButton from '../../src/shared/YesterdaySolutionNavButton.jsx'
import TumblebugIcon from '../../src/shared/icons/TumblebugIcon.jsx'
import { SVG_TUMBLEBUG } from '../../src/shared/icons/tumblebugSvg.js'
import { buildTierRoster, formatCurateClipboard } from '../../src/shared/curateRoster.js'
import { useCurateModeFromRoster } from '../../src/shared/useCurateMode.js'
import { CurateCopyToast, CurateLevelNav } from '../../src/shared/CurateModeChrome.jsx'
import DismissibleHintToast from '../../src/shared/DismissibleHintToast.jsx'
import { useCurateSolutionPlayback } from '../../src/shared/useCurateSolutionPlayback.js'
import SmartRightButton from '../../src/shared/SmartRightButton.jsx'
import { getDailyKey, getDateLabel, getDayIndex } from '@shared-contracts/dailyPuzzleDate.js'
import {
  getYesterdayCalendarKey,
  getYesterdayNavDateLabel,
  isYesterdayPracticePath,
  toPracticeStorageDateKey,
} from '@shared-contracts/yesterdayPractice.js'

const TUMBLEBUG_MAX_CELL_PX = 80
const TUMBLEBUG_SUITE_MODAL_MS = 500
const MAX_PUSH_DISPLAY = 99
/** Match `.player-layer` CSS transition so each walk step eases into the next. */
const WALK_STEP_MS = 90
const TUMBLEBUG_TUTORIAL_HINT_MOVE_KEYBOARD =
  'Use the arrow keys to move the beetle. Roll the ball to the hole. You can push blocks out of the way.'
const TUMBLEBUG_TUTORIAL_HINT_MOVE_TOUCH =
  'Swipe to move the beetle. Roll the ball to the hole. You can push blocks out of the way.'
const TUMBLEBUG_TUTORIAL_HINT_WALK_KEYBOARD =
  'Use WASD if you prefer. Clicking on any square you can reach walks you there automatically.'
const TUMBLEBUG_TUTORIAL_HINT_WALK_TOUCH =
  'Clicking any square you can reach walks you there automatically.'
const TUMBLEBUG_TUTORIAL_HINT_STUCK =
  'Careful! The wrong push can leave you stuck.'
const TUMBLEBUG_TUTORIAL_HINT_STUCK_KEYBOARD =
  `${TUMBLEBUG_TUTORIAL_HINT_STUCK} Use Z to undo.`
const TUMBLEBUG_TUTORIAL_HINT_CHAIN =
  'Moving one block can let you move another.'
const TUMBLEBUG_TUTORIAL_HINT_ORDER =
  'Sometimes the key is knowing which block to move first.'
const TUMBLEBUG_TUTORIAL_HINT_DETOUR =
  "Sometimes you'll need to push the ball away from the hole."
const TUMBLEBUG_TUTORIAL_HINT_PLAN =
  'Plan ahead. Think about where pieces can go to get out of each other\'s way.'
const TUMBLEBUG_TUTORIAL_HINT_STEP =
  'You can walk over the hole.'
const TUMBLEBUG_TUTORIAL_HINT_COVER =
  'You can push blocks to cover the hole.'
const TUMBLEBUG_TUTORIAL_HINT_BALL =
  'Sometimes the ball feels like the biggest obstacle.'
const TUMBLEBUG_TUTORIAL_HINT_STAR =
  'On daily puzzles, earn a ★ by solving a puzzle in the minimum number of moves.'

/** Phones and tablets. A touchscreen laptop with a pointer still gets the keyboard hint. */
function isTouchPrimaryDevice() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches
}

const SWIPE_THRESHOLD_PX = 36
/** Dominant axis must beat the other by this ratio so diagonal flicks don't pick the wrong way. */
const SWIPE_AXIS_RATIO = 1.2

function normalizeTier(data) {
  const out = {}
  for (const tier of ['tutorial', 'easy', 'medium', 'hard', 'bonus']) {
    out[tier] = (data[tier] || []).map((p) => normalizePuzzleInput(p, true))
  }
  return out
}

const puzzleData = normalizeTier(rawPuzzleData)

/** Shift rotations so the 2026-10-11 daily puzzles stayed put after the pools were re-curated. */
const EASY_DAY_OFFSET = 119
const MEDIUM_DAY_OFFSET = 465
const HARD_DAY_OFFSET = 60
/** Offset bonus cycle relative to hard. */
const BONUS_DAY_OFFSET = 56

function getDailyPuzzles(dateKey = getDailyKey()) {
  const key = dateKey
  const dayIndex = getDayIndex(key)
  const easy = puzzleData.easy || []
  const medium = puzzleData.medium || []
  const hard = puzzleData.hard || []
  const bonus = puzzleData.bonus || []
  return {
    puzzles: [
      easy[(dayIndex + EASY_DAY_OFFSET) % easy.length],
      medium[(dayIndex + MEDIUM_DAY_OFFSET) % medium.length],
      hard[(dayIndex + HARD_DAY_OFFSET) % hard.length],
      bonus.length ? bonus[(dayIndex + BONUS_DAY_OFFSET) % bonus.length] : null,
    ],
    key,
  }
}

function loadCompletions(dateKey) {
  return [0, 1, 2, 3].map((i) =>
    ['1', '2'].includes(localStorage.getItem(`tumblebug:${dateKey}:${i}`))
  )
}

function loadPerfects(dateKey) {
  return [0, 1, 2, 3].map((i) => localStorage.getItem(`tumblebug:${dateKey}:${i}`) === '2')
}

function getStoredPushCount(dateKey, idx) {
  const v = localStorage.getItem(`tumblebug:${dateKey}:${idx}:moves`)
  return v != null ? parseInt(v, 10) : null
}

function savePushCount(dateKey, idx, pushes) {
  try {
    safeSetItem(
      `tumblebug:${dateKey}:${idx}:moves`,
      String(Math.min(pushes, MAX_PUSH_DISPLAY))
    )
  } catch {
    // ignore
  }
}

function markComplete(dateKey, idx, pushesThisRun, puzzleMinPushes) {
  try {
    const hitMin =
      puzzleMinPushes != null &&
      Number.isFinite(puzzleMinPushes) &&
      pushesThisRun === puzzleMinPushes
    const starWorthy = hitMin
    const key = `tumblebug:${dateKey}:${idx}`
    const existing = localStorage.getItem(key)
    const storedPushes = getStoredPushCount(dateKey, idx)
    if (existing !== '1' && existing !== '2') {
      safeSetItem(key, starWorthy ? '2' : '1')
      savePushCount(dateKey, idx, pushesThisRun)
    } else if (storedPushes != null && pushesThisRun < storedPushes) {
      safeSetItem(key, starWorthy ? '2' : '1')
      savePushCount(dateKey, idx, pushesThisRun)
    } else if (existing === '1' && hitMin) {
      safeSetItem(key, '2')
    }
  } catch {
    // ignore quota / private mode — avoid crashing the game page
  }
}

function loadMoveCounts(dateKey) {
  return [0, 1, 2, 3].map((i) => {
    const v = localStorage.getItem(`tumblebug:${dateKey}:${i}:moves`)
    return v != null ? parseInt(v, 10) : null
  })
}

const GAME_STATE_VERSION = 1

function storageKeyGameState(dateKey, puzzleIndex) {
  return `tumblebug:${dateKey}:${puzzleIndex}:gameState`
}

function loadGameState(dateKey, puzzleIndex, data) {
  try {
    const raw = localStorage.getItem(storageKeyGameState(dateKey, puzzleIndex))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== GAME_STATE_VERSION) return null
    if (parsed.fp !== puzzleFingerprint(data)) return null
    if (!Array.isArray(parsed.pieces) || !Array.isArray(parsed.history)) return null
    if (!parsed.player || !parsed.ball) return null
    return parsed
  } catch {
    return null
  }
}

function saveGameState(dateKey, puzzleIndex, data, play, history, pushes, solved) {
  try {
    if (!data || !play) return
    const payload = {
      version: GAME_STATE_VERSION,
      fp: puzzleFingerprint(data),
      pieces: play.pieces,
      player: play.player,
      ball: play.ball,
      history,
      pushes,
      solved: !!solved,
    }
    safeSetItem(storageKeyGameState(dateKey, puzzleIndex), JSON.stringify(payload))
  } catch {
    // ignore
  }
}

function clearGameState(dateKey, puzzleIndex) {
  try {
    localStorage.removeItem(storageKeyGameState(dateKey, puzzleIndex))
  } catch {
    // ignore
  }
}

function PuzzleBoxes({
  current,
  completions,
  perfects,
  moveCounts,
  onChange,
  tierSlots = [0, 1, 2],
  doneColor = PUZZLE_SUITE_CORRECT_GREEN,
}) {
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
            ) : moveCounts && moveCounts[i] != null ? (
              String(Math.min(moveCounts[i], MAX_PUSH_DISPLAY))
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

export default function Tumblebug() {
  const chrome = getGameChrome(GAME_KEYS.TUMBLEBUG)
  const todayKey = useMemo(() => getDailyKey(), [])
  const [mode, setMode] = useState(() => {
    if (typeof window !== 'undefined' && isYesterdayPracticePath()) return 'daily'
    return getInitialTutorialNav(GAME_KEYS.TUMBLEBUG, puzzleData.tutorial ?? []).mode
  })
  const [tutorialIdx, setTutorialIdx] = useState(
    () => getInitialTutorialNav(GAME_KEYS.TUMBLEBUG, puzzleData.tutorial ?? []).tutorialIdx
  )
  const [dailyIdx, setDailyIdx] = useState(() => {
    if (typeof window !== 'undefined' && isYesterdayPracticePath()) {
      const pk = toPracticeStorageDateKey(getYesterdayCalendarKey())
      const first = nextIncompleteEnabledTierExcluding(GAME_KEYS.TUMBLEBUG, pk, -1)
      return first ?? clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, pk) ?? 0
    }
    return resolveHubDailySlotWithPrefs(
      GAME_KEYS.TUMBLEBUG,
      getDailyKey(),
      typeof window !== 'undefined' ? window.location.search : ''
    )
  })
  const [showCompletionModal, setShowCompletionModal] = useState(false)

  const applyEnterYesterday = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    const pk = toPracticeStorageDateKey(getYesterdayCalendarKey())
    const first = nextIncompleteEnabledTierExcluding(GAME_KEYS.TUMBLEBUG, pk, -1)
    setDailyIdx(first ?? clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, pk) ?? 0)
  }, [])
  const applyExitYesterday = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, todayKey) ?? 0)
  }, [todayKey])
  const { viewingYesterday, exitToToday, toggleYesterday } = useYesterdayPracticePath({
    onEnter: applyEnterYesterday,
    onExit: applyExitYesterday,
  })

  const daily = useMemo(
    () => getDailyPuzzles(viewingYesterday ? getYesterdayCalendarKey() : todayKey),
    [viewingYesterday, todayKey]
  )
  const progressKey = viewingYesterday ? toPracticeStorageDateKey(daily.key) : daily.key
  const dateLabel = useMemo(
    () => (viewingYesterday ? getYesterdayNavDateLabel(daily.key) : getDateLabel(daily.key)),
    [viewingYesterday, daily.key]
  )
  const roster = useMemo(() => buildTierRoster(puzzleData), [])
  const { curateMode, curateIdx, setCurateIdx, exitCurateHref } = useCurateModeFromRoster(roster)

  const wrapperRef = useRef(null)
  const dailyKeyRef = useRef(daily.key)
  const progressKeyRef = useRef(progressKey)
  const dailyIdxRef = useRef(0)
  const modeRef = useRef('daily')
  const curateModeRef = useRef(false)
  const curateIdxRef = useRef(0)

  const [tutorialHintMoveDismissed, setTutorialHintMoveDismissed] = useState(false)
  const [tutorialHintWalkDismissed, setTutorialHintWalkDismissed] = useState(false)
  const [tutorialHintStuckDismissed, setTutorialHintStuckDismissed] = useState(false)
  const [tutorialHintChainDismissed, setTutorialHintChainDismissed] = useState(false)
  const [tutorialHintOrderDismissed, setTutorialHintOrderDismissed] = useState(false)
  const [tutorialHintDetourDismissed, setTutorialHintDetourDismissed] = useState(false)
  const [tutorialHintPlanDismissed, setTutorialHintPlanDismissed] = useState(false)
  const [tutorialHintStepDismissed, setTutorialHintStepDismissed] = useState(false)
  const [tutorialHintCoverDismissed, setTutorialHintCoverDismissed] = useState(false)
  const [tutorialHintBallDismissed, setTutorialHintBallDismissed] = useState(false)
  const [tutorialHintStarDismissed, setTutorialHintStarDismissed] = useState(false)
  const [touchPrimary] = useState(isTouchPrimaryDevice)
  const suitePrefsEpoch = useSuitePrefsEpoch()
  const [completions, setCompletions] = useState(() => loadCompletions(todayKey))
  const [perfects, setPerfects] = useState(() => loadPerfects(todayKey))
  const [moveCounts, setMoveCounts] = useState(() => loadMoveCounts(todayKey))
  // Practice (and live) unlock from the same progress key so Yesterday never
  // shows the bonus die from official Sunday completions.
  const bonusUnlocked = useMemo(() => {
    void perfects
    return isBonusUnlocked(GAME_KEYS.TUMBLEBUG, progressKey)
  }, [progressKey, perfects])
  const tierSlots = useMemo(() => {
    void suitePrefsEpoch
    const base = getEnabledTierIndices(GAME_KEYS.TUMBLEBUG)
    return bonusUnlocked ? [...base, BONUS_SLOT] : base
  }, [suitePrefsEpoch, bonusUnlocked])
  dailyKeyRef.current = daily.key
  progressKeyRef.current = progressKey
  dailyIdxRef.current = dailyIdx
  modeRef.current = mode
  curateModeRef.current = curateMode
  curateIdxRef.current = curateIdx
  const canShareHub = useMemo(() => {
    void completions
    if (viewingYesterday) return false
    return hasShareableHubProgress(GAME_KEYS.TUMBLEBUG, todayKey)
  }, [todayKey, completions, viewingYesterday])

  const [play, setPlay] = useState(null)
  const [history, setHistory] = useState([])
  const [pushes, setPushes] = useState(0)
  const [solved, setSolved] = useState(false)
  const [celebrating, setCelebrating] = useState(false)
  const [postSolveCtaAttention, setPostSolveCtaAttention] = useState(false)
  const playRef = useRef(null)
  const historyRef = useRef([])
  const pushesRef = useRef(0)
  playRef.current = play
  historyRef.current = history
  pushesRef.current = pushes
  const walkTimerRef = useRef(null)
  const walkBusyRef = useRef(false)
  const [cellW, setCellW] = useState(40)
  const [cellH, setCellH] = useState(40)

  const [showLinks, setShowLinks] = useState(false)
  const [showStats, setShowStats] = useState(false)
  const [curateCopyHint, setCurateCopyHint] = useState(null)
  const allDailyDoneCompletionRef = useRef(null)
  const bonusUnlockedModalRef = useRef(null)
  const bonusCompleteModalRef = useRef(null)
  const pendingCompletionModalRef = useRef(null)
  const completionMarkedRef = useRef(false)

  useEffect(() => {
    if (pendingCompletionModalRef.current != null) {
      window.clearTimeout(pendingCompletionModalRef.current)
      pendingCompletionModalRef.current = null
    }
    setCompletions(loadCompletions(progressKey))
    setPerfects(loadPerfects(progressKey))
    setMoveCounts(loadMoveCounts(progressKey))
    // Prime from storage so revisiting a finished practice day does not re-open the modal.
    allDailyDoneCompletionRef.current = isSuiteCompleteForPrefs(GAME_KEYS.TUMBLEBUG, progressKey)
    bonusUnlockedModalRef.current = isBonusUnlocked(GAME_KEYS.TUMBLEBUG, progressKey)
    bonusCompleteModalRef.current = isBonusComplete(GAME_KEYS.TUMBLEBUG, progressKey)
  }, [progressKey])

  // Don't pop the previous puzzle's success modal over the one the player moved to (e.g. Bonus).
  useEffect(() => {
    if (pendingCompletionModalRef.current != null) {
      window.clearTimeout(pendingCompletionModalRef.current)
      pendingCompletionModalRef.current = null
    }
  }, [dailyIdx])

  useEffect(() => {
    if (!solved) completionMarkedRef.current = false
  }, [solved])

  const { hasSeenInstructions, showInstructions, setShowInstructions, closeInstructions } =
    useInstructionsGate('tumblebug:hasSeenInstructions', {
      openOnMount: !curateMode,
      completionStoragePrefix: 'tumblebug',
      initiallyClosed: curateMode,
    })

  const currentPuzzleData = useMemo(() => {
    if (curateMode) return roster[curateIdx]?.puzzle
    if (mode === 'tutorial') return puzzleData.tutorial[tutorialIdx]
    return daily.puzzles[dailyIdx]
  }, [curateMode, curateIdx, roster, mode, tutorialIdx, dailyIdx, daily])

  const gridSize = currentPuzzleData?.size ?? DEFAULT_SIZE
  const gridSizeRef = useRef(gridSize)
  gridSizeRef.current = gridSize

  const resetFromData = useCallback((data, restore) => {
    if (!data) return
    if (restore?.pieces && restore?.player && restore?.ball) {
      setPlay({
        pieces: clone(restore.pieces),
        player: clone(restore.player),
        ball: clone(restore.ball),
        target: clone(data.target),
        size: data.size ?? DEFAULT_SIZE,
      })
      setHistory(restore.history || [])
      setPushes(restore.pushes ?? 0)
      setSolved(!!restore.solved)
      setCelebrating(!!restore.solved)
      return
    }
    setPlay(initPlayState(data))
    setHistory([])
    setPushes(0)
    setSolved(false)
    setCelebrating(false)
  }, [])

  useEffect(() => {
    if (!curateMode) persistTutorialResumeState(GAME_KEYS.TUMBLEBUG, mode, tutorialIdx)
  }, [curateMode, mode, tutorialIdx])

  useEffect(() => {
    if (curateMode || mode !== 'daily' || viewingYesterday) return
    persistHubDailySlot(GAME_KEYS.TUMBLEBUG, daily.key, dailyIdx)
  }, [curateMode, mode, daily.key, dailyIdx, viewingYesterday])

  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    const c = clampDailyIndexToTierPrefs(
      GAME_KEYS.TUMBLEBUG,
      dailyIdx,
      undefined,
      progressKey
    )
    if (c !== dailyIdx) setDailyIdx(c)
  }, [curateMode, mode, suitePrefsEpoch, dailyIdx, progressKey, bonusUnlocked])

  useLayoutEffect(() => {
    completionMarkedRef.current = false
    const data = currentPuzzleData
    if (!data) return
    if (curateMode) {
      const saved = loadGameState('curate', curateIdx, data)
      if (saved?.pieces) {
        resetFromData(data, saved)
        return
      }
    } else if (mode === 'daily') {
      const saved = loadGameState(progressKey, dailyIdx, data)
      if (saved?.pieces) {
        resetFromData(data, saved)
        setMoveCounts(loadMoveCounts(progressKey))
        return
      }
    }
    resetFromData(data, null)
    if (mode === 'daily' && !curateMode) setMoveCounts(loadMoveCounts(progressKey))
  }, [currentPuzzleData, curateMode, curateIdx, progressKey, dailyIdx, mode, resetFromData])

  const measureCellLayout = useCallback(() => {
    const el = wrapperRef.current
    if (!el) return
    const cw = el.clientWidth
    const ch = el.clientHeight
    const g = gridSizeRef.current
    if (cw > 0 && ch > 0 && g > 0) {
      setCellW(cw / g)
      setCellH(ch / g)
    }
  }, [])

  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return undefined
    measureCellLayout()
    const ro = new ResizeObserver(measureCellLayout)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measureCellLayout])

  useEffect(() => {
    const id = requestAnimationFrame(() => measureCellLayout())
    return () => cancelAnimationFrame(id)
  }, [currentPuzzleData, measureCellLayout])

  const persistNow = useCallback(
    (p, h, pushCount, sol) => {
      const data = currentPuzzleData
      if (!data) return
      if (curateMode) saveGameState('curate', curateIdx, data, p, h, pushCount, sol)
      else if (mode === 'daily') saveGameState(progressKey, dailyIdx, data, p, h, pushCount, sol)
    },
    [currentPuzzleData, curateMode, curateIdx, progressKey, dailyIdx, mode]
  )

  const applyPlaybackStep = useCallback(
    (dr, dc) => {
      const state = playRef.current
      if (!state || !currentPuzzleData) return { ok: false }
      const result = tryMove(state, dr, dc)
      if (!result.ok) return { ok: false }

      const snap = clone(state)
      const newHist = [...historyRef.current, { play: snap, pushes: pushesRef.current }]
      const newPushes = result.pushedTetromino ? pushesRef.current + 1 : pushesRef.current
      const nextPlay = result.state
      const done = checkWon(nextPlay)

      playRef.current = nextPlay
      historyRef.current = newHist
      pushesRef.current = newPushes

      setHistory(newHist)
      setPushes(newPushes)
      setPlay(nextPlay)

      if (done) {
        setSolved(true)
        setCelebrating(true)
        setPostSolveCtaAttention(true)
      }
      persistNow(nextPlay, newHist, newPushes, done)
      return { ok: true, done }
    },
    [currentPuzzleData, persistNow]
  )

  const {
    playbackStatus,
    playbackButtonEnabled,
    togglePlayback,
    noteManualInteraction,
    stopPlayback,
  } = useCurateSolutionPlayback({
    active: curateMode || viewingYesterday,
    solution: currentPuzzleData?.solution ?? '',
    resetKey: curateMode ? curateIdx : `${progressKey}:${dailyIdx}`,
    isInitial: history.length === 0,
    onStep: applyPlaybackStep,
  })

  const cancelWalkAnim = useCallback(() => {
    if (walkTimerRef.current != null) {
      window.clearTimeout(walkTimerRef.current)
      walkTimerRef.current = null
    }
    walkBusyRef.current = false
  }, [])

  useEffect(() => () => cancelWalkAnim(), [cancelWalkAnim])

  useEffect(() => {
    cancelWalkAnim()
  }, [currentPuzzleData, cancelWalkAnim])

  const commitPlay = useCallback(
    (fromPlay, nextPlay, oldPushes, newPushes, histBase) => {
      const snap = clone(fromPlay)
      const newHist = [...histBase, { play: snap, pushes: oldPushes }]
      const done = checkWon(nextPlay)

      setHistory(newHist)
      setPushes(newPushes)
      setPlay(nextPlay)

      if (done) {
        setSolved(true)
        setCelebrating(true)
        setPostSolveCtaAttention(true)
      }
      persistNow(nextPlay, newHist, newPushes, done)
    },
    [persistNow]
  )

  const applyDirection = useCallback(
    (dr, dc) => {
      if (walkBusyRef.current || solved || !play || !currentPuzzleData) return
      noteManualInteraction()
      const result = tryMove(play, dr, dc)
      if (!result.ok) return

      const newPushes = result.pushedTetromino ? pushes + 1 : pushes
      commitPlay(play, result.state, pushes, newPushes, history)
    },
    [solved, play, currentPuzzleData, history, pushes, noteManualInteraction, commitPlay]
  )

  /** Animate the shortest empty-cell walk; one undo restores the start. */
  const applyWalkPath = useCallback(
    (path) => {
      if (walkBusyRef.current || solved || !play || !currentPuzzleData || !path?.length) {
        return false
      }

      const fromPlay = play
      const pathStates = []
      let state = fromPlay
      for (const cell of path) {
        const dr = cell.r - state.player.r
        const dc = cell.c - state.player.c
        const result = tryMove(state, dr, dc)
        if (!result.ok || result.pushedTetromino) return false
        state = result.state
        pathStates.push(state)
      }
      if (pathStates.length === 0) return false

      noteManualInteraction()
      cancelWalkAnim()
      walkBusyRef.current = true

      const oldPushes = pushes
      const newHist = [...history, { play: clone(fromPlay), pushes: oldPushes }]
      historyRef.current = newHist
      setHistory(newHist)

      let step = 0
      const finish = (finalPlay) => {
        walkTimerRef.current = null
        walkBusyRef.current = false
        playRef.current = finalPlay
        setPlay(finalPlay)
        const done = checkWon(finalPlay)
        if (done) {
          setSolved(true)
          setCelebrating(true)
          setPostSolveCtaAttention(true)
        }
        persistNow(finalPlay, newHist, oldPushes, done)
      }

      const tick = () => {
        const next = pathStates[step]
        playRef.current = next
        setPlay(next)
        step += 1
        if (step >= pathStates.length) {
          finish(next)
          return
        }
        walkTimerRef.current = window.setTimeout(tick, WALK_STEP_MS)
      }
      tick()
      return true
    },
    [
      solved,
      play,
      currentPuzzleData,
      history,
      pushes,
      noteManualInteraction,
      cancelWalkAnim,
      persistNow,
    ]
  )

  useEffect(() => {
    if (
      !solved ||
      curateMode ||
      mode !== 'daily' ||
      !currentPuzzleData ||
      !play ||
      completionMarkedRef.current
    )
      return
    // Guard against stale play from a previous tier during puzzle switches.
    if (
      play.target.r !== currentPuzzleData.target.r ||
      play.target.c !== currentPuzzleData.target.c
    )
      return
    if (
      play.ball.r !== currentPuzzleData.target.r ||
      play.ball.c !== currentPuzzleData.target.c
    )
      return
    completionMarkedRef.current = true
    markComplete(progressKey, dailyIdx, pushes, getParPushes(currentPuzzleData))
    if (dailyIdx === BONUS_SLOT && !viewingYesterday) {
      finalizeBonusGameTimer(GAME_KEYS.TUMBLEBUG, todayKey)
    }
    setCompletions(loadCompletions(progressKey))
    setPerfects(loadPerfects(progressKey))
    setMoveCounts(loadMoveCounts(progressKey))
  }, [
    solved,
    curateMode,
    mode,
    progressKey,
    dailyIdx,
    pushes,
    currentPuzzleData,
    play,
    viewingYesterday,
    todayKey,
  ])

  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    const done = isSuiteCompleteForPrefs(GAME_KEYS.TUMBLEBUG, progressKey)
    const unlocked = isBonusUnlocked(GAME_KEYS.TUMBLEBUG, progressKey)
    // Storage, not `completions` state: state lags one render after switching days.
    const bonusDoneNow = isBonusComplete(GAME_KEYS.TUMBLEBUG, progressKey)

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
        }, TUMBLEBUG_SUITE_MODAL_MS)
      }
    }

    allDailyDoneCompletionRef.current = done
    bonusUnlockedModalRef.current = unlocked
    bonusCompleteModalRef.current = bonusDoneNow
  }, [curateMode, mode, completions, perfects, progressKey, suitePrefsEpoch])

  const suiteDone = isSuiteCompleteForPrefs(GAME_KEYS.TUMBLEBUG, progressKey)
  const bonusDone = !!completions[BONUS_SLOT]
  const primaryLabel = solved
    ? curateMode
      ? curateIdx < roster.length - 1
        ? CTA_LABELS.NEXT_PUZZLE
        : null
      : mode === 'tutorial'
        ? tutorialIdx < puzzleData.tutorial.length - 1
          ? CTA_LABELS.NEXT_PUZZLE
          : CTA_LABELS.PLAY_TODAY
        : suiteDone
          ? bonusUnlocked && !bonusDone
            ? CTA_LABELS.BONUS_PUZZLE
            : CTA_LABELS.ALL_PUZZLES
          : CTA_LABELS.NEXT_PUZZLE
    : null

  useSuiteCompletionTimer(GAME_KEYS.TUMBLEBUG, todayKey, {
    countingUnsolvedPuzzle:
      !curateMode &&
      mode === 'daily' &&
      !viewingYesterday &&
      dailyIdx !== BONUS_SLOT &&
      !completions[dailyIdx] &&
      !solved,
  })

  useBonusCompletionTimer(GAME_KEYS.TUMBLEBUG, todayKey, {
    countingUnsolvedBonus:
      !curateMode &&
      mode === 'daily' &&
      !viewingYesterday &&
      dailyIdx === BONUS_SLOT &&
      !completions[BONUS_SLOT] &&
      !solved,
  })

  useEffect(() => {
    if (!solved) setPostSolveCtaAttention(false)
  }, [solved])

  const handleUndo = useCallback(() => {
    if (walkBusyRef.current) cancelWalkAnim()
    if (history.length === 0) return
    noteManualInteraction()
    const prev = history[history.length - 1]
    const newHist = history.slice(0, -1)
    setPlay(clone(prev.play))
    setPushes(prev.pushes)
    setHistory(newHist)
    setSolved(false)
    setCelebrating(false)
    const data = currentPuzzleData
    if (data) {
      if (curateMode)
        saveGameState('curate', curateIdx, data, prev.play, newHist, prev.pushes, false)
      else if (mode === 'daily')
        saveGameState(progressKey, dailyIdx, data, prev.play, newHist, prev.pushes, false)
    }
  }, [
    history,
    currentPuzzleData,
    curateMode,
    curateIdx,
    progressKey,
    dailyIdx,
    mode,
    noteManualInteraction,
    cancelWalkAnim,
  ])

  const handleReset = useCallback(() => {
    if (!currentPuzzleData) return
    cancelWalkAnim()
    stopPlayback()
    resetFromData(currentPuzzleData, null)
    if (curateMode) clearGameState('curate', curateIdx)
    else if (mode === 'daily') clearGameState(progressKey, dailyIdx)
  }, [
    currentPuzzleData,
    resetFromData,
    curateMode,
    curateIdx,
    progressKey,
    dailyIdx,
    mode,
    stopPlayback,
    cancelWalkAnim,
  ])

  const base = import.meta.env.BASE_URL

  const handlePrimary = () => {
    if (curateMode) {
      if (curateIdx < roster.length - 1) setCurateIdx((j) => j + 1)
      return
    }
    if (mode === 'tutorial') {
      if (tutorialIdx < puzzleData.tutorial.length - 1) setTutorialIdx((i) => i + 1)
      else {
        exitToToday()
        setMode('daily')
        setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, todayKey) ?? 0)
      }
    } else if (
      isSuiteCompleteForPrefs(GAME_KEYS.TUMBLEBUG, progressKey) &&
      isBonusUnlocked(GAME_KEYS.TUMBLEBUG, progressKey) &&
      !completions[BONUS_SLOT]
    ) {
      setSolved(false)
      setCelebrating(false)
      setDailyIdx(BONUS_SLOT)
    } else {
      const next = nextIncompleteEnabledTierExcluding(GAME_KEYS.TUMBLEBUG, progressKey, dailyIdx)
      if (next !== null) {
        setSolved(false)
        setCelebrating(false)
        setDailyIdx(next)
      }
    }
  }

  const goToBonusPuzzle = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    setSolved(false)
    setCelebrating(false)
    setDailyIdx(BONUS_SLOT)
  }, [])

  const handleStatsClick = useCallback(() => {
    if (curateMode) {
      const entry = roster[curateIdx]
      const p = currentPuzzleData
      if (!entry || !p) return
      const text = formatCurateClipboard('tumblebug', entry.tier, entry.indexInTier + 1, p, 200)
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
  }, [curateMode, roster, curateIdx, currentPuzzleData])

  useEffect(() => {
    const onKey = (e) => {
      const map = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
        w: [-1, 0],
        W: [-1, 0],
        s: [1, 0],
        S: [1, 0],
        a: [0, -1],
        A: [0, -1],
        d: [0, 1],
        D: [0, 1],
      }
      if (isKeyboardUndo(e)) {
        e.preventDefault()
        handleUndo()
      } else if (map[e.key]) {
        e.preventDefault()
        const [dr, dc] = map[e.key]
        applyDirection(dr, dc)
      } else if (e.key.toLowerCase() === 'u') {
        handleUndo()
      } else if (e.key.toLowerCase() === 'r') {
        handleReset()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [applyDirection, handleUndo, handleReset])

  const pointerIdRef = useRef(null)
  const dragStartRef = useRef({ x: 0, y: 0 })
  const swipeCommittedRef = useRef(false)

  const tryCommitSwipe = (clientX, clientY) => {
    if (!play || walkBusyRef.current || swipeCommittedRef.current) return false
    const dx = clientX - dragStartRef.current.x
    const dy = clientY - dragStartRef.current.y
    const dist = Math.hypot(dx, dy)
    if (dist < SWIPE_THRESHOLD_PX) return false

    const adx = Math.abs(dx)
    const ady = Math.abs(dy)
    const dominant = Math.max(adx, ady)
    const other = Math.min(adx, ady)
    // Hold off on near-diagonals until one axis clearly wins.
    if (other > 0 && dominant / other < SWIPE_AXIS_RATIO) return false

    swipeCommittedRef.current = true
    if (adx >= ady) applyDirection(0, dx > 0 ? 1 : -1)
    else applyDirection(dy > 0 ? 1 : -1, 0)
    return true
  }

  const tryBoardTap = (clientX, clientY) => {
    if (!play || solved || walkBusyRef.current) return
    const el = wrapperRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const g = gridSizeRef.current
    const c = Math.floor((clientX - rect.left) / (rect.width / g))
    const r = Math.floor((clientY - rect.top) / (rect.height / g))
    if (r < 0 || c < 0 || r >= g || c >= g) return

    const path = findWalkPath(play, r, c)
    if (path && path.length > 0) {
      applyWalkPath(path)
      return
    }
    // Adjacent tetromino/ball: still allow a one-step push.
    const dr = r - play.player.r
    const dc = c - play.player.c
    if (Math.abs(dr) + Math.abs(dc) === 1) applyDirection(dr, dc)
  }

  const onPointerDown = (e) => {
    if (e.button !== 0) return
    pointerIdRef.current = e.pointerId
    dragStartRef.current = { x: e.clientX, y: e.clientY }
    swipeCommittedRef.current = false
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  }

  const onPointerMove = (e) => {
    if (e.pointerId !== pointerIdRef.current) return
    tryCommitSwipe(e.clientX, e.clientY)
  }

  const onPointerUp = (e) => {
    if (e.pointerId !== pointerIdRef.current) return
    pointerIdRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    if (swipeCommittedRef.current) return
    if (tryCommitSwipe(e.clientX, e.clientY)) return
    // Tap: walk the shortest path to a reachable empty cell (or push if adjacent).
    tryBoardTap(e.clientX, e.clientY)
  }

  const onPointerCancel = () => {
    pointerIdRef.current = null
    swipeCommittedRef.current = false
  }

  const targetCovered =
    play && pieceAtIn(play.pieces, play.target.r, play.target.c) !== -1

  const parPushes = getParPushes(currentPuzzleData)
  const pushesDisplay = Math.min(pushes, MAX_PUSH_DISPLAY)

  return (
    <div className="game-container tumblebug-game">
      <TopBar
        title={chrome.title}
        onHome={() => {
          window.location.href = base
        }}
        onCube={() => setShowLinks(true)}
        linksViaTitleOnly
        puzzleChrome={{
          gameKey: GAME_KEYS.TUMBLEBUG,
          onStats: handleStatsClick,
          onHelp: () => setShowInstructions(true),
          onTutorial: () => {
            exitToToday()
            setMode('tutorial')
            setTutorialIdx(0)
          },
          hasTutorial: (puzzleData.tutorial?.length ?? 0) > 0,
          showYesterdayToggle: !curateMode && mode === 'daily',
          viewingYesterday,
          onToggleYesterday: toggleYesterday,
        }}
      />

      <CurateCopyToast message={curateCopyHint} />

      {curateMode ? (
        <CurateLevelNav
          exitCurateHref={exitCurateHref}
          curateIdx={curateIdx}
          setCurateIdx={setCurateIdx}
          roster={roster}
          puzzleData={puzzleData}
          metricsSlot={
            <>
              <span className="stats-label">Pushes</span>
              <span className="stats-num">{pushesDisplay}</span>
              <span className="stats-label">{`min=${parPushes ?? '?'}`}</span>
            </>
          }
          rightSlot={
            <YesterdaySolutionNavButton
              playbackEnabled={playbackButtonEnabled}
              playbackStatus={playbackStatus}
              onTogglePlayback={togglePlayback}
              onReset={handleReset}
              canReset={history.length > 0}
            />
          }
        />
      ) : mode === 'tutorial' ? (
        <div className="level-nav">
          <div className="stats-group stats-group--left">
            <span className="stats-label">Pushes</span>
            <span className="stats-num">{pushesDisplay}</span>
            <span className="stats-label">{`min=${parPushes ?? '?'}`}</span>
          </div>
          <div className="selector-group">
            <button
              type="button"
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
              {tutorialIdx === 0 && !tutorialHintMoveDismissed && (
                <DismissibleHintToast
                  message={
                    touchPrimary
                      ? TUMBLEBUG_TUTORIAL_HINT_MOVE_TOUCH
                      : TUMBLEBUG_TUTORIAL_HINT_MOVE_KEYBOARD
                  }
                  align="center"
                  onDismiss={() => setTutorialHintMoveDismissed(true)}
                />
              )}
              {tutorialIdx === 1 && !tutorialHintWalkDismissed && (
                <DismissibleHintToast
                  message={
                    touchPrimary
                      ? TUMBLEBUG_TUTORIAL_HINT_WALK_TOUCH
                      : TUMBLEBUG_TUTORIAL_HINT_WALK_KEYBOARD
                  }
                  align="center"
                  onDismiss={() => setTutorialHintWalkDismissed(true)}
                />
              )}
              {tutorialIdx === 2 && !tutorialHintChainDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_CHAIN}
                  align="center"
                  onDismiss={() => setTutorialHintChainDismissed(true)}
                />
              )}
              {tutorialIdx === 3 && !tutorialHintStuckDismissed && (
                <DismissibleHintToast
                  message={
                    touchPrimary
                      ? TUMBLEBUG_TUTORIAL_HINT_STUCK
                      : TUMBLEBUG_TUTORIAL_HINT_STUCK_KEYBOARD
                  }
                  align="center"
                  onDismiss={() => setTutorialHintStuckDismissed(true)}
                />
              )}
              {tutorialIdx === 4 && !tutorialHintOrderDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_ORDER}
                  align="center"
                  onDismiss={() => setTutorialHintOrderDismissed(true)}
                />
              )}
              {tutorialIdx === 5 && !tutorialHintDetourDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_DETOUR}
                  align="center"
                  onDismiss={() => setTutorialHintDetourDismissed(true)}
                />
              )}
              {tutorialIdx === 6 && !tutorialHintPlanDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_PLAN}
                  align="center"
                  onDismiss={() => setTutorialHintPlanDismissed(true)}
                />
              )}
              {tutorialIdx === 7 && !tutorialHintStepDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_STEP}
                  align="center"
                  onDismiss={() => setTutorialHintStepDismissed(true)}
                />
              )}
              {tutorialIdx === 8 && !tutorialHintCoverDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_COVER}
                  align="center"
                  onDismiss={() => setTutorialHintCoverDismissed(true)}
                />
              )}
              {tutorialIdx === 9 && !tutorialHintBallDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_BALL}
                  align="center"
                  onDismiss={() => setTutorialHintBallDismissed(true)}
                />
              )}
              {tutorialIdx === 10 && !tutorialHintStarDismissed && (
                <DismissibleHintToast
                  message={TUMBLEBUG_TUTORIAL_HINT_STAR}
                  align="center"
                  onDismiss={() => setTutorialHintStarDismissed(true)}
                />
              )}
            </div>
            <button
              type="button"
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
              onClick={() => {
                setMode('daily')
                setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, todayKey))
              }}
            >
              Skip Tutorial
            </button>
          </div>
        </div>
      ) : (
        <div className="level-nav">
          <div className="stats-group stats-group--left">
            <span className="stats-label">Pushes</span>
            <span
              className={`stats-num${solved && pushes <= (parPushes ?? 999) ? ' at-par' : ''}`}
            >
              {pushesDisplay}
            </span>
            <span className="stats-label">{`min=${parPushes ?? '?'}`}</span>
          </div>
          <div className="selector-group" style={{ flexDirection: 'column', gap: '4px' }}>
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
                moveCounts={moveCounts}
                onChange={setDailyIdx}
                tierSlots={tierSlots}
                doneColor={viewingYesterday ? PUZZLE_SUITE_PRACTICE_BLUE : PUZZLE_SUITE_CORRECT_GREEN}
              />
            </div>
          </div>
          <div className="level-nav__right-slot">
            {viewingYesterday ? (
              <YesterdaySolutionNavButton
                playbackEnabled={playbackButtonEnabled}
                playbackStatus={playbackStatus}
                onTogglePlayback={togglePlayback}
                onReset={handleReset}
                canReset={history.length > 0}
              />
            ) : (
              <GameShareNavButton
                gameKey={GAME_KEYS.TUMBLEBUG}
                dateKey={todayKey}
                canShare={canShareHub}
              />
            )}
          </div>
        </div>
      )}

      <div className="game-stage">
        <div
          id="tumblebug-canvas-wrap"
          className="board-frame"
          ref={wrapperRef}
          style={{
            maxWidth: `min(460px, calc(100dvh - 300px), ${gridSize * TUMBLEBUG_MAX_CELL_PX}px)`,
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <div
            className="grid-overlay"
            aria-hidden
            style={{
              gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
              gridTemplateRows: `repeat(${gridSize}, 1fr)`,
            }}
          >
            {Array.from({ length: gridSize * gridSize }, (_, i) => {
              const r = Math.floor(i / gridSize)
              const c = i % gridSize
              const isTarget = play && play.target.r === r && play.target.c === c
              const edgeRight = c === gridSize - 1
              const edgeBottom = r === gridSize - 1
              return (
                <div
                  key={`${r}-${c}`}
                  className={`grid-line${isTarget ? ' target' : ''}${edgeRight ? ' grid-line--edge-right' : ''}${edgeBottom ? ' grid-line--edge-bottom' : ''}`}
                />
              )
            })}
          </div>

          {play && (
            <>
              {play.pieces.map((piece, pi) =>
                piece.cells.map((cell, ci) => (
                  <div
                    key={`p${pi}-${ci}`}
                    className={`piece-block ${pieceTypeClass(piece)}`}
                    style={{
                      width: cellW,
                      height: cellH,
                      left: cell.c * cellW,
                      top: cell.r * cellH,
                    }}
                  />
                ))
              )}

              {targetCovered && (
                <div
                  className="hole-overlay"
                  style={{
                    width: cellW * 0.55,
                    height: cellH * 0.55,
                    left: play.target.c * cellW + (cellW - cellW * 0.55) / 2,
                    top: play.target.r * cellH + (cellH - cellH * 0.55) / 2,
                  }}
                />
              )}

              <div
                className="tumble-ball"
                style={{
                  width: Math.min(56, cellW * 0.7),
                  height: Math.min(56, cellH * 0.7),
                  left: play.ball.c * cellW + (cellW - Math.min(56, cellW * 0.7)) / 2,
                  top: play.ball.r * cellH + (cellH - Math.min(56, cellH * 0.7)) / 2,
                }}
              />

              <div
                className={`player-layer${celebrating ? ' celebrating' : ''}`}
                style={{
                  width: Math.min(62, cellW * 0.78),
                  height: Math.min(62, cellH * 0.78),
                  left: play.player.c * cellW + (cellW - Math.min(62, cellW * 0.78)) / 2,
                  top: play.player.r * cellH + (cellH - Math.min(62, cellH * 0.78)) / 2,
                }}
                dangerouslySetInnerHTML={{ __html: SVG_TUMBLEBUG }}
              />
            </>
          )}
        </div>
      </div>

      <div className="button-tray" style={{ marginTop: '16px' }}>
        <button
          type="button"
          className="btn-secondary"
          onClick={handleUndo}
          disabled={history.length === 0}
        >
          Undo
        </button>
        <SmartRightButton
          primaryLabel={primaryLabel}
          primaryHref={
            primaryLabel === CTA_LABELS.ALL_PUZZLES || primaryLabel === CTA_LABELS.ALL_PUZZLES_UPPER
              ? base
              : undefined
          }
          onPrimaryClick={handlePrimary}
          attention={postSolveCtaAttention}
          resetDisabled={history.length === 0}
          onReset={handleReset}
        />
      </div>

      <SharedModalShell
        show={showInstructions}
        onClose={closeInstructions}
        intent={MODAL_INTENTS.INSTRUCTIONS}
      >
        <h1 className="title" style={{ marginBottom: '2rem', textAlign: 'center' }}>
          Tumblebug
        </h1>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem' }}>
            <TumblebugIcon size={80} />
          </div>
          <p style={{ fontSize: '1.1rem', lineHeight: '1.6' }}>
            Roll the ball into the hole. Walk with <b>arrow keys</b>/<b>WASD</b>,{' '}
            <b>swipe</b>, or <b>tap a reachable square</b>. Push tetrominoes (each counts as a push).
            Pushing the ball is free.
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {!hasSeenInstructions ? (
            <>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  closeInstructions()
                  setMode('tutorial')
                  setTutorialIdx(0)
                }}
              >
                {CTA_LABELS.PLAY_TUTORIAL}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  closeInstructions()
                  setMode('daily')
                  setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, todayKey))
                }}
              >
                {CTA_LABELS.SKIP_TUTORIAL}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                closeInstructions()
                setMode('daily')
                setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.TUMBLEBUG, 0, undefined, todayKey))
              }}
            >
              {CTA_LABELS.PLAY_TODAYS_PUZZLES_UPPER}
            </button>
          )}
        </div>
      </SharedModalShell>

      <PlaygroundLinksModal show={showLinks} onClose={() => setShowLinks(false)} />
      <SimpleGameStatsModal
        show={showStats}
        onClose={() => setShowStats(false)}
        gameKey={GAME_KEYS.TUMBLEBUG}
        dailySuiteFooter={{
          dateKey: todayKey,
          completions: viewingYesterday ? loadCompletions(todayKey) : completions,
          perfects: viewingYesterday ? loadPerfects(todayKey) : perfects,
          moveCounts: viewingYesterday ? loadMoveCounts(todayKey) : moveCounts,
        }}
      />
      <SuiteGameCompletionModal
        show={showCompletionModal && !curateMode}
        onClose={() => setShowCompletionModal(false)}
        gameKey={GAME_KEYS.TUMBLEBUG}
        dateKey={daily.key}
        hubDiceCompletions={completions}
        hubDicePerfects={perfects}
        hubDiceMoveCounts={moveCounts}
        practiceMode={viewingYesterday}
        onTodaysPuzzle={exitToToday}
        bonusUnlocked={bonusUnlocked}
        bonusComplete={bonusDone}
        onBonusPuzzle={goToBonusPuzzle}
      />
    </div>
  )
}
