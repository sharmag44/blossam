import { TimeoutError } from '../errors/blossam-error.js';

/**
 * Configuration options for {@link Timeout}.
 */
export interface TimeoutOptions {
  /** Logical name identifying this timeout policy. */
  readonly name?: string;
  /** Maximum execution duration in milliseconds before aborting. */
  readonly duration: number;
}

/**
 * Deadline policy using cooperative `AbortSignal` cancellation.
 * Underlying operations must honor the provided signal to stop work on timeout.
 */
export class Timeout {
  /** Logical name of this timeout policy. */
  public readonly name: string;
  /** Timeout duration in milliseconds. */
  public readonly duration: number;

  /**
   * Creates a new {@link Timeout} instance.
   *
   * @param options - Timeout configuration.
   */
  constructor(options: TimeoutOptions) {
    this.name = options.name ?? 'timeout';
    this.duration = options.duration;
  }

  /**
   * Executes `fn` with a cooperative `AbortSignal` and rejects with {@link TimeoutError}
   * if it does not settle within `duration` milliseconds.
   *
   * @param fn - Operation receiving an `AbortSignal`.
   * @returns The resolved result of `fn`.
   */
  public async execute<T>(fn: (signal: AbortSignal) => Promise<T> | T): Promise<T> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new TimeoutError(this.duration, this.name);
        controller.abort(error);
        reject(error);
      }, this.duration);
    });

    try {
      return await Promise.race([Promise.resolve(fn(controller.signal)), timeoutPromise]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }
}
