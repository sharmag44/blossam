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
  readonly shouldRetry?: (error: unknown, attempt: number) => boolean;
}

export class Retry {
  public readonly name: string;
  private readonly maxAttempts: number;
  private readonly initialDelay: number;
  private readonly maxDelay: number;
  private readonly strategy: BackoffStrategy;
  private readonly jitter: JitterStrategy;
  private readonly shouldRetry: (error: unknown, attempt: number) => boolean;

  constructor(options: RetryOptions = {}) {
    this.name = options.name ?? 'retry';
    this.maxAttempts = options.maxAttempts ?? 3;
    this.initialDelay = options.initialDelay ?? 1000;
    this.maxDelay = options.maxDelay ?? 10_000;
    this.strategy = options.strategy ?? 'exponential';
    this.jitter = options.jitter ?? 'none';
    this.shouldRetry = options.shouldRetry ?? (() => true);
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
        lastError = error;

        if (attempt >= this.maxAttempts || !this.shouldRetry(error, attempt)) {
          if (attempt >= this.maxAttempts) {
            throw new RetryExhaustedError(attempt, this.name, lastError);
          }
          throw error;
        }

        const rawDelay = calculateBackoffDelay(
          attempt,
          this.initialDelay,
          this.maxDelay,
          this.strategy
        );
        const delay = applyJitter(rawDelay, this.jitter);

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
