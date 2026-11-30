import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {analyze, points, stars, tierOf} from './difficulty.ts'
import {
  type Game,
  isSolved,
  isSolvedMasks,
  type Mode,
  makeGame,
  replay,
  turnBy,
} from './puzzle.ts'
import {rng} from './rng.ts'
import {SHAPE_NAMES, SHAPES, type ShapeName} from './shapes.ts'
import {solve} from './solver.ts'

type BrowserFixture = {
  shape: ShapeName
  seed: number
  mode: Mode
  cells: number[]
  mask: number[]
  rot: number[]
  par: number
}
const browser: BrowserFixture[] = JSON.parse(
  readFileSync(new URL('test/browser-fixtures.json', import.meta.url), 'utf8'),
)

test('rng is deterministic and in [0, 1)', () => {
  const a = rng(20261129)
  const b = rng(20261129)
  for (let i = 0; i < 1000; i++) {
    const x = a()
    assert.equal(x, b())
    assert.ok(x >= 0 && x < 1)
  }
})

test('trees are bit-identical to the browser game (80 recorded trees)', () => {
  for (const f of browser) {
    const g = makeGame(SHAPES[f.shape], f.seed, f.mode)
    const id = `${f.shape}/${f.seed}/${f.mode}`
    assert.deepEqual(g.puzzle.cells, f.cells, `${id} cells`)
    assert.deepEqual([...g.puzzle.mask], f.mask, `${id} masks`)
    assert.deepEqual([...g.start], f.rot, `${id} scramble`)
    assert.equal(g.par, f.par, `${id} par`)
  }
})

type PyFixture = {
  shape: ShapeName
  seed: number
  open_after_local: number
  trial_kills: number
  search_nodes: number
  solutions: number
  D: number
}
test('solver agrees with the analysis study (analysis/puzzles.py)', () => {
  const py: PyFixture[] = JSON.parse(
    readFileSync(new URL('test/python-fixtures.json', import.meta.url), 'utf8'),
  )
  for (const f of py) {
    const g = makeGame(SHAPES[f.shape], f.seed, 'zen')
    const s = solve(g.puzzle, 2)
    const id = `${f.shape}/${f.seed}`
    assert.equal(s.openAfterLocal, f.open_after_local, `${id} open`)
    assert.equal(s.trialKills, f.trial_kills, `${id} kills`)
    assert.equal(s.guessing, f.search_nodes > 1, `${id} guessing`)
    assert.equal(
      Math.min(s.solutions, 2),
      Math.min(f.solutions, 2),
      `${id} sols`,
    )
  }
})

const sample = (n: number, seed: number): [ShapeName, number][] => {
  const r = rng(seed)
  return Array.from({length: n}, (_, i) => [
    SHAPE_NAMES[i % SHAPE_NAMES.length] ?? 'crown',
    Math.floor(r() * 2 ** 32),
  ])
}

test('every tree is solvable, starts unsolved, and par is the true minimum (2,000 trees)', () => {
  for (const [shape, seed] of sample(2000, 1)) {
    for (const mode of ['zen', 'daily'] as const) {
      const g = makeGame(SHAPES[shape], seed, mode)
      const id = `${shape}/${seed}/${mode}`
      assert.equal(isSolved(g.puzzle, g.start), false, `${id} starts solved`)
      const a = analyze(g)
      assert.ok(a.solutions >= 1, `${id} has no solution`)
      assert.ok(a.par >= 1 && a.par <= g.par, `${id} par ${a.par} vs ${g.par}`)
      assert.ok(isSolvedMasks(g.puzzle, g.puzzle.mask), `${id} grown tree wins`)
    }
  }
})

/** Taps that turn the start into a given layout. */
function tapsFor(g: Game, layout: Uint8Array): number[] {
  const taps: number[] = []
  for (const c of g.puzzle.cells) {
    let k = 0
    while (turnBy(g.puzzle.mask[c] ?? 0, (g.start[c] ?? 0) + k) !== layout[c])
      k++
    for (let i = 0; i < k; i++) taps.push(c)
  }
  return taps
}

test('replay accepts any winning layout, not only the grown one', () => {
  let checked = 0
  for (const [shape, seed] of sample(400, 2)) {
    const g = makeGame(SHAPES[shape], seed, 'zen')
    const s = solve(g.puzzle)
    if (s.solutions < 2) continue
    for (const lay of s.layouts) {
      const taps = tapsFor(g, lay)
      // the last tap must be the winning one: drop taps that don't change anything
      const r = replay(g, taps)
      if (!r.ok) {
        // an earlier prefix may already win (another layout on the way): that is fine too
        assert.equal(r.reason, 'taps after the win')
        continue
      }
      checked++
    }
  }
  assert.ok(checked > 20, `only ${checked} alternate layouts checked`)
})

test('replay rejects taps outside the tree, taps after the win, and unfinished trees', () => {
  const g = makeGame(SHAPES.crown, 7, 'zen')
  const win = tapsFor(g, g.puzzle.mask)
  assert.deepEqual(replay(g, win), {moves: win.length, ok: true})
  assert.equal(replay(g, [...win, win[0] ?? 0]).reason, 'taps after the win')
  assert.equal(replay(g, [0]).reason, 'tap outside the tree') // cell 0 is a corner gap in crown
  assert.equal(replay(g, [-1]).reason, 'tap outside the tree')
  assert.equal(replay(g, [1.5]).reason, 'tap outside the tree')
  assert.equal(replay(g, win.slice(0, -1)).reason, 'not solved')
})

test('points, stars and tiers', () => {
  assert.equal(tierOf(7), 'Sprout')
  assert.equal(tierOf(20), 'Sapling')
  assert.equal(tierOf(40), 'Grand tree')
  assert.equal(tierOf(70), 'Storm')
  assert.equal(points(20, 10, 10, false), 300)
  assert.equal(points(20, 12, 10, false), 240)
  assert.equal(points(20, 30, 10, false), 200)
  assert.equal(points(20, 10, 10, true), 600)
  assert.deepEqual([stars(10, 10), stars(13, 10), stars(14, 10)], [3, 2, 1])
})
