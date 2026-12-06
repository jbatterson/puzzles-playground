# CSS / style conventions

## Grid boards (`src/shared/gridBoard.css`)

Scurry, Scuttlebug, Tumblebug, Roly Poly, Sum Tiles and Productiles share one board look: a 3px near-black frame on white (the same thickness as the piece outlines), with 1.5px gray lines on each cell's right and bottom edge and a faint 1px navy line on its top and left edge.

All of that lives in `src/shared/gridBoard.css`. The file stands on its own: it does not depend on `.grid-line` or frame rules in `style.css`. The only outside value it reads is `--puzzle-grid-line` (with a fallback).

Each game imports it at the top of its component, before its own CSS:

```js
import '../../src/shared/gridBoard.css'
import './mygame.css'
```

Markup contract:

| Class                    | Where                                                                             |
| ------------------------ | --------------------------------------------------------------------------------- |
| `board-frame`            | The board wrapper (DOM boards), or the `<canvas>` itself (Sum Tiles, Productiles) |
| `board-unframed`         | Canvas boards only: the `#canvas-wrapper` around the canvas and clue labels       |
| `grid-line`              | One grid cell (DOM boards)                                                        |
| `grid-line--edge-right`  | Cells in the last column                                                          |
| `grid-line--edge-bottom` | Cells in the last row                                                             |

Per-game CSS keeps only what is specific to that game (cell contents, pieces, balls, bugs, sizing). Do not put borders or frame colors back in per-game CSS.

### Canvas boards

Sum Tiles and Productiles draw their grid lines with `drawTileGameGrid` in `src/shared/tileGameDraw.js`. The line colors and widths come from `src/shared/gridBoardStyle.js`. When you change a value in `gridBoard.css`, change it there too.
