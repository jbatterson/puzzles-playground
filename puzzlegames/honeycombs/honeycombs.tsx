import { useState, useEffect, useMemo, useCallback, useRef, useLayoutEffect } from 'react'
import puzzleData from './puzzles.js'
import type { HoneycombsMode, HoneycombsPuzzle } from './types'
import HoneycombsBoard, { type HoneycombsCurateSolutionControls } from './HoneycombsBoard'
import { getMaxWinTraceCompleteMs } from './useHoneycombsTrace'
import { honeycombCellCount } from './honeycombsGeometry'
import { applyHoneycombsDailyPresentation } from './honeycombsDailyPresentation'
import YesterdaySolutionNavButton from '@shared/YesterdaySolutionNavButton'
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
import useInstructionsGate from '@shared/useInstructionsGate'
import { MODAL_INTENTS } from '@shared-contracts/modalIntents'
import { GAME_KEYS, getGameChrome } from '@shared-contracts/gameChrome'
import { PUZZLE_SUITE_INK, PUZZLE_SUITE_SURFACE_INCOMPLETE } from '@shared-contracts/chromeUi'
import { CTA_LABELS } from '@shared-contracts/ctaLabels'
import { persistHubDailySlot } from '@shared-contracts/hubEntry'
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
import HoneycombsIcon from '@shared/icons/HoneycombsIcon'
import DismissibleHintToast from '@shared/DismissibleHintToast'
import { buildTierRoster, formatCurateClipboard } from '@shared/curateRoster'
import { useCurateModeFromRoster } from '@shared/useCurateMode'
import { CurateCopyToast, CurateLevelNav } from '@shared/CurateModeChrome'
import './honeycombs.css'
import { getDailyKey, getDateLabel, getDayIndex } from '@shared-contracts/dailyPuzzleDate'
import { puzzleFingerprint, slotDifficulty } from './honeycombsPersistence'
import { BONUS_SLOT, isBonusUnlocked } from '@shared-contracts/bonusPuzzle'
import { finalizeBonusGameTimer } from '@shared-contracts/bonusCompletionTimer'
import useBonusCompletionTimer from '@shared/useBonusCompletionTimer'

import { consumePerfectSolveIntro } from '@shared-contracts/perfectSolveIntro'

import { trackAnalyticsEvent, START_PUZZLE } from '@shared-contracts/mixpanel.js'

const HONEYCOMBS_TUTORIAL_HINT_PATH =
  'Tap empty hexagons to place the missing numbers.\nMake a continuous path from 1-10.'
const HONEYCOMBS_TUTORIAL_HINT_KEYBOARD =
  'Tap a dark-blue keyboard key to set it to active. \n Try starting this puzzle by placing the 5 and 6.'
const HONEYCOMBS_TUTORIAL_HINT_ERASE =
  'Tap any placed number to erase it. \nThis sets it to active on the keyboard.'
const HONEYCOMBS_TUTORIAL_HINT_STAR =
  'On daily puzzles, earn a ★ by solving without an erase, Undo, or Reset.'

/**
 * Shift applied to the Hard daily index so this suite's Hard puzzle lines up with daily-puzzles' Hard puzzle
 * for as many days as possible (the two tiers have different lengths, 136 vs 174). 162 is the single offset
 * that matches the most January 2027 days (16 of 31). Chosen with tools/honeycombs/generateHoneycombsHard.mjs
 * data; revisit it when the tier changes.
 */
export const HARD_DAY_OFFSET = 162
/** Rotation offset for the Sunday Bonus puzzle (the Bonus tier is only offered on Sundays). */
export const BONUS_DAY_OFFSET = 0

function getDailyHoneycombsPuzzles() {
  const key = getDailyKey()
  const dayIndex = getDayIndex(key)
  const easy = puzzleData.easy || []
  const medium = puzzleData.medium || []
  const hard = puzzleData.hard || []
  const bonus = puzzleData.bonus || []
  const easyRaw = easy[dayIndex % easy.length]
  const mediumRaw = medium[dayIndex % medium.length]
  const hardRaw = hard[(dayIndex + HARD_DAY_OFFSET) % hard.length]
  const bonusRaw =
    bonus.length > 0 ? bonus[(dayIndex + BONUS_DAY_OFFSET) % bonus.length] : undefined
  return {
    key,
    puzzles: [
      applyHoneycombsDailyPresentation(easyRaw, key, 0),
      applyHoneycombsDailyPresentation(mediumRaw, key, 1),
      applyHoneycombsDailyPresentation(hardRaw, key, 2),
      applyHoneycombsDailyPresentation(bonusRaw, key, BONUS_SLOT),
    ],
  }
}

