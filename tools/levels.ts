// Builds the garden path: 150 levels, the same for everyone, chosen once.
//   node --experimental-strip-types tools/levels.ts && npm run format
// Writes src/shared/hanami/levels.gen.ts (server + game) and the design preview's levels.js.
//
// Every level has its own silhouette. A seeded generator draws crowns row by row from a width profile:
// round, leaning, ring (with a hole), two lobes, heart, cypress, umbrella, pagoda, weeping, cloud. Each level
// tries a few hundred (silhouette, seed) pairs, measures each with the human-style solver, and keeps
// the one closest to the target difficulty on a sawtooth curve. A silhouette never repeats within
// 30 levels, and the same kind of crown is not used twice in a row.
import {writeFileSync} from 'node:fs'
import {analyze} from '../src/shared/hanami/difficulty.ts'
import {makeGame} from '../src/shared/hanami/puzzle.ts'
import {type Rng, rng} from '../src/shared/hanami/rng.ts'

const COUNT = 150
const TRIES = 360

/** Target D for level L: harder than the first draft (about +30% by level 30), every 5th level is a hard tree, then a breather. */
export function target(L: number): number {
  const base = Math.min(80, 8 + 0.7 * L)
  if (L % 5 === 0) return base * 1.3
  if (L % 5 === 1 && L > 1) return base * 0.82
  return base
}

type Kind =
  | 'round'
  | 'lean'
  | 'ring'
  | 'twin'
  | 'heart'
  | 'cypress'
  | 'umbrella'
  | 'pagoda'
  | 'weeping'
  | 'cloud'
const KINDS: Kind[] = [
  'round',
  'lean',
  'ring',
  'twin',
  'heart',
  'cypress',
  'umbrella',
  'pagoda',
  'weeping',
  'cloud',
]

/**
 * A crown silhouette w×h, the trunk entering the middle of the bottom row, or undefined if it came out wrong.
 * Each kind is a width profile up the crown (row extents around a centre line), with a little noise on the edges.
 */
function silhouette(R: Rng, kind: Kind, cells: number): string[] | undefined {
  const narrow = kind === 'cypress'
  const flat = kind === 'umbrella'
  let w = narrow
    ? cells > 16
      ? 5
      : 3
    : flat
      ? 7
      : cells < 12
        ? 3 + 2 * Math.round(R())
        : cells < 22
          ? 5 + 2 * Math.round(R() * 0.6)
          : 7
  if (
    kind === 'twin' ||
    kind === 'heart' ||
    kind === 'weeping' ||
    kind === 'ring'
  )
    w = Math.max(w, 5)
  const trunk =
    flat || kind === 'weeping' ? (R() < 0.6 ? 2 : 1) : R() < 0.3 ? 2 : 1
  let crownH = Math.round(cells / (w * (narrow ? 0.85 : 0.7)))
  crownH = Math.max(narrow ? 4 : 2, Math.min(7 - trunk, crownH))
  if (flat) crownH = Math.max(2, Math.min(3, crownH))
  const h = crownH + trunk
  const mid = w >> 1
  const g = new Uint8Array(h * w) // row-major, 1 = branch cell
  const lean = kind === 'lean' ? (R() < 0.5 ? -1 : 1) : 0
  const jitter = (): number => (R() < 0.3 ? (R() < 0.5 ? -1 : 1) : 0)
  for (let r = crownH - 1; r >= 0; r--) {
    const t = crownH === 1 ? 1 : (crownH - 1 - r) / (crownH - 1) // 0 at the bottom of the crown, 1 at the top
    let half: number
    switch (kind) {
      case 'cypress':
        half = t > 0.8 ? 0 : (w - 1) / 2 - (t > 0.5 ? 1 : 0)
        break
      case 'umbrella':
        half = t < 0.34 && crownH > 2 ? mid - 1 : mid
        break
      case 'pagoda':
        half =
          (crownH - 1 - r) % 2 === 1
            ? 0
            : Math.max(0, Math.round(mid * (1 - t * 0.7)))
        break
      case 'weeping':
        half = t < 0.4 ? Math.max(1, mid - 2) : mid
        break
      case 'heart':
        half = Math.round(mid * Math.min(1, 0.35 + t * 1.2))
        break
      default:
        half = Math.round(mid * Math.sin(Math.PI * (0.22 + 0.7 * t)) ** 0.7)
    }
    const c = mid + lean * Math.round(t * (w / 3))
    let lo =
      c - half + (kind === 'pagoda' || kind === 'umbrella' ? 0 : jitter())
    let hi =
      c + half + (kind === 'pagoda' || kind === 'umbrella' ? 0 : jitter())
    lo = Math.max(0, Math.min(lo, c))
    hi = Math.min(w - 1, Math.max(hi, c))
    for (let q = lo; q <= hi; q++) g[r * w + q] = 1
  }
  // kind-specific touches
  if (kind === 'twin' || kind === 'heart') {
    // a notch splits the top into two lobes
    for (let r = 0; r < Math.min(2, crownH - 2); r++) g[r * w + mid] = 0
  }
  if (kind === 'weeping') {
    // the outer branches hang down beside the trunk
    const hang = 1 + Math.floor(R() * Math.min(3, h - 2))
    for (const q of [0, w - 1])
      for (let r = crownH - 1; r < Math.min(h - 1, crownH - 1 + hang); r++)
        g[r * w + q] = 1
  }
  if (kind === 'cloud') {
    // a bumpy top: each column gives up a random number of its top cells
    for (let q = 0; q < w; q++) {
      const drop = Math.floor(R() * 3)
      let k = 0
      for (let r = 0; r < crownH - 1 && k < drop; r++)
        if (g[r * w + q]) {
          g[r * w + q] = 0
          k++
        }
    }
  }
  // the trunk, and the cell it enters
  for (let r = crownH; r < h; r++) g[r * w + mid] = 1
  g[(crownH - 1) * w + mid] = 1
  // holes: always for a ring, sometimes elsewhere
  const holes =
    kind === 'ring'
      ? 1 + (R() < 0.45 ? 1 : 0)
      : kind === 'cypress' || kind === 'pagoda'
        ? 0
        : R() < 0.15
          ? 1
          : 0
  for (let k = 0; k < holes; k++) {
    const inner: [number, number][] = []
    for (let r = 1; r < crownH - 1; r++)
      for (let q = 1; q < w - 1; q++)
        if (
          g[r * w + q] &&
          g[(r - 1) * w + q] &&
          g[(r + 1) * w + q] &&
          g[r * w + (q - 1)] &&
          g[r * w + (q + 1)] &&
          !(q === mid && r === crownH - 2)
        )
          inner.push([r, q])
    const pick = inner[Math.floor(R() * inner.length)]
    if (pick) g[pick[0] * w + pick[1]] = 0
  }
  // keep only what is connected to the trunk
  const seen = new Uint8Array(h * w)
  const stack: [number, number][] = [[h - 1, mid]]
  seen[(h - 1) * w + mid] = 1
  while (stack.length) {
    const [r, q] = stack.pop() ?? [0, 0]
    for (const [dr, dq] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const a = r + dr
      const b = q + dq
      if (
        a >= 0 &&
        b >= 0 &&
        a < h &&
        b < w &&
        g[a * w + b] &&
        !seen[a * w + b]
      ) {
        seen[a * w + b] = 1
        stack.push([a, b])
      }
    }
  }
  let rows = Array.from({length: h}, (_, r) =>
    Array.from({length: w}, (_, q) => (seen[r * w + q] ? 'X' : '.')).join(''),
  )
  // trim empty rows on top and empty column pairs on both sides (the trunk stays in the middle)
  while (rows.length > 3 && !rows[0]?.includes('X')) rows = rows.slice(1)
  while (
    (rows[0]?.length ?? 0) > 3 &&
    rows.every(r => r[0] === '.' && r[r.length - 1] === '.')
  )
    rows = rows.map(r => r.slice(1, -1))
  const n = rows.join('').split('X').length - 1
  if (n < Math.max(5, cells * 0.55) || rows.length < 3) return
  return rows
}

