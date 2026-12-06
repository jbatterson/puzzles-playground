# Graduating a playground game into daily-puzzles

Playground is the lab. daily-puzzles is the live site. A game is ready to move when friends have been playing it here and the behavior feels settled.

daily-puzzles is a TypeScript single-page app (`/daily/:gameKey`). This repo is JavaScript with one HTML page per game. Expect a JS → TSX pass at port time. Do not convert playground to TypeScript just to match.

Puzzle ledgers in this repo are the source of truth for **Tumblebug**, **Scuttlebug**, and **Roly Poly**. When those move, replace the live Roly Poly pool with playground's `puzzles.js` rather than merging the two ledgers.

## Port order

1. **Shared contracts the game imports**, plus their tests. Live does not yet have Bonus, Yesterday, or stale-gameState pruning. Bring those modules before the game that uses them.
2. **Game folder and icons.** Copy the React game, CSS, engine (if any), and `puzzles.js`. Leave playground `index.html` / `main.jsx` behind — live mounts games from its router.
3. **Live registries.** Add the game key in `GAME_KEYS`, the hub card (or leave the card commented out for a soft launch), suite prefs, puzzle schema check, header parity list, apple-touch icon, and e2e fixture.

Soft launch: wire the route first and leave the hub card off, the way live already does for Roly Poly.

Browser storage: bring `shared-contracts/safeStorage.js` with the games and route their completion, moves, and resume-board writes through `safeSetItem`. Each browser caps storage per site; plain `localStorage.setItem` inside `try/catch` fails silently once it fills, so stars, completions, and resume boards stop saving with no error. Renames go through `migrateLegacyGameSlug.js`, which moves keys and drops old resume boards rather than copying them. The hub's `?storage` page shows what a browser has saved.

Result-screen bug puns for Tumblebug (`You Dung Good!` and the rest) are intentional for now. They live only in `shared-contracts/suiteCompletionHeadlines.js`.

## Board styling (all grid games)

Scurry, Scuttlebug, Tumblebug, Roly Poly, Sum Tiles and Productiles share one board frame and grid-line look from `src/shared/gridBoard.css`. Bring that file with any of them. The canvas tile games also need `src/shared/gridBoardStyle.js` and `src/shared/tileGameDraw.js`. See [css-style.md](css-style.md) for the class names.

Live's `scurry.css` has its own `.grid-line` border rule. Delete it when `gridBoard.css` lands, or it will fight the shared one. Live's Roly Poly CSS and the tile games' `.tiles-canvas-game` frame rules get replaced the same way.

## Tumblebug

Key: `tumblebug`. Display title: **Tumblebug**.

| Bring | Path |
| --- | --- |
| UI | `puzzlegames/tumblebug/tumblebug.jsx` |
| Styles | `puzzlegames/tumblebug/tumblebug.css`, `src/shared/gridBoard.css` |
| Rules | `puzzlegames/tumblebug/engine.js` |
| Ledger | `puzzlegames/tumblebug/puzzles.js` |
| Icon | `src/shared/icons/TumblebugIcon.jsx` |
| Beetle drawing | `src/shared/icons/tumblebugSvg.js` (`SVG_TUMBLEBUG`; same file also exports `SVG_SCUTTLEBUG`) |

Contracts this game imports:

- `gameChrome`, `chromeUi`, `ctaLabels`, `modalIntents`
- `dailyPuzzleDate`, `hubEntry`, `hubSharePlaintext`
- `suiteDashboardPreferences`, `tutorialResume`
- `yesterdayPractice`
- `bonusPuzzle`, `bonusCompletionTimer`

Also used by the page shell: `pruneGameStateStorage` and `migrateLegacyTumblebugStorage` (friends' old `dungbeetle:` saves). Live will not need the migration unless someone already played under the old slug on the live domain.

Puzzle tools: `tools/tetromino/`. Finder mode is `--mode=tumblebug` (`npm run find:tumblebug`). Difficulty check: `tools/tetromino/tumblebugDifScore.mjs`. The solver flag `ballMode` means "this game has a ball" inside those tools.

## Scuttlebug

Key: `scuttlebug`. No bonus tier.

| Bring | Path |
| --- | --- |
| UI | `puzzlegames/scuttlebug/scuttlebug.jsx` |
| Styles | `puzzlegames/scuttlebug/scuttlebug.css`, `src/shared/gridBoard.css` |
| Rules | `puzzlegames/scuttlebug/engine.js` |
| Ledger | `puzzlegames/scuttlebug/puzzles.js` |
| Icon | `src/shared/icons/ScuttlebugIcon.jsx` |

Same shared contracts as Tumblebug except **no** `bonusPuzzle` or `bonusCompletionTimer`. It still uses `yesterdayPractice`.

Puzzle tools: `tools/tetromino/` with `--mode=scuttle` (`npm run find:scuttlebug`).

## Roly Poly

Key: `rolypoly`. Live already has a TypeScript game. Prefer updating that game's behavior and **replacing its ledger** with playground's `puzzles.js` (including the `bonus` tier). Do not paste `rolypoly.jsx` over the live TSX file.

| Bring | Path |
| --- | --- |
| Ledger | `puzzlegames/rolypoly/puzzles.js` |
| Styles to compare | `puzzlegames/rolypoly/rolypoly.css`, `src/shared/gridBoard.css` |
| Playground UI (reference only) | `puzzlegames/rolypoly/rolypoly.jsx` |
| Icons | `src/shared/icons/RolyPolyIcon.jsx`, `rolyPolyBugRolledSvg.js`, `rolyPolyBugUnrolledSvg.js` |

Contracts to land because playground Roly Poly uses them and live does not yet:

- `bonusPuzzle`, `bonusCompletionTimer`
- `yesterdayPractice`
- `pruneGameStateStorage`

Puzzle tools: `tools/rolypoly/`.
