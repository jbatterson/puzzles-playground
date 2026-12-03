import type { ScurryPuzzleData } from './types'

declare module './puzzles' {
  const data: ScurryPuzzleData
  export default data
}

declare module './puzzles.js' {
  const data: ScurryPuzzleData
  export default data
}
