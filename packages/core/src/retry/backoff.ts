/**
 * Supported retry backoff strategies or a custom delay calculator function.
 */
export type BackoffStrategy =
  | 'fixed'
  | 'linear'
  | 'exponential'
  | 'fibonacci'
  | ((attempt: number, initialDelay: number) => number);

/**
 * Calculates the delay (ms) before the next retry attempt, clamped between `0` and `maxDelay`.
 *
 * @param attempt - 1-based attempt number that just failed.
 * @param initialDelay - Base delay in milliseconds.
 * @param maxDelay - Upper bound on the returned delay in milliseconds.
 * @param strategy - Built-in strategy name or custom calculator function.
 * @returns Delay duration in milliseconds.
 */
export function calculateBackoffDelay(
  attempt: number,
  initialDelay: number,
  maxDelay: number,
  strategy: BackoffStrategy
): number {
  let delay: number;

  if (typeof strategy === 'function') {
    delay = strategy(attempt, initialDelay);
  } else {
    switch (strategy) {
      case 'fixed':
        delay = initialDelay;
        break;
      case 'linear':
        delay = initialDelay * attempt;
        break;
      case 'exponential':
        delay = initialDelay * 2 ** (attempt - 1);
        break;
      case 'fibonacci':
        delay = initialDelay * fibonacci(attempt);
        break;
    }
  }

  return Math.min(Math.max(0, delay), maxDelay);
}

/**
 * Computes the `n`-th Fibonacci number iteratively (1, 1, 2, 3, 5, ...).
 */
function fibonacci(n: number): number {
  if (n <= 2) return 1;
  let a = 1;
  let b = 1;
  for (let i = 3; i <= n; i++) {
    const next = a + b;
    a = b;
    b = next;
  }
  return b;
}
