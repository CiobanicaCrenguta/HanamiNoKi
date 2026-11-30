/** A seeded random source returning floats in [0, 1). */
export type Rng = () => number

/**
 * mulberry32, bit-identical to the prototype's `rng()`. The same seed must give
 * the same tree on the client and the server, so never change this function.
 */
export function rng(seed: number): Rng {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A fresh 32-bit seed from the platform's secure random source (server side). */
export function randomSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0] ?? 0
}
