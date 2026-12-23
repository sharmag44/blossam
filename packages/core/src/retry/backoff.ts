export type BackoffStrategy =
  | 'fixed'
  | 'linear'
  | 'exponential'
  | 'fibonacci'
  | ((attempt: number, initialDelay: number) => number);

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
