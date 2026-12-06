import { tileGameFillColor, TILE_GAME_HIGHLIGHT, TILE_GAME_INK } from './tileGamePalette.js'
import {
  BOARD_LINE_COLOR,
  BOARD_LINE_CSS_PX,
  BOARD_LINE_FAINT_COLOR,
  BOARD_LINE_FAINT_CSS_PX,
} from './gridBoardStyle.js'

/**
 * Browsers snap CSS border widths down to whole device pixels (minimum 1 device pixel), so the
 * DOM boards' 1.5px borders (gridBoard.css) render as 1px on a normal screen and 1.5px on a 2x
 * screen. Do the same here so the canvas lines look identical.
 */
function snappedBorderWidth(cssPx) {
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
  return Math.max(1, Math.floor(cssPx * dpr)) / dpr
}

/** Draws the board grid lines, matching the DOM boards' `.grid-line` cells (gridBoard.css). */
export function drawTileGameGrid(ctx, size, gs) {
  const extent = size * gs
  const lw = snappedBorderWidth(BOARD_LINE_CSS_PX)
  const faint = snappedBorderWidth(BOARD_LINE_FAINT_CSS_PX)

  // Faint line on each cell's top and left edge (including the board's top / left edge).
  ctx.fillStyle = BOARD_LINE_FAINT_COLOR
  for (let j = 0; j < size; j++) {
    ctx.fillRect(j * gs, 0, faint, extent)
    ctx.fillRect(0, j * gs, extent, faint)
  }

  // Gray line on each cell's right and bottom edge (interior only).
  ctx.fillStyle = BOARD_LINE_COLOR
  for (let j = 1; j < size; j++) {
    ctx.fillRect(j * gs - lw, 0, lw, extent)
    ctx.fillRect(0, j * gs - lw, extent, lw)
  }
}

/**
 * Draws one tile body as a single square-cornered rectangle that fills its grid cells edge to
 * edge, styled like the bug games' pieces (`.piece-block` in scuttlebug.css / tumblebug.css):
 *   - 3px dark outline around the whole tile, drawn inside the edge, so two touching tiles
 *     merge into one thick line
 *   - inside, one small highlight square per grid cell the tile covers (a 2x2 tile has four,
 *     a 1x3 has three): 2px translucent white line, 6px inside the cell edge, the same size as
 *     the highlight squares in the bug games
 * Cells smaller than 40px use thinner lines so the numbers keep room.
 * Positions are rounded to whole pixels so lines stay crisp while a tile is animating.
 * Numbers are drawn separately by each game.
 */
export function drawTileGameTile(ctx, t, gs) {
  const left = Math.round(t.x - (t.w * gs) / 2)
  const top = Math.round(t.y - (t.h * gs) / 2)
  const w = Math.round(t.w * gs)
  const h = Math.round(t.h * gs)

  const roomy = gs >= 40
  const outline = roomy ? 3 : 2
  const accentWidth = roomy ? 2 : 1
  const accentOffset = outline + (roomy ? 6 : 3)

  ctx.fillStyle = tileGameFillColor(t)
  ctx.fillRect(left, top, w, h)

  ctx.strokeStyle = TILE_GAME_INK
  ctx.lineWidth = outline
  ctx.strokeRect(left + outline / 2, top + outline / 2, w - outline, h - outline)

  ctx.strokeStyle = TILE_GAME_HIGHLIGHT
  ctx.lineWidth = accentWidth
  const a = accentOffset + accentWidth / 2
  const side = gs - a * 2
  for (let rr = 0; rr < t.h; rr++) {
    for (let cc = 0; cc < t.w; cc++) {
      ctx.strokeRect(left + cc * gs + a, top + rr * gs + a, side, side)
    }
  }
}