type Level = {mask: string; seed: number; par: number; d: number; kind: Kind}
const out: Level[] = []
const t0 = performance.now()
for (let L = 1; L <= COUNT; L++) {
  const want = target(L)
  const R = rng(0x6a0e0000 + L * 7919)
  const recent = new Set(out.slice(-30).map(l => l.mask))
  const lastKinds = out.slice(-4).map(l => l.kind)
  let best: (Level & {score: number}) | undefined
  for (let k = 0; k < TRIES; k++) {
    let kind = KINDS[Math.floor(R() * KINDS.length)] ?? 'round'
    if (L <= 2) kind = 'round'
    // D is roughly the cell count plus the logic on top; ask for a crown of about that many cells
    const cells = Math.max(6, Math.min(46, want * (0.5 + R() * 0.4)))
    const rows = silhouette(R, kind, cells)
    if (!rows) continue
    const mask = rows.join('/')
    const seed = Math.floor(R() * 4294967296) >>> 0
    const a = analyze(makeGame(rows, seed, 'zen'))
    let score = Math.abs(a.d - want)
    if (recent.has(mask)) score += 40
    if (lastKinds.at(-1) === kind) score += 15
    else if (lastKinds.includes(kind)) score += 3
    // no guessing before level 12, no Storm before level 25
    if (a.guessing && L < 12) score += 50
    if (a.tier === 'Storm' && L < 25) score += 50
    if (!best || score < best.score)
      best = {d: a.d, kind, mask, par: a.par, score, seed}
  }
  if (!best) throw Error(`no tree for level ${L}`)
  out.push({
    d: best.d,
    kind: best.kind,
    mask: best.mask,
    par: best.par,
    seed: best.seed,
  })
}
const ms = performance.now() - t0

writeFileSync(
  new URL('../src/shared/hanami/levels.gen.ts', import.meta.url),
  `// Generated by tools/levels.ts; do not edit. [silhouette rows joined by '/', seed, par, D] for levels 1-${COUNT}.
export const LEVELS: readonly (readonly [string, number, number, number])[] = [
${out.map(l => `  ['${l.mask}', ${l.seed}, ${l.par}, ${l.d}],`).join('\n')}
]
`,
)
writeFileSync(
  '/home/claude/hanami/design/levels.js',
  `// Generated by tools/levels.ts: the garden path for the design preview. [silhouette, seed, par, D]\nglobalThis.__hanamiLevels=${JSON.stringify(out.map(l => [l.mask, l.seed, l.par, l.d]))};\n`,
)
const kinds: {[k: string]: number} = {}
for (const l of out) kinds[l.kind] = (kinds[l.kind] ?? 0) + 1
for (let L = 1; L <= COUNT; L += L < 20 ? 1 : 10) {
  const l = out[L - 1]
  if (l)
    console.log(
      `L${String(L).padStart(3)} ${l.kind.padEnd(6)} ${String(l.mask.split('X').length - 1).padStart(2)} cells D ${String(l.d).padStart(5)} (target ${target(L).toFixed(1)}) par ${l.par}  ${l.mask}`,
    )
}
console.log(
  'kinds',
  kinds,
  'distinct silhouettes',
  new Set(out.map(l => l.mask)).size,
)
console.log(`${COUNT} levels in ${(ms / 1000).toFixed(1)} s`)
