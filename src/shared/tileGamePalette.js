/**
 * Sum Tiles & Productiles — tile colors by shape.
 * Colors are the tetromino piece colors from the bug games (Scuttlebug / Tumblebug), plus a red
 * (R) picked to match their pastel lightness and saturation:
 *   1x1 → I (blue), 1x2 → L (orange), 2x2 → R (red), 1x3 → T (purple).
 * Any other shape falls back to S (green). Edit the hex values here to retheme both games.
 */
export const TILE_GAME_INK = '#111'

/** Highlight squares inside each cell (same as the bug games). */
export const TILE_GAME_HIGHLIGHT = 'rgba(255, 255, 255, 0.42)'

/** Tile numbers: 90% white, for readability on the pastel fills. */
export const TILE_GAME_NUMBER = 'rgba(255, 255, 255, 0.9)'

export const TILE_GAME_PALETTE = {
  I: '#6bb6d9',
  L: '#e98a52',
  T: '#b67ac6',
  S: '#77ba74',
  R: '#e46b6b',
}

// Width,height (either orientation) → color key
const SHAPE_TO_PIECE = {
  '1,1': 'I',
  '1,2': 'L',
  '2,1': 'L',
  '2,2': 'R',
  '1,3': 'T',
  '3,1': 'T',
}

/** Canvas fill for a tile from its width/height. */
export function tileGameFillColor(t) {
  const piece = SHAPE_TO_PIECE[`${t.w},${t.h}`]
  return piece ? TILE_GAME_PALETTE[piece] : TILE_GAME_PALETTE.S
}
