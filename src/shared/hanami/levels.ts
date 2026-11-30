import {LEVELS} from './levels.gen.ts'
import type {ShapeName} from './shapes.ts'

/** Levels per episode; each episode is one time of day (day, dusk, night, then again). */
export const EPISODE = 15
export const LEVEL_COUNT = LEVELS.length

export type LevelSpec = {shape: ShapeName; seed: number; par: number; d: number}

/** Level L (1-based) of the garden path, the same for everyone. */
export function level(L: number): LevelSpec | undefined {
  const l = Number.isInteger(L) ? LEVELS[L - 1] : undefined
  if (!l) return
  const [shape, seed, par, d] = l
  return {d, par, seed, shape}
}
