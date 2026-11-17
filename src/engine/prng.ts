export type RngFn = () => number;

/**
 * Deterministic Mulberry32 PRNG so shared room seeds yield identical passive drafts.
 */
export function createRng(seed: number): RngFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Derive a deterministic sub-seed from base room seed + salt (e.g. draft level).
 */
export function deriveSeed(baseSeed: number, salt: number): number {
  let h = (baseSeed ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export function pickRandomSample<T>(items: readonly T[], count: number, rng: RngFn): T[] {
  const pool = [...items];
  const target = Math.min(count, pool.length);
  for (let i = 0; i < target; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, target);
}
