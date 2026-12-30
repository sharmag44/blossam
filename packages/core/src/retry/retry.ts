import { OperationAbortedError, RetryExhaustedError } from '../errors/blossam-error.js';
import { calculateBackoffDelay, type BackoffStrategy } from './backoff.js';
import { applyJitter, type JitterStrategy } from './jitter.js';

export interface RetryOptions {
  readonly name?: string;
  readonly maxAttempts?: number;
  readonly initialDelay?: number;
  readonly maxDelay?: number;
  readonly strategy?: BackoffStrategy;
  readonly jitter?: JitterStrategy;
  readonly maxRetryBudget?: number;
  readonly respectRetryAfter?: boolean;
  readonly shouldRetry?: (error: unknown, attempt: number) => boolean;
}

/**
 * Parses a Retry-After header value (seconds or HTTP-date) into milliseconds.
 */
export function parseRetryAfter(value: unknown, now = Date.now()): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value * 1000;
  }
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  const seconds = Number(trimmed);
  if (trimmed !== '' && Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - now);
  }
  return undefined;
}

function extractRetryAfter(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const headers = (error as { headers?: { get?: (k: string) => string | null } & Record<string, unknown> }).headers;
  if (!headers) return undefined;

  const raw =
    typeof headers.get === 'function'
      ? headers.get('retry-after')
      : headers['retry-after'] ?? headers['Retry-After'];
  return parseRetryAfter(raw);
}

export class Retry {
  public readonly name: string;
  private readonly maxAttempts: number;
  private readonly initialDelay: number;
  private readonly maxDelay: number;
  private readonly strategy: BackoffStrategy;
  private readonly jitter: JitterStrategy;
  private readonly maxRetryBudget: number | undefined;
  private readonly respectRetryAfter: boolean;
  private readonly shouldRetry: (error: unknown, attempt: number) => boolean;
  private usedBudget = 0;

  constructor(options: RetryOptions = {}) {
    this.name = options.name ?? 'retry';
    this.maxAttempts = options.maxAttempts ?? 3;
    this.initialDelay = options.initialDelay ?? 1000;
    this.maxDelay = options.maxDelay ?? 10_000;
    this.strategy = options.strategy ?? 'exponential';
    this.jitter = options.jitter ?? 'none';
    this.maxRetryBudget = options.maxRetryBudget;
    this.respectRetryAfter = options.respectRetryAfter ?? false;
    this.shouldRetry = options.shouldRetry ?? (() => true);
  }

  public resetBudget(): void {
    this.usedBudget = 0;
  }

  public async execute<T>(
    fn: (attempt: number) => Promise<T> | T,
    signal?: AbortSignal
  ): Promise<T> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      if (signal?.aborted) {
        throw new OperationAbortedError(this.name, signal.reason);
      }

      try {
        return await fn(attempt);
      } catch (error) {
        if (signal?.aborted) throw new OperationAbortedError(this.name, signal.reason);
        lastError = error;

        if (attempt >= this.maxAttempts || !this.shouldRetry(error, attempt)) {
          if (attempt >= this.maxAttempts) {
            throw new RetryExhaustedError(attempt, this.name, lastError);
          }
          throw error;
        }

        if (this.maxRetryBudget !== undefined && this.usedBudget >= this.maxRetryBudget) {
          throw new RetryExhaustedError(attempt, this.name, lastError);
        }

        this.usedBudget += 1;

        const retryAfterMs = this.respectRetryAfter ? extractRetryAfter(error) : undefined;
        const delay =
          retryAfterMs !== undefined
            ? Math.min(retryAfterMs, this.maxDelay)
            : applyJitter(
              calculateBackoffDelay(attempt, this.initialDelay, this.maxDelay, this.strategy),
              this.jitter
            );

        await sleep(delay, signal, this.name);
      }
    }

    throw new RetryExhaustedError(this.maxAttempts, this.name, lastError);
  }
}

function sleep(ms: number, signal: AbortSignal | undefined, policyName: string): Promise<void> {
  if (ms <= 0) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new OperationAbortedError(policyName, signal?.reason));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}
