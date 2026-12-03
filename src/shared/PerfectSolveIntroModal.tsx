import FloatingModalShell from './FloatingModalShell'
import SuiteCompletionTitle from './SuiteCompletionTitle'
import { MODAL_INTENTS, getModalCloseAriaLabel } from '@shared-contracts/modalIntents'
import { CTA_LABELS } from '@shared-contracts/ctaLabels'

/** One-time per game: explains the first optimal / ★ solve. */
export default function PerfectSolveIntroModal({
  show,
  onClose,
  onNextPuzzle,
}: {
  show: boolean
  onClose: () => void
  /** When another tier is unfinished today, navigate there and dismiss. */
  onNextPuzzle?: () => void
}) {
  const hasNext = typeof onNextPuzzle === 'function'

  return (
    <FloatingModalShell
      show={show}
      onClose={onClose}
      closeAriaLabel={getModalCloseAriaLabel(MODAL_INTENTS.PERFECT_SOLVE_INTRO)}
      intent={MODAL_INTENTS.PERFECT_SOLVE_INTRO}
      contentClassName="suite-completion-shell perfect-solve-intro-shell"
    >
      <SuiteCompletionTitle>Perfect Solve!</SuiteCompletionTitle>
      <div className="perfect-solve-intro-hub-tile-wrap">
        <div className="perfect-solve-intro-hub-tile" aria-hidden="true">
          ★
        </div>
      </div>
      <p className="perfect-solve-intro-body">You solved the puzzle on your first try.</p>
      <div className="suite-completion-actions-row perfect-solve-intro-actions">
        {hasNext ? (
          <button
            type="button"
            className="btn-primary suite-completion-action-btn"
            onClick={onNextPuzzle}
          >
            {CTA_LABELS.NEXT_PUZZLE}
          </button>
        ) : (
          <a
            href={import.meta.env.BASE_URL}
            className={
              hasNext
                ? 'btn-secondary suite-completion-action-btn suite-completion-all-puzzles'
                : 'btn-primary suite-completion-action-btn suite-completion-all-puzzles'
            }
            onClick={() => onClose()}
          >
            {CTA_LABELS.ALL_PUZZLES}
          </a>
        )}
      </div>
    </FloatingModalShell>
  )
}
