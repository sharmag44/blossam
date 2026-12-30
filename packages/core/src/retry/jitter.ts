/**
 * Supported jitter strategies applied to retry backoff delays to prevent thundering herds.
 */
export type JitterStrategy = 'none' | 'full' | 'equal';

/**
 * Applies jitter to a calculated retry delay.
 *
 * @param delay - Raw backoff delay in milliseconds.
 * @param strategy - Jitter algorithm (`'none'`, `'full'`, or `'equal'`).
 * @param random - Optional random number generator returning `[0, 1)`.
 * @returns Jittered delay in milliseconds.
 */
export function applyJitter(delay: number, strategy: JitterStrategy, random = Math.random): number {
  switch (strategy) {
    case 'none':
      return delay;
    case 'full':
      return Math.floor(random() * delay);
    case 'equal': {
      const half = delay / 2;
      return Math.floor(half + random() * half);
    }
  }
}
