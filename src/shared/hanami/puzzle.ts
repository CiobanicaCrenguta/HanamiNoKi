import {type Rng, rng} from './rng.ts'

/** Direction bits: north, east, south, west. A tile is a 4-bit mask of its arms. */
export const BIT = [1, 2, 4, 8] as const
const DR = [-1, 0, 1, 0] as const
const DC = [0, 1, 0, -1] as const
const SOUTH = 2

export type Mode = 'daily' | 'zen'

/** A solved tree on a grid. `mask[c]` is the solved tile at cell `c`. */
export type Puzzle = {
  rows: number
  n: number
  /** rows × n */
  size: number
  has: Uint8Array
  /** Branch cells in growth order, the root first. */
  cells: number[]
  mask: Uint8Array
  root: number
}

const popcount = (m: number): number =>
  (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1)

/** Rotate a tile a quarter turn clockwise. */
export const turn = (m: number): number => ((m << 1) | (m >> 3)) & 15

/** Rotate `m` by `k` quarter turns. */
export function turnBy(m: number, k: number): number {
  for (let i = 0; i < (k & 3); i++) m = turn(m)
  return m
}

/** The neighbouring branch cell of `c` in direction `d`, or -1. */
export function neighbor(p: Puzzle, c: number, d: number): number {
  const r = Math.floor(c / p.n) + (DR[d] ?? 0)
  const q = (c % p.n) + (DC[d] ?? 0)
  if (r < 0 || q < 0 || r >= p.rows || q >= p.n || !p.has[r * p.n + q])
    return -1
  return r * p.n + q
}

/**
 * Grow a random spanning tree inside `shape` from the trunk (weighted Prim,
 * upward growth preferred). Bit-identical to the prototype's `generate()`.
 * Returns the random source too: scrambling continues from the same stream.
 */
export function generate(
  shape: readonly string[],
  seed: number,
): {puzzle: Puzzle; rand: Rng} {
  const rand = rng(seed)
  const rows = shape.length
  const n = shape[0]?.length ?? 0
  const size = rows * n
  const has = new Uint8Array(size)
  for (let r = 0; r < rows; r++)
    for (let q = 0; q < n; q++) if (shape[r]?.[q] === 'X') has[r * n + q] = 1
  let total = 0
  for (const h of has) total += h
  const mask = new Uint8Array(size)
  const inTree = new Uint8Array(size)
  const root = (rows - 1) * n + (n >> 1)
  const puzzle: Puzzle = {rows, n, size, has, cells: [root], mask, root}
  inTree[root] = 1
  const weight = [1, 0.8, 0.25, 0.8]
  const front: [from: number, to: number, dir: number][] = []
  const push = (c: number): void => {
    for (let d = 0; d < 4; d++) {
      const t = neighbor(puzzle, c, d)
      if (t >= 0 && !inTree[t]) front.push([c, t, d])
    }
  }
  push(root)
  while (puzzle.cells.length < total) {
    let sum = 0
    for (const f of front) sum += weight[f[2]] ?? 0
    let x = rand() * sum
    let i = 0
    for (; i < front.length - 1; i++) {
      x -= weight[front[i]?.[2] ?? 0] ?? 0
      if (x <= 0) break
    }
    const [a, b, d] = front.splice(i, 1)[0] ?? [0, 0, 0]
    if (inTree[b]) continue
    // never close a cross while another branch could still reach this cell
    if (
      (((mask[a] ?? 0) | (BIT[d] ?? 0)) & 15) === 15 &&
      front.some(f => f[1] === b && f[0] !== a)
    )
      continue
    inTree[b] = 1
    mask[a] = (mask[a] ?? 0) | (BIT[d] ?? 0)
    mask[b] = (mask[b] ?? 0) | (BIT[(d + 2) % 4] ?? 0)
    puzzle.cells.push(b)
    push(b)
  }
  mask[root] = (mask[root] ?? 0) | BIT[SOUTH]
  return {puzzle, rand}
}

/** Current tile masks for a rotation state. */
export function orient(p: Puzzle, rot: Uint8Array): Uint8Array {
  const cur = new Uint8Array(p.size)
  for (const c of p.cells) cur[c] = turnBy(p.mask[c] ?? 0, rot[c] ?? 0)
  return cur
}

/**
 * The game's win rule, ported from the prototype's `update()` + `ends()`:
 * every branch cell is reached from the trunk and no arm points at nothing.
 * Any layout that satisfies it wins, not only the one the tree was grown from.
 */
