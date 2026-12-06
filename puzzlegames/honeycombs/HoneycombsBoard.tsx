import { useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from 'react'
import type { CSSProperties } from 'react'
import { CTA_LABELS } from '@shared-contracts/ctaLabels'
import {
  HEX_R,
  HONEYCOMBS_MAX_HEX_SCREEN_CR_PX,
  hexPoints,
  buildCells,
  computeViewBox,
  buildPathTrace,
} from './honeycombsGeometry'
import {
  saveGameState,
  loadGameState,
  clearGameState,
  markSolved,
  completionKey,
  slotDifficulty,
  puzzleFingerprint,
} from './honeycombsPersistence'
import useHoneycombsTrace from './useHoneycombsTrace'
import {
  useHoneycombsSolutionPlayback,
  type HoneycombsPlaybackStatus,
} from './useHoneycombsSolutionPlayback'
import { solutionPlaybackSteps } from './honeycombsSolver'
import SmartRightButton from '@shared/SmartRightButton'
import { GAME_KEYS } from '@shared-contracts/gameChrome'
import { nextIncompleteEnabledTierExcluding } from '@shared-contracts/suiteDashboardPreferences'
import { trackAnalyticsEvent, COMPLETE_PUZZLE, UNDO_PUZZLE } from '@shared-contracts/mixpanel.js'
import type {
  HoneycombsCell,
  HoneycombsFinalSolvedAction,
  HoneycombsMoveSnapshot,
  HoneycombsPathTrace,
  HoneycombsPuzzle,
  HoneycombsSize,
} from './types'

/** Controls for curate Show Solution (right-slot YesterdaySolutionNavButton). */
export type HoneycombsCurateSolutionControls = {
  playbackEnabled: boolean
  playbackStatus: HoneycombsPlaybackStatus
  togglePlayback: () => void
  onReset: () => void
  canReset: boolean
}

// ─── keyboard layouts ────────────────────────────────────────────────────────

const KB_ROWS: Record<HoneycombsSize, number[][]> = {
  small: [
    [1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10],
  ],
  medium: [
    [1, 2, 3, 4, 5, 6, 7],
    [8, 9, 10, 11, 12, 13, 14],
  ],
  large: [
    [1, 2, 3, 4, 5, 6, 7],
    [8, 9, 10, 11, 12, 13],
    [14, 15, 16, 17, 18, 19],
  ],
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function cellKey(r: number, c: number): string {
  return `${r},${c}`
}

/**
 * Build the baseline (clue-seeded) cell array for a puzzle.
 * cx/cy are in final SVG viewBox coordinates (raw + offX/offY).
 */
function buildBaselineCells(puzzle: HoneycombsPuzzle): HoneycombsCell[] {
  const rawCells = buildCells(puzzle.size)
  const { offX, offY } = computeViewBox(puzzle.size)
  const clueMap: Record<string, number> = {}
  for (const [r, c, v] of puzzle.clues) clueMap[cellKey(r, c)] = v
  return rawCells.map(({ row, col, cx, cy }) => ({
    row,
    col,
    cx: cx + offX,
    cy: cy + offY,
    value: clueMap[cellKey(row, col)] ?? null,
    isClue: !!clueMap[cellKey(row, col)],
  }))
}

function computeActiveDigitMinMissing(cells: HoneycombsCell[]): number | null {
  const n = cells.length
  const placed = new Set(cells.map((c) => c.value).filter((v): v is number => v !== null))
  for (let k = 1; k <= n; k++) {
    if (!placed.has(k)) return k
  }
  return null
}

function computeActiveDigitAfterFill(cells: HoneycombsCell[], lastPlaced: number): number | null {
  const n = cells.length
  const placed = new Set(cells.map((c) => c.value).filter((v): v is number => v !== null))
  if (placed.size >= n) return null
  for (let k = lastPlaced + 1; k <= n; k++) {
    if (!placed.has(k)) return k
  }
  for (let k = 1; k <= n; k++) {
    if (!placed.has(k)) return k
  }
  return null
}

function cellClassName(cell: HoneycombsCell): string {
  if (cell.isClue) return 'hex-cell given'
  if (cell.value !== null) return 'hex-cell filled'
  return 'hex-cell empty'
}

function keyClassName(
  num: number,
  clueSet: Set<number>,
  playerUsedSet: Set<number>,
  activeDigit: number | null,
  solved: boolean
): string {
  if (clueSet.has(num)) return 'kb-key kb-clue'
  if (playerUsedSet.has(num)) return 'kb-key used'
  const base = 'kb-key available'
  if (!solved && num === activeDigit) return base + ' kb-active'
  return base
}

// ─── component ───────────────────────────────────────────────────────────────

export interface HoneycombsBoardProps {
  puzzle: HoneycombsPuzzle
  puzzleIdx: number
  totalPuzzles: number
  dateKey: string
  trackCompletion: boolean
  onWin: (idx: number) => void
  onRequestNextPuzzle: () => void
  onCompletionsUpdated: () => void
  onNewPerfectSolve?: () => void
  isBlockingModalOpen: () => boolean
  finalSolvedAction: HoneycombsFinalSolvedAction | null
  hubBaseHref: string
  onHubCompleteCtaPauseChange?: (pause: boolean) => void
  /** Enable curate Show Solution number-step playback. */
  curateSolutionPlayback?: boolean
  onCurateSolutionControls?: (controls: HoneycombsCurateSolutionControls) => void
}

/**
 * The Honeycombs game board: SVG hex grid + keyboard.
 *
 * Layout uses the shared `.game-stage` pattern. The SVG carries a dynamic
 * `viewBox` and `aspectRatio` computed from the puzzle size, so CSS can scale
 * it without any DOM measurement.
 */
export default function HoneycombsBoard({
  puzzle,
  puzzleIdx,
  totalPuzzles,
  dateKey,
  trackCompletion,
  onWin,
  onRequestNextPuzzle,
  onCompletionsUpdated,
  onNewPerfectSolve,
  isBlockingModalOpen,
  finalSolvedAction,
  hubBaseHref,
  onHubCompleteCtaPauseChange,
  curateSolutionPlayback = false,
  onCurateSolutionControls,
}: HoneycombsBoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const boardWrapRef = useRef<HTMLDivElement | null>(null)
  const keyboardRef = useRef<HTMLDivElement | null>(null)
  const trayRef = useRef<HTMLDivElement | null>(null)
  const { runTrace, clearTrace, notifyUserInput } = useHoneycombsTrace(svgRef)
  const isBlockingModalOpenRef = useRef<() => boolean>(isBlockingModalOpen)
  useLayoutEffect(() => {
    isBlockingModalOpenRef.current = isBlockingModalOpen
  })

  // ─── game state ────────────────────────────────────────────────────────────

  const [cells, setCells] = useState<HoneycombsCell[]>(() => buildBaselineCells(puzzle))
  const [activeDigit, setActiveDigit] = useState<number | null>(() =>
    computeActiveDigitMinMissing(buildBaselineCells(puzzle))
  )
  const [moveHistory, setMoveHistory] = useState<HoneycombsMoveSnapshot[]>([])
  const [solved, setSolved] = useState(false)
  const [postWinCtaAttention, setPostWinCtaAttention] = useState(false)
  const [boardMaxHeightPx, setBoardMaxHeightPx] = useState<number | null>(null)
  const usedUndoOrResetRef = useRef<boolean>(false)
  const cellsRef = useRef(cells)
  const moveHistoryRef = useRef(moveHistory)
  const activeDigitRef = useRef(activeDigit)
  const solvedRef = useRef(solved)
  cellsRef.current = cells
  moveHistoryRef.current = moveHistory
  activeDigitRef.current = activeDigit
  solvedRef.current = solved

  const playbackSteps = useMemo(
    () => (curateSolutionPlayback ? solutionPlaybackSteps(puzzle) : []),
    [curateSolutionPlayback, puzzle]
  )

  // ─── viewBox (memoised; changes only when puzzle size changes) ─────────────

  const vb = useMemo(() => computeViewBox(puzzle.size), [puzzle.size])

  /**
   * Board wrapper sizing via CSS custom properties.
   *
   * React's inline style handling can silently drop modern CSS functions like
   * min()/max()/calc(var(...)). So we pass the dynamic geometry values as CSS
   * custom properties and let a pure CSS rule in honeycombs.css do the actual
   * width / max-height / aspect-ratio work. See `.hc-board-wrap` there.
   */
  const boardCapVars = useMemo<CSSProperties>(() => {
    const sCap = HONEYCOMBS_MAX_HEX_SCREEN_CR_PX / HEX_R
    const minBoardHeight = Math.ceil((280 * vb.h) / vb.w)
    const vars: Record<string, string> = {
      '--hc-geom-cap-w': `${Math.round(sCap * vb.w)}px`,
      '--hc-ar': (vb.w / vb.h).toFixed(4),
      '--hc-aspect': `${vb.w} / ${vb.h}`,
      '--hc-min-h': `${minBoardHeight}px`,
    }
    if (boardMaxHeightPx != null) vars['--hc-live-max-h'] = `${Math.max(0, boardMaxHeightPx)}px`
    return vars as CSSProperties
  }, [vb.w, vb.h, boardMaxHeightPx])

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return

    const recomputeBoardHeight = () => {
      const stage = stageRef.current
      const boardWrap = boardWrapRef.current
      const keyboard = keyboardRef.current
      const tray = trayRef.current
      if (!stage || !boardWrap || !keyboard || !tray) return

      const stageRect = stage.getBoundingClientRect()
      const stageStyle = window.getComputedStyle(stage)
      const stagePaddingTop = parseFloat(stageStyle.paddingTop) || 0
      const stagePaddingBottom = parseFloat(stageStyle.paddingBottom) || 0
      const nextMax = Math.floor(stageRect.height - stagePaddingTop - stagePaddingBottom)
      setBoardMaxHeightPx((current) => {
        if (current != null && Math.abs(current - nextMax) <= 1) return current
        return nextMax
      })
    }

    let frame = 0
    const scheduleRecompute = () => {
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        recomputeBoardHeight()
      })
    }

    scheduleRecompute()
    window.addEventListener('resize', scheduleRecompute)
    window.visualViewport?.addEventListener('resize', scheduleRecompute)
    window.visualViewport?.addEventListener('scroll', scheduleRecompute)

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => scheduleRecompute())
      if (stageRef.current) resizeObserver.observe(stageRef.current)
      if (boardWrapRef.current) resizeObserver.observe(boardWrapRef.current)
      if (keyboardRef.current) resizeObserver.observe(keyboardRef.current)
      if (trayRef.current) resizeObserver.observe(trayRef.current)
      const gameContainer = boardWrapRef.current?.closest('.game-container.honeycombs')
      if (gameContainer) resizeObserver.observe(gameContainer)
    }

    return () => {
      if (frame) cancelAnimationFrame(frame)
      resizeObserver?.disconnect()
      window.removeEventListener('resize', scheduleRecompute)
      window.visualViewport?.removeEventListener('resize', scheduleRecompute)
      window.visualViewport?.removeEventListener('scroll', scheduleRecompute)
    }
  }, [puzzle.size, solved, moveHistory.length])

  // ─── init / puzzle change ──────────────────────────────────────────────────

  useEffect(() => {
    clearTrace()
    const baseline = buildBaselineCells(puzzle)
    const loaded = loadGameState(puzzleIdx, puzzle, baseline, dateKey)
    if (loaded) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCells(loaded.cells)

      setSolved(loaded.solved)

      setMoveHistory(loaded.moveHistory)

      setActiveDigit(loaded.activeDigit ?? computeActiveDigitMinMissing(loaded.cells))
      usedUndoOrResetRef.current = loaded.usedUndoOrReset
    } else {
      clearGameState(puzzleIdx, dateKey)

      setCells(baseline)

      setSolved(false)

      setMoveHistory([])

      setActiveDigit(computeActiveDigitMinMissing(baseline))
      usedUndoOrResetRef.current = false
    }
    // puzzle identity (not reference) drives the reset; dateKey scopes storage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzleIdx, dateKey])

  useEffect(() => {
    queueMicrotask(() => setPostWinCtaAttention(false))
  }, [puzzleIdx])

  // ─── keyboard shortcut (physical keys 1-9, 0→10) ──────────────────────────

  useEffect(() => {
    const n = cells.length
    const clueSet = new Set<number>(puzzle.clues.map(([, , v]) => v))
    const playerUsed = new Set<number>(
      cells.filter((c) => !c.isClue && c.value !== null).map((c) => c.value as number)
    )
    function handleKeydown(e: KeyboardEvent): void {
      if (e.defaultPrevented) return
      const t = e.target as (HTMLElement & { isContentEditable?: boolean }) | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      if (isBlockingModalOpenRef.current?.()) return
      const key = e.key
      if (key === 'Escape') {
        if (isBlockingModalOpenRef.current?.()) return
        e.preventDefault()
        notifyUserInput()
        setActiveDigit((cur) => (cur === null ? computeActiveDigitMinMissing(cells) : cur))
        return
      }
      let d: number | null = null
      if (key >= '1' && key <= '9') d = parseInt(key, 10)
      else if (key === '0') d = 10
      if (d !== null && d <= n && !clueSet.has(d) && !playerUsed.has(d) && !solved) {
        const digit = d
        e.preventDefault()
        notifyUserInput()
        setActiveDigit(digit)
      }
    }
    document.addEventListener('keydown', handleKeydown)
    return () => document.removeEventListener('keydown', handleKeydown)
  }, [cells, puzzle.clues, solved, notifyUserInput])

  // ─── double-tap prevention ─────────────────────────────────────────────────

  useEffect(() => {
    let lastTouchEnd = 0
    function onTouchEnd(e: TouchEvent): void {
      const now = Date.now()
      const target = e.target as Element | null
      if (
        now - lastTouchEnd <= 300 &&
        target?.closest?.('button, .kb-key, #hex-grid, .button-tray')
      ) {
        e.preventDefault()
      }
      lastTouchEnd = now
    }
    document.addEventListener('touchend', onTouchEnd, { passive: false })
    return () => document.removeEventListener('touchend', onTouchEnd)
  }, [])

  // ─── win helper ────────────────────────────────────────────────────────────

  const commitWin = useCallback(
    (
      winCells: HoneycombsCell[],
      trace: HoneycombsPathTrace,
      winHistory: HoneycombsMoveSnapshot[]
    ) => {
      setSolved(true)
      const ck = completionKey(puzzleIdx, dateKey, trackCompletion)
      let before: string | null = null
      if (ck) {
        try {
          before = localStorage.getItem(ck)
        } catch {
          // ignore
        }
      }
      markSolved(
        puzzleIdx,
        usedUndoOrResetRef.current,
        dateKey,
        trackCompletion,
        onCompletionsUpdated
      )
      if (trackCompletion && ck && onNewPerfectSolve) {
        try {
          const after = localStorage.getItem(ck)
          if (after === '2' && before !== '2') onNewPerfectSolve()
        } catch {
          // ignore
        }
      }
      if (trackCompletion)
        trackAnalyticsEvent(COMPLETE_PUZZLE, 'honeycombs', slotDifficulty(puzzleIdx))
      saveGameState({
        idx: puzzleIdx,
        puzzle,
        cells: winCells,
        solved: true,
        activeDigit,
        moveHistory: winHistory,
        usedUndoOrReset: usedUndoOrResetRef.current,
        dateKey,
      })
      if (trackCompletion) {
        const next = nextIncompleteEnabledTierExcluding(GAME_KEYS.HONEYCOMBS, dateKey, puzzleIdx)
        if (next !== null) setPostWinCtaAttention(true)
      } else if (puzzleIdx < totalPuzzles - 1) {
        setPostWinCtaAttention(true)
      }
      runTrace(trace, () => onWin?.(puzzleIdx))
    },
    [
      puzzleIdx,
      totalPuzzles,
      puzzle,
      activeDigit,
      dateKey,
      trackCompletion,
      onCompletionsUpdated,
      onNewPerfectSolve,
      runTrace,
      onWin,
    ]
  )

  /** Place the next missing solution number (refs so interval ticks see fresh state). */
  const applyPlaybackStep = useCallback(() => {
    if (solvedRef.current) return { ok: false as const }
    const curCells = cellsRef.current
    const curHistory = moveHistoryRef.current
    const placed = new Set(
      curCells.map((c) => c.value).filter((v): v is number => v !== null)
    )
    const next = playbackSteps.find((s) => !placed.has(s.value))
    if (!next) return { ok: true as const, done: true as const }

    const target = curCells.find((c) => c.row === next.row && c.col === next.col)
    if (!target || target.isClue || target.value !== null) return { ok: false as const }

    const newHistory = [...curHistory, curCells.map((c) => c.value)]
    const newCells = curCells.map((c) =>
      c.row === next.row && c.col === next.col ? { ...c, value: next.value } : c
    )
    const nextActive = computeActiveDigitAfterFill(newCells, next.value)
    setMoveHistory(newHistory)
    setCells(newCells)
    setActiveDigit(nextActive)
    moveHistoryRef.current = newHistory
    cellsRef.current = newCells
    activeDigitRef.current = nextActive

    const allNowFilled = newCells.every((c) => c.value !== null)
    if (allNowFilled) {
      const trace = buildPathTrace(newCells, puzzle.size)
      if (trace.complete) {
        commitWin(newCells, trace, newHistory)
        return { ok: true as const, done: true as const }
      }
      return { ok: false as const }
    }

    saveGameState({
      idx: puzzleIdx,
      puzzle,
      cells: newCells,
      solved: false,
      activeDigit: nextActive,
      moveHistory: newHistory,
      usedUndoOrReset: usedUndoOrResetRef.current,
      dateKey,
    })
    return { ok: true as const, done: false as const }
  }, [playbackSteps, puzzle, puzzleIdx, dateKey, commitWin])

  const {
    playbackStatus,
    playbackEnabled,
    togglePlayback,
    noteManualInteraction,
    stopPlayback,
  } = useHoneycombsSolutionPlayback({
    active: curateSolutionPlayback,
    stepCount: playbackSteps.length,
    resetKey: `${dateKey}:${puzzleIdx}:${puzzleFingerprint(puzzle) ?? ''}`,
    isInitial: moveHistory.length === 0 && !solved,
    onStep: applyPlaybackStep,
  })

  // ─── handlers ─────────────────────────────────────────────────────────────

  const handleClueCellClick = useCallback(
    (row: number, col: number) => {
      if (solved) return
      noteManualInteraction()
      notifyUserInput()
      const cell = cells.find((c) => c.row === row && c.col === col)
      if (!cell?.isClue || cell.value === null) return
      setActiveDigit(computeActiveDigitAfterFill(cells, cell.value))
    },
    [solved, cells, notifyUserInput, noteManualInteraction]
  )

  const handleCellClick = useCallback(
    (row: number, col: number) => {
      if (solved) return
      noteManualInteraction()
      notifyUserInput()
      const cell = cells.find((c) => c.row === row && c.col === col)
      if (!cell || cell.isClue) return

      if (cell.value !== null) {
        if (cell.value === activeDigit) {
          setActiveDigit(computeActiveDigitAfterFill(cells, cell.value))
          return
        }
        // erase: push history and restore digit as active
        usedUndoOrResetRef.current = true
        const newHistory = [...moveHistory, cells.map((c) => c.value)]
        const newCells = cells.map((c) =>
          c.row === row && c.col === col ? { ...c, value: null } : c
        )
        setMoveHistory(newHistory)
        setCells(newCells)
        setActiveDigit(cell.value)
        saveGameState({
          idx: puzzleIdx,
          puzzle,
          cells: newCells,
          solved: false,
          activeDigit: cell.value,
          moveHistory: newHistory,
          usedUndoOrReset: true,
          dateKey,
        })
        return
      }

      if (activeDigit === null) return
      // block if this number is already a clue on another cell
      if (
        cells.some((c) => c.value === activeDigit && c.isClue && !(c.row === row && c.col === col))
      )
        return

      const newHistory = [...moveHistory, cells.map((c) => c.value)]
      const newCells = cells.map((c) =>
        c.row === row && c.col === col ? { ...c, value: activeDigit } : c
      )
      const nextActive = computeActiveDigitAfterFill(newCells, activeDigit)

      setMoveHistory(newHistory)
      setCells(newCells)
      setActiveDigit(nextActive)

      const allNowFilled = newCells.every((c) => c.value !== null)
      if (allNowFilled) {
        const trace = buildPathTrace(newCells, puzzle.size)
        if (trace.complete) {
          commitWin(newCells, trace, newHistory)
          return
        }
      }

      saveGameState({
        idx: puzzleIdx,
        puzzle,
        cells: newCells,
        solved: false,
        activeDigit: nextActive,
        moveHistory: newHistory,
        usedUndoOrReset: usedUndoOrResetRef.current,
        dateKey,
      })
    },
    [
      solved,
      cells,
      activeDigit,
      moveHistory,
      puzzle,
      puzzleIdx,
      dateKey,
      notifyUserInput,
      noteManualInteraction,
      commitWin,
    ]
  )

  const handleKeyPress = useCallback(
    (num: number) => {
      if (solved) return
      noteManualInteraction()
      notifyUserInput()
      const clueSet = new Set<number>(puzzle.clues.map(([, , v]) => v))
      if (clueSet.has(num)) return
      const playerUsed = new Set<number>(
        cells.filter((c) => !c.isClue && c.value !== null).map((c) => c.value as number)
      )
      if (playerUsed.has(num)) return
      setActiveDigit(num)
    },
    [solved, cells, puzzle.clues, notifyUserInput, noteManualInteraction]
  )

  const handleUndo = useCallback(() => {
    if (!moveHistory.length) return
    noteManualInteraction()
    notifyUserInput()
    usedUndoOrResetRef.current = true
    trackAnalyticsEvent(UNDO_PUZZLE, 'honeycombs', slotDifficulty(puzzleIdx))
    const prev = moveHistory[moveHistory.length - 1]
    if (!prev) return
    const newHistory = moveHistory.slice(0, -1)
    const newCells = cells.map((c, i) => ({ ...c, value: prev[i] as number | null }))
    const newActiveDigit = computeActiveDigitMinMissing(newCells)
    setCells(newCells)
    setMoveHistory(newHistory)
    setActiveDigit(newActiveDigit)
    setSolved(false)
    saveGameState({
      idx: puzzleIdx,
      puzzle,
      cells: newCells,
      solved: false,
      activeDigit: newActiveDigit,
      moveHistory: newHistory,
      usedUndoOrReset: true,
      dateKey,
    })
  }, [moveHistory, cells, puzzle, puzzleIdx, dateKey, notifyUserInput, noteManualInteraction])

  const handleClearAll = useCallback(() => {
    if (!moveHistory.length && !solved) return
    stopPlayback()
    notifyUserInput()
    usedUndoOrResetRef.current = true
    const baseline = buildBaselineCells(puzzle)
    const newCells = cells.map((cell) => {
      const base = baseline.find((b) => b.row === cell.row && b.col === cell.col)
      return base ? { ...cell, value: base.value } : cell
    })
    const newActiveDigit = computeActiveDigitMinMissing(newCells)
    setCells(newCells)
    setMoveHistory([])
    setActiveDigit(newActiveDigit)
    setSolved(false)
    clearTrace()
    saveGameState({
      idx: puzzleIdx,
      puzzle,
      cells: newCells,
      solved: false,
      activeDigit: newActiveDigit,
      moveHistory: [],
      usedUndoOrReset: true,
      dateKey,
    })
  }, [
    moveHistory.length,
    solved,
    cells,
    puzzle,
    puzzleIdx,
    dateKey,
    notifyUserInput,
    stopPlayback,
    clearTrace,
  ])

  const handleCheck = useCallback(() => {
    const allFilled = cells.every((c) => c.value !== null)
    if (!allFilled || solved) return
    noteManualInteraction()
    notifyUserInput()
    const trace = buildPathTrace(cells, puzzle.size)
    if (!trace.complete) {
      if (trace.bad || !trace.cells.length) return
      runTrace(trace, null)
    } else {
      commitWin(cells, trace, moveHistory)
    }
  }, [
    cells,
    solved,
    puzzle.size,
    moveHistory,
    notifyUserInput,
    noteManualInteraction,
    commitWin,
    runTrace,
  ])

  useEffect(() => {
    if (!onCurateSolutionControls) return
    onCurateSolutionControls({
      playbackEnabled,
      playbackStatus,
      togglePlayback,
      onReset: handleClearAll,
      canReset: moveHistory.length > 0 || solved,
    })
  }, [
    onCurateSolutionControls,
    playbackEnabled,
    playbackStatus,
    togglePlayback,
    handleClearAll,
    moveHistory.length,
    solved,
  ])

  // ─── derived display values ────────────────────────────────────────────────

  const clueSet = useMemo(() => new Set(puzzle.clues.map(([, , v]) => v)), [puzzle.clues])
  const playerUsedSet = useMemo(
    () => new Set(cells.filter((c) => !c.isClue && c.value !== null).map((c) => c.value as number)),
    [cells]
  )
  const allFilled = cells.every((c) => c.value !== null)
  const numRows = KB_ROWS[puzzle.size]

  const smartPrimaryLabel = useMemo(() => {
    if (!solved) {
      if (allFilled) return 'Check'
      return null
    }
    if (trackCompletion) {
      const next = nextIncompleteEnabledTierExcluding(GAME_KEYS.HONEYCOMBS, dateKey, puzzleIdx)
      if (next !== null) return CTA_LABELS.NEXT_PUZZLE
      if (finalSolvedAction?.label) return finalSolvedAction.label
      if (hubBaseHref) return CTA_LABELS.ALL_PUZZLES
      return null
    }
    if (puzzleIdx < totalPuzzles - 1) return CTA_LABELS.NEXT_PUZZLE
    if (finalSolvedAction?.label) return finalSolvedAction.label
    if (hubBaseHref) return CTA_LABELS.ALL_PUZZLES
    return null
  }, [
    solved,
    trackCompletion,
    dateKey,
    puzzleIdx,
    totalPuzzles,
    finalSolvedAction,
    hubBaseHref,
    allFilled,
  ])

  const smartPrimaryHref = useMemo(() => {
    if (!solved) return undefined
    if (trackCompletion) {
      const next = nextIncompleteEnabledTierExcluding(GAME_KEYS.HONEYCOMBS, dateKey, puzzleIdx)
      if (next !== null) return undefined
      if (finalSolvedAction?.href) return finalSolvedAction.href
      if (hubBaseHref && !finalSolvedAction?.label) return hubBaseHref
      return undefined
    }
    if (puzzleIdx === totalPuzzles - 1 && finalSolvedAction?.href) return finalSolvedAction.href
    if (puzzleIdx === totalPuzzles - 1 && hubBaseHref && !finalSolvedAction?.label)
      return hubBaseHref
    return undefined
  }, [solved, trackCompletion, dateKey, puzzleIdx, totalPuzzles, finalSolvedAction, hubBaseHref])

  useEffect(() => {
    onHubCompleteCtaPauseChange?.(
      smartPrimaryLabel === CTA_LABELS.ALL_PUZZLES || smartPrimaryLabel === CTA_LABELS.NEXT_PUZZLE
    )
  }, [smartPrimaryLabel, onHubCompleteCtaPauseChange])

  const handleSmartPrimaryClick = useCallback(() => {
    if (solved && trackCompletion) {
      const next = nextIncompleteEnabledTierExcluding(GAME_KEYS.HONEYCOMBS, dateKey, puzzleIdx)
      if (next !== null) {
        setPostWinCtaAttention(false)
        onRequestNextPuzzle?.()
        return
      }
      if (finalSolvedAction?.label && !finalSolvedAction.href) {
        finalSolvedAction.onClick?.()
        return
      }
      return
    }
    if (solved && !trackCompletion) {
      if (puzzleIdx < totalPuzzles - 1) {
        setPostWinCtaAttention(false)
        onRequestNextPuzzle?.()
        return
      }
      if (finalSolvedAction?.label && !finalSolvedAction.href) {
        finalSolvedAction.onClick?.()
        return
      }
      return
    }
    if (!solved && allFilled) handleCheck()
  }, [
    solved,
    trackCompletion,
    dateKey,
    puzzleIdx,
    totalPuzzles,
    allFilled,
    finalSolvedAction,
    onRequestNextPuzzle,
    handleCheck,
  ])

  // ─── render ────────────────────────────────────────────────────────────────

  return (
    <>
      <div ref={stageRef} className="game-stage" style={boardCapVars} data-testid="game-board">
        <div ref={boardWrapRef} className="hc-board-wrap" style={boardCapVars}>
          <svg
            id="hex-grid"
            ref={svgRef}
            viewBox={`0 0 ${vb.w} ${vb.h}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ display: 'block', width: '100%', height: '100%' }}
          >
            <g id="hex-cells">
              {cells.map((cell) => (
                <g
                  key={cellKey(cell.row, cell.col)}
                  className={cellClassName(cell)}
                  data-row={cell.row}
                  data-col={cell.col}
                  onPointerUp={(e) => {
                    e.stopPropagation()
                    if (cell.isClue) handleClueCellClick(cell.row, cell.col)
                    else handleCellClick(cell.row, cell.col)
                  }}
                >
                  <polygon points={hexPoints(cell.cx, cell.cy, HEX_R - 1)} />
                  <text
                    x={cell.cx}
                    y={cell.cy}
                    className="hex-label"
                    fontSize={cell.value !== null && cell.value >= 10 ? 12 : undefined}
                  >
                    {cell.value !== null ? cell.value : ''}
                  </text>
                </g>
              ))}
            </g>
            {/* #hex-trace is appended imperatively by useHoneycombsTrace */}
          </svg>
        </div>
      </div>

      <div id="keyboard" ref={keyboardRef}>
        {numRows.map((row, ri) => (
          <div key={ri} className="kb-row">
            {row
              .filter((n) => n <= cells.length)
              .map((n) => (
                <button
                  key={n}
                  type="button"
                  className={keyClassName(n, clueSet, playerUsedSet, activeDigit, solved)}
                  onPointerUp={
                    clueSet.has(n)
                      ? undefined
                      : (e) => {
                          e.stopPropagation()
                          handleKeyPress(n)
                        }
                  }
                >
                  {n}
                </button>
              ))}
          </div>
        ))}
      </div>

      <div className="button-tray" ref={trayRef} data-testid="game-tray">
        <button
          type="button"
          className="btn-secondary"
          disabled={moveHistory.length === 0}
          title="Undo last move"
          onClick={handleUndo}
        >
          Undo
        </button>
        <SmartRightButton
          primaryLabel={smartPrimaryLabel || undefined}
          primaryHref={smartPrimaryHref}
          onPrimaryClick={smartPrimaryHref ? undefined : handleSmartPrimaryClick}
          attention={postWinCtaAttention && smartPrimaryLabel === CTA_LABELS.NEXT_PUZZLE}
          resetDisabled={moveHistory.length === 0}
          onReset={handleClearAll}
        />
      </div>
    </>
  )
}
