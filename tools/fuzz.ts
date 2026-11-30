// Stress test: N random trees (default 100,000) across all shapes and both modes.
// Every tree must have a solution and must not start solved. Prints difficulty
// spread and timing, the server's budget for issuing a tree.
//   node --experimental-strip-types tools/fuzz.ts [N]
import {analyze} from '../src/shared/hanami/difficulty.ts'
import {isSolved, makeGame} from '../src/shared/hanami/puzzle.ts'
import {randomSeed} from '../src/shared/hanami/rng.ts'
import {SHAPE_NAMES, SHAPES} from '../src/shared/hanami/shapes.ts'

const total = Number(process.argv[2] ?? 100_000)
let unsolvable = 0
let startSolved = 0
let shorterPar = 0
let multi = 0
let slowest = 0
const tiers: {[k: string]: number} = {}
const t0 = performance.now()
for (let i = 0; i < total; i++) {
  const shape = SHAPE_NAMES[i % SHAPE_NAMES.length] ?? 'crown'
  const g = makeGame(SHAPES[shape], randomSeed(), i % 2 ? 'daily' : 'zen')
  if (isSolved(g.puzzle, g.start)) startSolved++
  const t = performance.now()
  try {
    const a = analyze(g)
    if (a.par < g.par) shorterPar++
    if (a.solutions > 1) multi++
    tiers[a.tier] = (tiers[a.tier] ?? 0) + 1
  } catch {
    unsolvable++
  }
  slowest = Math.max(slowest, performance.now() - t)
}
const ms = performance.now() - t0
console.log(
  JSON.stringify(
    {
      msPerTree: +(ms / total).toFixed(3),
      multipleSolutions: multi,
      parLoweredBySolver: shorterPar,
      slowestMs: +slowest.toFixed(1),
      startSolved,
      tiers,
      trees: total,
      unsolvable,
    },
    null,
    1,
  ),
)
if (unsolvable || startSolved) process.exit(1)