export function isSolvedMasks(p: Puzzle, cur: Uint8Array): boolean {
  if (!((cur[p.root] ?? 0) & BIT[SOUTH])) return false
  const on = new Uint8Array(p.size)
  const queue = [p.root]
  on[p.root] = 1
  let reached = 1
  while (queue.length) {
    const c = queue.pop() ?? 0
    for (let d = 0; d < 4; d++) {
      if (!((cur[c] ?? 0) & (BIT[d] ?? 0))) continue
      const t = neighbor(p, c, d)
      if (t < 0 || on[t] || !((cur[t] ?? 0) & (BIT[(d + 2) % 4] ?? 0))) continue
      on[t] = 1
      reached++
      queue.push(t)
    }
  }
  if (reached !== p.cells.length) return false
  for (const c of p.cells)
    for (let d = 0; d < 4; d++) {
      if (!((cur[c] ?? 0) & (BIT[d] ?? 0))) continue
      if (c === p.root && d === SOUTH) continue
      const t = neighbor(p, c, d)
      if (t < 0 || !((cur[t] ?? 0) & (BIT[(d + 2) % 4] ?? 0))) return false
    }
  return true
}

export const isSolved = (p: Puzzle, rot: Uint8Array): boolean =>
  isSolvedMasks(p, orient(p, rot))

/**
 * Scramble the solved tree, continuing the generator's random stream exactly as
 * the prototype's `buildTree()` does. Straights always start crooked, and a
 * scramble that happens to be solved gets one tile turned.
 */
export function scramble(p: Puzzle, rand: Rng, mode: Mode): Uint8Array {
  const rot = new Uint8Array(p.size)
  for (let c = 0; c < p.size; c++) {
    if (!p.has[c]) continue
    // The client paints each arm with a little wobble from the same stream (8
    // draws per arm) before turning the tile. Skip those draws so server and
    // client get the same scramble from the same seed.
    for (let i = 8 * popcount(p.mask[c] ?? 0); i > 0; i--) rand()
    let r: number
    if (mode === 'daily') {
      const x = rand()
      r = x < 0.55 ? 3 : x < 0.78 ? 2 : x < 0.92 ? 1 : 0
    } else r = (rand() * 4) | 0
    const m = p.mask[c] ?? 0
    if (m === 5 || m === 10) r = r % 2 ? r : r + 1
    rot[c] = r % 4
  }
  if (isSolved(p, rot)) {
    const c = p.cells.find(i => p.mask[i] !== 15 && i !== p.root) ?? p.root
    rot[c] = ((rot[c] ?? 0) + 1) % 4
  }
  return rot
}

/** Taps needed at each cell to turn `start` into the target masks. */
export function tapsTo(p: Puzzle, rot: Uint8Array, target: Uint8Array): number {
  let sum = 0
  for (const c of p.cells) {
    let m = turnBy(p.mask[c] ?? 0, rot[c] ?? 0)
    let k = 0
    while (m !== target[c] && k < 4) {
      m = turn(m)
      k++
    }
    sum += k
  }
  return sum
}

/** A playable tree: the solved puzzle, its scrambled start and the prototype's par. */
export type Game = {puzzle: Puzzle; start: Uint8Array; par: number}

export function makeGame(
  shape: readonly string[],
  seed: number,
  mode: Mode,
): Game {
  const {puzzle, rand} = generate(shape, seed)
  const start = scramble(puzzle, rand, mode)
  return {puzzle, start, par: tapsTo(puzzle, start, puzzle.mask)}
}

/**
 * Replay a list of tapped cells from the start and report whether it wins.
 * The server trusts nothing else from the client: taps on non-branch cells or
 * after the win are rejected.
 */
export function replay(
  g: Game,
  taps: readonly number[],
): {ok: boolean; moves: number; reason?: string} {
  const rot = g.start.slice()
  for (let i = 0; i < taps.length; i++) {
    const c = taps[i] ?? -1
    if (!Number.isInteger(c) || c < 0 || c >= g.puzzle.size || !g.puzzle.has[c])
      return {ok: false, moves: i, reason: 'tap outside the tree'}
    rot[c] = ((rot[c] ?? 0) + 1) % 4
    if (isSolved(g.puzzle, rot))
      return i === taps.length - 1
        ? {ok: true, moves: taps.length}
        : {ok: false, moves: i + 1, reason: 'taps after the win'}
  }
  return {ok: false, moves: taps.length, reason: 'not solved'}
}
