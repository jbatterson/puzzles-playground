import type { HoneycombsPuzzleData } from './types'

declare module './puzzles' {
  const data: HoneycombsPuzzleData
  export default data
}

declare module './puzzles.js' {
  const data: HoneycombsPuzzleData
  export default data
}
