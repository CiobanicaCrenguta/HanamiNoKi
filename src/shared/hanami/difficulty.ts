import {type Game, tapsTo} from './puzzle.ts'
import {type SolveStats, solve} from './solver.ts'

export type Tier = 'Sprout' | 'Sapling' | 'Grand tree' | 'Storm'

/**
 * Difficulty D, calibrated on 15,000 trees (IMPLEMENTATION.md): size, plus the
 * cells that need more than local logic, the what-if eliminations, a jump when
 * a person would have to guess, and crosses (the most ambiguous tile).
 */
export function difficulty(g: Game, s: SolveStats): number {
  let crosses = 0
  for (const c of g.puzzle.cells) if (g.puzzle.mask[c] === 15) crosses++
  return (
    g.puzzle.cells.length +
    3 * s.openAfterLocal +
    2 * s.trialKills +
    (s.guessing ? 8 : 0) +
    1.5 * crosses
  )
}

export const tierOf = (d: number): Tier =>
  d < 14 ? 'Sprout' : d < 30 ? 'Sapling' : d < 55 ? 'Grand tree' : 'Storm'

export type Analysis = {
  d: number
  tier: Tier
  /** The fewest taps that win, over every winning layout (≤ the prototype's par). */
  par: number
  solutions: number
  guessing: boolean
}

export function analyze(g: Game): Analysis {
  const s = solve(g.puzzle)
  if (!s.solutions) throw Error('unsolvable tree') // impossible by construction; tests prove it
  let par = g.par
  for (const lay of s.layouts)
    par = Math.min(par, tapsTo(g.puzzle, g.start, lay))
  const d = difficulty(g, s)
  return {d, guessing: s.guessing, par, solutions: s.solutions, tier: tierOf(d)}
}

/**
 * Points for a solved tree: 10 × D, half again at or under par, a fifth again
 * within 1.3 × par; today's tree counts double. Rounded to 5.
 */
export function points(
  d: number,
  moves: number,
  par: number,
  daily: boolean,
): number {
  const eff = moves <= par ? 1.5 : moves <= par * 1.3 ? 1.2 : 1
  return Math.round((10 * d * eff * (daily ? 2 : 1)) / 5) * 5
}

/** Stars for a level: 3 at or under par, 2 within 1.3 × par, 1 for any win. */
export const stars = (moves: number, par: number): 1 | 2 | 3 =>
  moves <= par ? 3 : moves <= par * 1.3 ? 2 : 1
