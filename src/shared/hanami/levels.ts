import {LEVELS} from './levels.gen.ts'

/** Levels per episode; each episode is one time of day (day, dusk, night, then again). */
export const EPISODE = 15
export const LEVEL_COUNT = LEVELS.length

/** A level: its own crown silhouette (rows of `X`/`.`), the seed that grows and scrambles it, par and difficulty. */
export type LevelSpec = {
  mask: readonly string[]
  seed: number
  par: number
  d: number
}

/** Level L (1-based) of the garden path, the same for everyone. */
export function level(L: number): LevelSpec | undefined {
  const l = Number.isInteger(L) ? LEVELS[L - 1] : undefined
  if (!l) return
  const [mask, seed, par, d] = l
  return {d, mask: mask.split('/'), par, seed}
}
