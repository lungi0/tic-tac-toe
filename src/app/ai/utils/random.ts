/** A random element of a non-empty list. */
export function pickRandom<T>(items: readonly T[]): T {
  return items[randomInt(items.length)];
}

/** A random integer from 0 up to, but not including, maxExclusive. */
export function randomInt(maxExclusive: number): number {
  return Math.floor(Math.random() * maxExclusive);
}
