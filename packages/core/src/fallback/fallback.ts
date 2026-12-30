import { FallbackError } from '../errors/blossam-error.js';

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
  public async execute(fn: () => Promise<T> | T): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (!this.shouldFallback(error)) {
        throw error;
      }

      try {
        return await this.handler(error);
      } catch (fallbackError) {
        throw new FallbackError('Fallback handler failed', this.name, fallbackError);
      }
    }
  }
}