function storageKey(dateKey: string, idx: number): string {
  return `honeycombs:${dateKey}:${idx}`
}

function loadCompletions(dateKey: string): boolean[] {
  return [0, 1, 2, BONUS_SLOT].map((i) => {
    const v = localStorage.getItem(storageKey(dateKey, i))
    return v === '1' || v === '2'
  })
}

function loadPerfects(dateKey: string): boolean[] {
  return [0, 1, 2, BONUS_SLOT].map((i) => localStorage.getItem(storageKey(dateKey, i)) === '2')
}

interface PuzzleBoxesProps {
  current: number
  completions: boolean[]
  perfects: boolean[]
  onChange: (idx: number) => void
  tierSlots?: number[]
}

function PuzzleBoxes({
  current,
  completions,
  perfects,
  onChange,
  tierSlots = [0, 1, 2],
}: PuzzleBoxesProps) {
  return (
    <div id="puzzle-boxes" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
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
              ? '#6b9b3b'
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
            perfects[i] ? (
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

export default function Honeycombs() {
  const chrome = getGameChrome(GAME_KEYS.HONEYCOMBS)
  const daily = useMemo(() => getDailyHoneycombsPuzzles(), [])
  const dateLabel = useMemo(
    () => (daily.key === 'curate' ? '' : getDateLabel(daily.key)),
    [daily.key]
  )
  const goHome = useHubNavigate()

  const [mode, setMode] = useState<HoneycombsMode>(
    () =>
      getInitialTutorialNav(GAME_KEYS.HONEYCOMBS, puzzleData.tutorial ?? []).mode as HoneycombsMode
  )
  const [tutorialIdx, setTutorialIdx] = useState(
    () => getInitialTutorialNav(GAME_KEYS.HONEYCOMBS, puzzleData.tutorial ?? []).tutorialIdx
  )
  const [dailyIdx, setDailyIdx] = useState(
    () =>
      resolveHubDailySlotWithPrefs(
        GAME_KEYS.HONEYCOMBS,
        getDailyKey(),
        typeof window !== 'undefined' ? window.location.search : ''
      ) ?? 0
  )
  const suitePrefsEpoch = useSuitePrefsEpoch()
  const [completions, setCompletions] = useState(() => loadCompletions(daily.key))
  const [perfects, setPerfects] = useState(() => loadPerfects(daily.key))
  const bonusUnlocked = useMemo(() => {
    void completions
    void perfects
    return isBonusUnlocked(GAME_KEYS.HONEYCOMBS, daily.key)
  }, [daily.key, completions, perfects])
  const tierSlots = useMemo(() => {
    void suitePrefsEpoch
    const base = getEnabledTierIndices(GAME_KEYS.HONEYCOMBS)
    return bonusUnlocked ? [...base, BONUS_SLOT] : base
  }, [suitePrefsEpoch, bonusUnlocked])
  const canShareHub = useMemo(() => {
    void completions
    return hasShareableHubProgress(GAME_KEYS.HONEYCOMBS, daily.key)
  }, [daily.key, completions])
  const [showStats, setShowStats] = useState(false)
  const [curateCopyHint, setCurateCopyHint] = useState<string | null>(null)
  const [curateSolutionControls, setCurateSolutionControls] =
    useState<HoneycombsCurateSolutionControls | null>(null)
  const onCurateSolutionControls = useCallback((controls: HoneycombsCurateSolutionControls) => {
    setCurateSolutionControls((prev) => {
      if (
        prev &&
        prev.playbackEnabled === controls.playbackEnabled &&
        prev.playbackStatus === controls.playbackStatus &&
        prev.canReset === controls.canReset &&
        prev.togglePlayback === controls.togglePlayback &&
        prev.onReset === controls.onReset
      ) {
        return prev
      }
      return controls
    })
  }, [])
  const [showCompletionModal, setShowCompletionModal] = useState(false)
  useE2EStateOverride({ onCompleted: () => setShowCompletionModal(true) })
  const [showPerfectSolveIntro, setShowPerfectSolveIntro] = useState(false)
  const [suitePauseAllPuzzlesCta, setSuitePauseAllPuzzlesCta] = useState(false)
  const roster = useMemo(() => buildTierRoster(puzzleData), [])
  const { curateMode, curateIdx, setCurateIdx, exitCurateHref } = useCurateModeFromRoster(roster)
  const [tutorialHintPathDismissed, setTutorialHintPathDismissed] = useState(false)
  const [tutorialHintKeyboardDismissed, setTutorialHintKeyboardDismissed] = useState(false)
  const [tutorialHintEraseDismissed, setTutorialHintEraseDismissed] = useState(false)
  const [tutorialHintStarDismissed, setTutorialHintStarDismissed] = useState(false)

  const { hasSeenInstructions, showInstructions, setShowInstructions, closeInstructions } =
    useInstructionsGate('honeycombs:hasSeenInstructions', {
      openOnMount: !curateMode,
      completionStoragePrefix: 'honeycombs',
      initiallyClosed: curateMode,
    })

  useSuiteCompletionTimer(GAME_KEYS.HONEYCOMBS, daily.key, {
    countingUnsolvedPuzzle:
      !curateMode &&
      mode === 'daily' &&
      dailyIdx !== BONUS_SLOT &&
      !completions[dailyIdx] &&
      !suitePauseAllPuzzlesCta,
  })

  useBonusCompletionTimer(GAME_KEYS.HONEYCOMBS, daily.key, {
    countingUnsolvedBonus:
      !curateMode && mode === 'daily' && dailyIdx === BONUS_SLOT && !completions[BONUS_SLOT],
  })

  const modalsOpenRef = useRef<boolean>(false)
  const pendingSuiteModalAfterTraceRef = useRef<boolean>(false)
  const suiteModalFallbackTimeoutRef = useRef<ReturnType<typeof window.setTimeout> | null>(null)
  const allDailyDoneCompletionRef = useRef<boolean | null>(null)
  const bonusUnlockedModalRef = useRef<boolean | null>(null)
  const bonusDoneRef = useRef<boolean | null>(null)
  const tutorialPuzzles = useMemo(() => puzzleData.tutorial || [], [])

  const clearSuiteModalFallback = useCallback(() => {
    if (suiteModalFallbackTimeoutRef.current != null) {
      window.clearTimeout(suiteModalFallbackTimeoutRef.current)
      suiteModalFallbackTimeoutRef.current = null
    }
  }, [])

  useEffect(
    () => () => {
      clearSuiteModalFallback()
    },
    [clearSuiteModalFallback]
  )

  useEffect(() => {
    if (curateMode || mode !== 'daily') {
      pendingSuiteModalAfterTraceRef.current = false
      clearSuiteModalFallback()
    }
  }, [curateMode, mode, clearSuiteModalFallback])

  useEffect(() => {
    if (!curateMode) persistTutorialResumeState(GAME_KEYS.HONEYCOMBS, mode, tutorialIdx)
  }, [curateMode, mode, tutorialIdx])

  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    persistHubDailySlot(GAME_KEYS.HONEYCOMBS, daily.key, dailyIdx)
  }, [curateMode, mode, daily.key, dailyIdx])

  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    const c = clampDailyIndexToTierPrefs(GAME_KEYS.HONEYCOMBS, dailyIdx, undefined, daily.key) ?? 0
    if (c !== dailyIdx) queueMicrotask(() => setDailyIdx(c))
  }, [curateMode, mode, suitePrefsEpoch, dailyIdx, daily.key])

  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    trackAnalyticsEvent(START_PUZZLE, 'honeycombs', slotDifficulty(dailyIdx))
  }, [dailyIdx, mode, curateMode])

  const activePuzzles = useMemo(
    () =>
      curateMode
        ? roster.map((r) => r.puzzle)
        : mode === 'tutorial'
          ? tutorialPuzzles
          : daily.puzzles,
    [curateMode, roster, mode, tutorialPuzzles, daily.puzzles]
  )
  const activePuzzleIdx = curateMode ? curateIdx : mode === 'tutorial' ? tutorialIdx : dailyIdx

  const honeycombsBoardKey = useMemo(() => {
    const scope = curateMode ? 'curate' : mode
    const dk = curateMode ? 'curate' : daily.key
    const p = activePuzzles[activePuzzleIdx] as HoneycombsPuzzle | undefined
    const fp = puzzleFingerprint(p)
    return `${scope}:${dk}:${activePuzzleIdx}:${fp ?? 'none'}`
  }, [curateMode, mode, daily.key, activePuzzles, activePuzzleIdx])

  const bumpCompletions = useCallback(() => {
    setCompletions(loadCompletions(daily.key))
    setPerfects(loadPerfects(daily.key))
  }, [daily.key])

  const onNewPerfectSolve = useCallback(() => {
    void suitePrefsEpoch
    if (
      !isSuiteCompleteForPrefs(GAME_KEYS.HONEYCOMBS, daily.key) &&
      consumePerfectSolveIntro(GAME_KEYS.HONEYCOMBS)
    ) {
      setShowPerfectSolveIntro(true)
    }
  }, [daily.key, suitePrefsEpoch])

  const onRequestNext = useCallback(() => {
    if (curateMode) {
      setCurateIdx((i) => Math.min(roster.length - 1, i + 1))
      return
    }
    if (mode === 'tutorial') {
      setTutorialIdx((i) => Math.min(Math.max(0, tutorialPuzzles.length - 1), i + 1))
      return
    }
    setDailyIdx((i) => {
      const next = nextIncompleteEnabledTierExcluding(GAME_KEYS.HONEYCOMBS, daily.key, i)
      return next !== null ? next : i
    })
  }, [
    curateMode,
    roster.length,
    mode,
    tutorialPuzzles.length,
    daily.key,
    setCurateIdx,
    setTutorialIdx,
    setDailyIdx,
  ])

  const handleWinAnimationComplete = useCallback(() => {
    if (curateMode) return
    if (mode !== 'daily') return
    if (!pendingSuiteModalAfterTraceRef.current) return
    pendingSuiteModalAfterTraceRef.current = false
    clearSuiteModalFallback()
    setShowCompletionModal(true)
  }, [curateMode, mode, clearSuiteModalFallback])

  const tutorialFinalAction = useMemo(() => {
    if (curateMode) return null
    if (mode !== 'tutorial') return null
    return {
      label: CTA_LABELS.PLAY_TODAY,
      onClick: () => {
        setMode('daily')
        setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.HONEYCOMBS, 0) ?? 0)
      },
    }
  }, [mode, curateMode])

  // After the three daily puzzles are done and the Bonus is unlocked, the win button offers the Bonus.
  const bonusFinalAction = useMemo(() => {
    if (curateMode || mode !== 'daily') return null
    void suitePrefsEpoch
    if (!isSuiteCompleteForPrefs(GAME_KEYS.HONEYCOMBS, daily.key)) return null
    if (!bonusUnlocked || completions[BONUS_SLOT]) return null
    return { label: CTA_LABELS.BONUS_PUZZLE, onClick: () => setDailyIdx(BONUS_SLOT) }
  }, [curateMode, mode, daily.key, suitePrefsEpoch, bonusUnlocked, completions])

  useLayoutEffect(() => {
    modalsOpenRef.current = showInstructions || showStats
  }, [showInstructions, showStats])

  // When the suite becomes complete (or Bonus unlocks / finishes), wait for the board's win-trace
  // `onWin` (bee + pulse), with a size-aware fallback so any tier still opens the modal.
  useEffect(() => {
    if (curateMode || mode !== 'daily') return
    const done = isSuiteCompleteForPrefs(GAME_KEYS.HONEYCOMBS, daily.key)
    const unlocked = isBonusUnlocked(GAME_KEYS.HONEYCOMBS, daily.key)
    const bonusDone = !!completions[BONUS_SLOT]
    const primed =
      allDailyDoneCompletionRef.current !== null &&
      bonusUnlockedModalRef.current !== null &&
      bonusDoneRef.current !== null
    if (!primed) {
      allDailyDoneCompletionRef.current = done
      bonusUnlockedModalRef.current = unlocked
      bonusDoneRef.current = bonusDone
      return
    }
    if (bonusDone && !bonusDoneRef.current) finalizeBonusGameTimer(GAME_KEYS.HONEYCOMBS, daily.key)
    if (!done) {
      pendingSuiteModalAfterTraceRef.current = false
      clearSuiteModalFallback()
    }
    const lateBonusUnlock =
      unlocked && !bonusUnlockedModalRef.current && allDailyDoneCompletionRef.current === true
    const justFinished =
      lateBonusUnlock ||
      (done && !allDailyDoneCompletionRef.current) ||
      (bonusDone && !bonusDoneRef.current)
    if (justFinished) {
      pendingSuiteModalAfterTraceRef.current = true
      const maxTraceMs = daily.puzzles.reduce(
        (max, p) => (p ? Math.max(max, getMaxWinTraceCompleteMs(honeycombCellCount(p.size))) : max),
        getMaxWinTraceCompleteMs(1)
      )
      clearSuiteModalFallback()
      suiteModalFallbackTimeoutRef.current = window.setTimeout(() => {
        suiteModalFallbackTimeoutRef.current = null
        if (!pendingSuiteModalAfterTraceRef.current) return
        pendingSuiteModalAfterTraceRef.current = false
        setShowCompletionModal(true)
      }, maxTraceMs)
    }
    allDailyDoneCompletionRef.current = done
    bonusUnlockedModalRef.current = unlocked
    bonusDoneRef.current = bonusDone
  }, [
    curateMode,
    mode,
    completions,
    perfects,
    daily.key,
    daily.puzzles,
    suitePrefsEpoch,
    clearSuiteModalFallback,
  ])

  const bonusDone = !!completions[BONUS_SLOT]

  const goToBonusPuzzle = useCallback(() => {
    setShowCompletionModal(false)
    setMode('daily')
    setDailyIdx(BONUS_SLOT)
  }, [])

  const handleStatsClick = useCallback(() => {
    if (curateMode) {
      const entry = roster[curateIdx]
      const p = entry?.puzzle
      if (!entry || !p) return
      const text = formatCurateClipboard('honeycombs', entry.tier, entry.indexInTier + 1, p)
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
  }, [curateMode, roster, curateIdx])

  return (
    <div className="game-container honeycombs">
      <TopBar
        title={chrome.title}
        onHome={() => {
          goHome()
        }}
        puzzleChrome={{
          gameKey: GAME_KEYS.HONEYCOMBS,
          onStats: handleStatsClick,
          onHelp: () => setShowInstructions(true),
          onTutorial: () => {
            setMode('tutorial')
            setTutorialIdx(0)
          },
          hasTutorial: tutorialPuzzles.length > 0,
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
          rightSlot={
            <YesterdaySolutionNavButton
              playbackEnabled={curateSolutionControls?.playbackEnabled ?? false}
              playbackStatus={curateSolutionControls?.playbackStatus ?? 'off'}
              onTogglePlayback={() => curateSolutionControls?.togglePlayback()}
              onReset={() => curateSolutionControls?.onReset()}
              canReset={curateSolutionControls?.canReset ?? false}
            />
          }
        />
      ) : mode === 'tutorial' ? (
        <div className="level-nav">
          <div className="left-spacer" aria-hidden />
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
                <span className="sub">Play Tutorial</span>
                <span className="num">{tutorialIdx + 1}</span>
              </div>
              {tutorialIdx === 0 && !tutorialHintPathDismissed && (
                <DismissibleHintToast
                  message={HONEYCOMBS_TUTORIAL_HINT_PATH}
                  align="center"
                  onDismiss={() => setTutorialHintPathDismissed(true)}
                />
              )}
              {tutorialIdx === 1 && !tutorialHintEraseDismissed && (
                <DismissibleHintToast
                  message={HONEYCOMBS_TUTORIAL_HINT_ERASE}
                  align="center"
                  onDismiss={() => setTutorialHintEraseDismissed(true)}
                />
              )}
              {tutorialIdx === 3 && !tutorialHintKeyboardDismissed && (
                <DismissibleHintToast
                  message={HONEYCOMBS_TUTORIAL_HINT_KEYBOARD}
                  align="center"
                  onDismiss={() => setTutorialHintKeyboardDismissed(true)}
                />
              )}
              {tutorialIdx === 4 && !tutorialHintStarDismissed && (
                <DismissibleHintToast
                  message={HONEYCOMBS_TUTORIAL_HINT_STAR}
                  align="center"
                  onDismiss={() => setTutorialHintStarDismissed(true)}
                />
              )}
            </div>
            <button
              className={`nav-arrow ${tutorialIdx === tutorialPuzzles.length - 1 ? 'disabled' : ''}`}
              onClick={() => {
                if (tutorialIdx < tutorialPuzzles.length - 1) setTutorialIdx((i) => i + 1)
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
                setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.HONEYCOMBS, 0) ?? 0)
              }}
            >
              {CTA_LABELS.SKIP_TUTORIAL}
            </button>
          </div>
        </div>
      ) : (
        <div className="level-nav">
          <div className="left-spacer" aria-hidden />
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
              />
            </div>
          </div>
          <div className="level-nav__right-slot">
            <GameShareNavButton
              gameKey={GAME_KEYS.HONEYCOMBS}
              dateKey={daily.key}
              canShare={canShareHub}
            />
          </div>
        </div>
      )}

      <HoneycombsBoard
        key={honeycombsBoardKey}
        puzzle={activePuzzles[activePuzzleIdx] as HoneycombsPuzzle}
        puzzleIdx={activePuzzleIdx}
        totalPuzzles={activePuzzles.length}
        dateKey={curateMode ? 'curate' : daily.key}
        hubBaseHref={import.meta.env.BASE_URL}
        onRequestNextPuzzle={onRequestNext}
        onCompletionsUpdated={bumpCompletions}
        onNewPerfectSolve={onNewPerfectSolve}
        isBlockingModalOpen={() => modalsOpenRef.current}
        onWin={handleWinAnimationComplete}
        trackCompletion={!curateMode && mode === 'daily'}
        finalSolvedAction={mode === 'tutorial' ? tutorialFinalAction : bonusFinalAction}
        onHubCompleteCtaPauseChange={setSuitePauseAllPuzzlesCta}
        curateSolutionPlayback={curateMode}
        onCurateSolutionControls={curateMode ? onCurateSolutionControls : undefined}
      />

      <SharedModalShell
        show={showInstructions}
        onClose={closeInstructions}
        intent={MODAL_INTENTS.INSTRUCTIONS}
      >
        <InstructionsTitle>Honeycombs</InstructionsTitle>
        <InstructionsBody>
          <InstructionsIcon>
            <HoneycombsIcon size={64} />
          </InstructionsIcon>
          <p>Number the hexagons in order to form a complete path.</p>
        </InstructionsBody>
        <InstructionsActions>
          {!hasSeenInstructions ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                closeInstructions()
                setMode('tutorial')
                setTutorialIdx(0)
              }}
            >
              {CTA_LABELS.PLAY_TUTORIAL_UPPER}
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                closeInstructions()
                setMode('daily')
                setDailyIdx(clampDailyIndexToTierPrefs(GAME_KEYS.HONEYCOMBS, 0) ?? 0)
              }}
            >
              {CTA_LABELS.PLAY_TODAY}
            </button>
          )}
        </InstructionsActions>
      </SharedModalShell>

      <SimpleGameStatsModal
        show={showStats}
        onClose={() => setShowStats(false)}
        gameKey={GAME_KEYS.HONEYCOMBS}
        dailySuiteFooter={{
          dateKey: daily.key,
          completions,
          perfects,
        }}
      />

      <SuiteGameCompletionModal
        show={showCompletionModal}
        onClose={() => setShowCompletionModal(false)}
        gameKey={GAME_KEYS.HONEYCOMBS}
        dateKey={daily.key}
        hubDiceCompletions={completions}
        hubDicePerfects={perfects}
        bonusUnlocked={bonusUnlocked}
        bonusComplete={bonusDone}
        onBonusPuzzle={goToBonusPuzzle}
      />
      <PerfectSolveIntroModal
        show={showPerfectSolveIntro}
        onClose={() => setShowPerfectSolveIntro(false)}
        onNextPuzzle={(() => {
          const n = nextIncompleteEnabledTierExcluding(GAME_KEYS.HONEYCOMBS, daily.key, dailyIdx)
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
