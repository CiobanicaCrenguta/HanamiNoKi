import {BIT, neighbor, type Puzzle, turn} from './puzzle.ts'

/**
 * A human-style solver, used to measure difficulty and to prove a puzzle has a
 * solution. Port of analysis/puzzles.py. Each cell keeps a 16-bit set of the
 * masks it may still take.
 *  1. Local rules: arms can't point off the tree and must meet a neighbour's arm.
 *  2. What-if trials: assume one option, propagate; a contradiction removes it.
 *     A winning layout is always a tree (N cells, N-1 joined edges), so closed
 *     loops and finished islands cut off from the trunk are contradictions too.
 *  3. Search, only when 1 and 2 stall (that is "guessing" for a person).
 */
export type SolveStats = {
  /** Cells still undecided after the local rules alone. */
  openAfterLocal: number
  /** Options removed by what-if trials. */
  trialKills: number
  openAfterTrials: number
  /** True when a person would have to guess (search had to branch). */
  guessing: boolean
  /** Distinct winning layouts found (capped at `limit`). */
  solutions: number
  /** The winning layouts themselves, as tile masks per cell. */
  layouts: Uint8Array[]
}

const SOUTH = 2
const bitsOf = (set: number): number[] => {
  const out: number[] = []
  for (let m = 0; m < 16; m++) if (set & (1 << m)) out.push(m)
  return out
}
const single = (set: number): boolean => set !== 0 && (set & (set - 1)) === 0
const only = (set: number): number => 31 - Math.clz32(set)

class Contradiction extends Error {}

export function solve(p: Puzzle, limit: number = 50): SolveStats {
  const {cells, root} = p
  // neighbours per cell and direction, computed once
  const nb = new Int16Array(p.size * 4).fill(-1)
  for (const c of cells)
    for (let d = 0; d < 4; d++) nb[c * 4 + d] = neighbor(p, c, d)
  const start = new Uint16Array(p.size)
  for (const c of cells) {
    let m = p.mask[c] ?? 0
    for (let k = 0; k < 4; k++) {
      let ok = true
      for (let d = 0; d < 4 && ok; d++) {
        const arm = (m & (BIT[d] ?? 0)) !== 0
        if (c === root && d === SOUTH) ok = arm
        else if ((nb[c * 4 + d] ?? -1) < 0) ok = !arm
      }
      if (ok) start[c] = (start[c] ?? 0) | (1 << m)
      m = turn(m)
    }
  }

  const propagate = (dom: Uint16Array): void => {
    let changed = true
    while (changed) {
      changed = false
      for (const c of cells) {
        let keep = 0
        for (const m of bitsOf(dom[c] ?? 0)) {
          let good = true
          for (let d = 0; d < 4 && good; d++) {
            const t = nb[c * 4 + d] ?? -1
            if (t < 0) continue
            const want = (m & (BIT[d] ?? 0)) !== 0
            const opp = BIT[(d + 2) % 4] ?? 0
            let found = false
            for (const mt of bitsOf(dom[t] ?? 0))
              if (((mt & opp) !== 0) === want) {
                found = true
                break
              }
            good = found
          }
          if (good) keep |= 1 << m
        }
        if (!keep) throw new Contradiction()
        if (keep !== dom[c]) {
          dom[c] = keep
          changed = true
        }
      }
      treeCheck(dom)
    }
  }

  // fixed tiles must not close a loop or finish an island without the trunk
  const parent = new Int16Array(p.size)
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x] ?? x] ?? x
      x = parent[x] ?? x
    }
    return x
  }
  const treeCheck = (dom: Uint16Array): void => {
    for (const c of cells) parent[c] = c
    for (const c of cells) {
      if (!single(dom[c] ?? 0)) continue
      const m = only(dom[c] ?? 0)
      for (const d of [1, 2]) {
        const t = nb[c * 4 + d] ?? -1
        if (t < 0 || !(m & (BIT[d] ?? 0)) || !single(dom[t] ?? 0)) continue
        const a = find(c)
        const b = find(t)
        if (a === b) throw new Contradiction()
        parent[a] = b
      }
    }
    const open = new Uint8Array(p.size)
    const members = new Uint16Array(p.size)
    for (const c of cells) {
      const k = find(c)
      members[k] = (members[k] ?? 0) + 1
      if (!single(dom[c] ?? 0) || c === root) {
        open[k] = 1
        continue
      }
      const m = only(dom[c] ?? 0)
      for (let d = 0; d < 4; d++) {
        const t = nb[c * 4 + d] ?? -1
        if (m & (BIT[d] ?? 0) && t >= 0 && !single(dom[t] ?? 0)) open[k] = 1
      }
    }
    for (const c of cells) {
      const k = find(c)
      if (k === c && !open[k] && members[k] !== cells.length)
        throw new Contradiction()
    }
  }

  const undecided = (dom: Uint16Array): number => {
    let k = 0
    for (const c of cells) if (!single(dom[c] ?? 0)) k++
    return k
  }

  const dom = start.slice()
  propagate(dom)
  const openAfterLocal = undecided(dom)

  let trialKills = 0
  let progress = true
  while (progress && undecided(dom)) {
    progress = false
    for (const c of cells) {
      if (single(dom[c] ?? 0)) continue
      for (const m of bitsOf(dom[c] ?? 0)) {
        const d2 = dom.slice()
        d2[c] = 1 << m
        try {
          propagate(d2)
        } catch (e) {
          if (!(e instanceof Contradiction)) throw e
          dom[c] = (dom[c] ?? 0) & ~(1 << m)
          trialKills++
          progress = true
          propagate(dom)
        }
      }
    }
  }
  const openAfterTrials = undecided(dom)

  const layouts: Uint8Array[] = []
  let nodes = 0
  const search = (d: Uint16Array): void => {
    nodes++
    if (layouts.length >= limit || nodes > 50_000) return
    let pick = -1
    let best = 99
    for (const c of cells) {
      const k = bitsOf(d[c] ?? 0).length
      if (k > 1 && k < best) {
        best = k
        pick = c
      }
    }
    if (pick < 0) {
      const lay = new Uint8Array(p.size)
      for (const c of cells) lay[c] = only(d[c] ?? 0)
      layouts.push(lay)
      return
    }
    for (const m of bitsOf(d[pick] ?? 0)) {
      const d2 = d.slice()
      d2[pick] = 1 << m
      try {
        propagate(d2)
        search(d2)
      } catch (e) {
        if (!(e instanceof Contradiction)) throw e
      }
      if (layouts.length >= limit) return
    }
  }
  search(dom)
  return {
    guessing: nodes > 1,
    layouts,
    openAfterLocal,
    openAfterTrials,
    solutions: layouts.length,
    trialKills,
  }
}
