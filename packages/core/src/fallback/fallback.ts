import { FallbackError, OperationAbortedError } from '../errors/blossam-error.js';

/**
 * Configuration options for {@link Fallback}.
 */
export interface FallbackOptions<T> {
  /** Logical name identifying this fallback policy. */
  readonly name?: string;
  /** Async or sync handler invoked to produce a substitute value when `fn` throws. */
  readonly handler: (error: unknown) => Promise<T> | T;
  /** Optional predicate determining whether the thrown error should trigger the fallback. */
  readonly shouldFallback?: (error: unknown) => boolean;
}

/**
 * Fallback policy that returns a substitute value when an operation fails.
 */
export class Fallback<T> {
  /** Logical name of this fallback policy. */
  public readonly name: string;
  private readonly handler: (error: unknown) => Promise<T> | T;
  private readonly shouldFallback: (error: unknown) => boolean;

  /**
   * Creates a new {@link Fallback} instance.
   *
   * @param options - Fallback handler and optional predicate configuration.
   */
  constructor(options: FallbackOptions<T>) {
    this.name = options.name ?? 'fallback';
    this.handler = options.handler;
    this.shouldFallback = options.shouldFallback ?? (() => true);
  }

  /**
   * Executes `fn` and invokes the fallback handler if it fails and matches `shouldFallback`.
   *
   * @param fn - Primary operation to execute.
   * @returns The primary result, or the fallback result on handled failure.
   */
  public async execute(fn: () => Promise<T> | T, signal?: AbortSignal): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (signal?.aborted) throw new OperationAbortedError(this.name, signal.reason);
      if (!this.shouldFallback(error)) {
        throw error;
      }

      let onAbort: (() => void) | undefined;
      try {
        if (!signal) return await this.handler(error);
        if (signal.aborted) throw new OperationAbortedError(this.name, signal.reason);
        const aborted = new Promise<never>((_, reject) => {
          onAbort = () => reject(new OperationAbortedError(this.name, signal.reason));
          signal.addEventListener('abort', onAbort, { once: true });
        });
        // Abort stops waiting; a handler that has started cannot be forcibly stopped.
        return await Promise.race([this.handler(error), aborted]);
      } catch (fallbackError) {
        if (signal?.aborted) throw new OperationAbortedError(this.name, signal.reason);
        throw new FallbackError('Fallback handler failed', this.name, fallbackError);
      } finally {
        if (onAbort) signal?.removeEventListener('abort', onAbort);
      }
    }
  }
}
