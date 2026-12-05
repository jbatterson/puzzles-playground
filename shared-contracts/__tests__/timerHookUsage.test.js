import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

/**
 * The timer hooks only read one option each (`countingUnsolvedPuzzle`, `countingUnsolvedBonus`).
 * A game that passes other option names compiles fine but never counts, so its time comes out as 0:00.
 */

const GAMES_DIR = path.resolve('puzzlegames')

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return /\.(jsx?|tsx?)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : []
  })
}

/** Text of every `hookName(...)` call in a file (from the call to its closing `})`). */
function hookCalls(text, hookName) {
  const calls = []
  let from = 0
  for (;;) {
    const at = text.indexOf(`${hookName}(`, from)
    if (at < 0) return calls
    const end = text.indexOf('})', at)
    calls.push(text.slice(at, end < 0 ? at + 400 : end + 2))
    from = at + hookName.length
  }
}

const files = sourceFiles(GAMES_DIR).map((file) => ({
  name: path.relative(path.resolve('.'), file).replace(/\\/g, '/'),
  text: fs.readFileSync(file, 'utf8'),
}))

describe('timer hook usage', () => {
  it('finds the games that call the suite timer', () => {
    const callers = files.filter((f) => hookCalls(f.text, 'useSuiteCompletionTimer').length > 0)
    expect(callers.length).toBeGreaterThanOrEqual(7)
  })

  it.each(files.map((f) => [f.name, f.text]))(
    '%s passes the option the suite timer reads',
    (_name, text) => {
      for (const call of hookCalls(text, 'useSuiteCompletionTimer')) {
        expect(call).toContain('countingUnsolvedPuzzle')
      }
    }
  )

  it.each(files.map((f) => [f.name, f.text]))(
    '%s passes the option the bonus timer reads',
    (_name, text) => {
      for (const call of hookCalls(text, 'useBonusCompletionTimer')) {
        expect(call).toContain('countingUnsolvedBonus')
      }
    }
  )
})
