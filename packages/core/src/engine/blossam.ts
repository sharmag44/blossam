import { Bulkhead, type BulkheadOptions } from '../bulkhead/bulkhead.js';
import {
  CircuitBreaker,
  type CircuitBreakerOptions,
} from '../circuit-breaker/circuit-breaker.js';
import { BlossamError, OperationAbortedError } from '../errors/blossam-error.js';
import { Fallback } from '../fallback/fallback.js';
import { Retry, type RetryOptions } from '../retry/retry.js';
import { Timeout, type TimeoutOptions } from '../timeout/timeout.js';

/**
 * Fallback value or handler invoked when an execution fails.
 */
export type FallbackHandler<T = unknown> = T | ((error: unknown) => Promise<T> | T);

/**
 * Per-call options accepted by {@link BlossamPolicy.execute}.
 */
export interface ExecuteOptions<T = unknown> {
  /** Overrides the policy-level fallback for this single execution. */
  readonly fallback?: FallbackHandler<T>;
  /** Signals in-flight attempts and cancels queued work and retry backoff. */
  readonly signal?: AbortSignal;
}

/**
 * Configuration for creating a composed {@link BlossamPolicy} via {@link Blossam.create}.
 * Supports both shorthand values (booleans/numbers) and detailed option objects.
 */
export interface BlossamConfig<TFallback = unknown> {
  /** Logical name identifying the protected dependency (e.g. `'payment-api'`). */
  readonly name: string;
  /** Enables a circuit breaker with defaults (`true`) or custom options. */
  readonly circuitBreaker?: boolean | Omit<CircuitBreakerOptions, 'name'>;
  /** Enables retry with defaults (`true`), max attempts (`number`), or custom options. */
  readonly retry?: number | boolean | Omit<RetryOptions, 'name'>;
  /** Timeout duration in milliseconds (`number`) or custom timeout options. */
  readonly timeout?: number | Omit<TimeoutOptions, 'name'>;
  /** Max concurrent calls (`number`) or custom bulkhead options. */
  readonly bulkhead?: number | Omit<BulkheadOptions, 'name'>;
  /** Default fallback value or async handler when execution fails. */
  readonly fallback?: FallbackHandler<TFallback>;
}

/**
 * Default retry predicate used by {@link BlossamPolicy}.
 * Skips {@link BlossamError} instances explicitly marked as non-retryable
 * (such as `CircuitOpenError`, `HalfOpenLimitError`, `BulkheadRejectedError`,
 * and `OperationAbortedError`) to prevent retry amplification.
 *
 * @param error - The error thrown by an execution attempt.
 * @returns `true` if the error should be retried; otherwise `false`.
 */
function defaultShouldRetry(error: unknown): boolean {
  if (error instanceof BlossamError) {
    return error.retryable;
  }
  return true;
}

/**
 * Normalizes a static fallback value or callback function into a {@link Fallback} policy instance.
 *
 * @param handler - Static value or function receiving the thrown error.
 * @param name - Policy name attached to fallback errors and metadata.
 * @returns A configured {@link Fallback} instance.
 */
function normalizeFallback<T>(handler: FallbackHandler<T>, name: string): Fallback<T> {
  return new Fallback<T>({
    name,
    handler:
      typeof handler === 'function'
        ? (handler as (error: unknown) => Promise<T> | T)
        : () => handler,
  });
}

/**
 * Composed resilience policy combining bulkhead, retry, circuit breaker,
 * timeout, and fallback around a single dependency.
 *
 * Default execution order (outermost to innermost):
 * `Fallback -> Bulkhead -> Retry -> CircuitBreaker -> Timeout -> Operation`.
 */
export class BlossamPolicy<TFallback = unknown> {
  /** Logical name of this policy (shared across all composed sub-policies). */
  public readonly name: string;
  private readonly breaker: CircuitBreaker | undefined;
  private readonly retry: Retry | undefined;
  private readonly timeout: Timeout | undefined;
  private readonly bulkhead: Bulkhead | undefined;
  private readonly fallback: Fallback<TFallback> | undefined;

  /**
   * Creates a new {@link BlossamPolicy} from the provided configuration.
   *
   * @param config - Policy configuration with shorthand or detailed sub-policy options.
   */
  constructor(config: BlossamConfig<TFallback>) {
    this.name = config.name;

    if (config.circuitBreaker === true) {
      this.breaker = new CircuitBreaker({
        name: config.name,
        failureRateThreshold: 50,
        minimumCalls: 10,
        slidingWindow: { type: 'time', duration: 60_000 },
        resetTimeout: 30_000,
        halfOpenMaxCalls: 3,
      });
    } else if (config.circuitBreaker && typeof config.circuitBreaker === 'object') {
      this.breaker = new CircuitBreaker({ name: config.name, ...config.circuitBreaker });
    }

    if (config.retry === true) {
      this.retry = new Retry({
        name: config.name,
        maxAttempts: 3,
        initialDelay: 200,
        strategy: 'exponential',
        jitter: 'full',
        shouldRetry: defaultShouldRetry,
      });
    } else if (typeof config.retry === 'number') {
      this.retry = new Retry({
        name: config.name,
        maxAttempts: config.retry,
        initialDelay: 200,
        strategy: 'exponential',
        jitter: 'full',
        shouldRetry: defaultShouldRetry,
      });
    } else if (config.retry && typeof config.retry === 'object') {
      this.retry = new Retry({
        name: config.name,
        shouldRetry: defaultShouldRetry,
        ...config.retry,
      });
    }

    if (config.timeout !== undefined) {
      this.timeout = new Timeout(
        typeof config.timeout === 'number'
          ? { name: config.name, duration: config.timeout }
          : { name: config.name, ...config.timeout }
      );
    }

    if (typeof config.bulkhead === 'number') {
      this.bulkhead = new Bulkhead({
        name: config.name,
        maxConcurrent: config.bulkhead,
        maxQueueSize: 50,
      });
    } else if (config.bulkhead && typeof config.bulkhead === 'object') {
      this.bulkhead = new Bulkhead({ name: config.name, ...config.bulkhead });
    }

    if (config.fallback !== undefined) {
      this.fallback = normalizeFallback(config.fallback, config.name);
    }
  }

  /**
   * Executes an operation through the composed resilience pipeline.
   *
   * @typeParam T - Resolved return type of the operation.
   * @param fn - Operation to protect; receives a cooperative `AbortSignal`.
   * @param options - Optional per-call overrides (e.g. a call-specific `fallback`).
   * @returns The operation result, or the fallback result if execution fails.
   */
  public async execute<T>(
    fn: (signal: AbortSignal) => Promise<T> | T,
    options?: ExecuteOptions<T>
  ): Promise<T> {
    const callerSignal = options?.signal;
    if (callerSignal?.aborted) throw new OperationAbortedError(this.name, callerSignal.reason);
    const runTimeout = (): Promise<T> => {
      if (callerSignal?.aborted) throw new OperationAbortedError(this.name, callerSignal.reason);
      if (this.timeout) {
        return this.timeout.execute((signal) => fn(callerSignal ? AbortSignal.any([callerSignal, signal]) : signal));
      }
      const fallbackController = new AbortController();
      return Promise.resolve(fn(callerSignal ?? fallbackController.signal));
    };

    const runBreaker = (): Promise<T> =>
      this.breaker ? this.breaker.execute(() => runTimeout(), callerSignal) : runTimeout();

    const runRetry = (): Promise<T> =>
      this.retry ? this.retry.execute(() => runBreaker(), callerSignal) : runBreaker();

    const runBulkhead = (): Promise<T> =>
      this.bulkhead ? this.bulkhead.execute(() => runRetry(), callerSignal) : runRetry();

    const activeFallback =
      options?.fallback !== undefined
        ? normalizeFallback(options.fallback, this.name)
        : (this.fallback as Fallback<T> | undefined);

    return activeFallback ? activeFallback.execute(runBulkhead, callerSignal) : runBulkhead();
  }

  /**
   * Convenience wrapper around the native `fetch` API.
   * Automatically forwards the cooperative `AbortSignal` and throws an error
   * for non-2xx HTTP responses so retry and circuit breaker policies can react.
   *
   * @param input - Request URL or `Request` object.
   * @param init - Optional `RequestInit` options.
   * @returns The resolved HTTP `Response` when `response.ok` is `true`.
   */
  public async fetch(
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> {
    const callerSignal = init?.signal === undefined
      ? (input instanceof Request ? input.signal : undefined)
      : (init.signal ?? undefined);
    return this.execute(async (signal) => {
      const response = await globalThis.fetch(input, { ...init, signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    }, callerSignal ? { signal: callerSignal } : undefined).catch((error) => {
      if (callerSignal?.aborted) throw callerSignal.reason;
      throw error;
    });
  }
}

/**
 * Fluent builder for constructing a {@link BlossamPolicy} step by step.
 */
export class BlossamBuilder {
  private readonly name: string;
  private circuitBreakerConfig: boolean | Omit<CircuitBreakerOptions, 'name'> | undefined;
  private retryConfig: number | boolean | Omit<RetryOptions, 'name'> | undefined;
  private timeoutConfig: number | Omit<TimeoutOptions, 'name'> | undefined;
  private bulkheadConfig: number | Omit<BulkheadOptions, 'name'> | undefined;
  private fallbackConfig: FallbackHandler | undefined;

  /**
   * Starts building a named resilience policy.
   *
   * @param name - Logical name identifying the protected dependency.
   */
  constructor(name: string) {
    this.name = name;
  }

  /**
   * Configures a circuit breaker using defaults (`true`) or detailed options.
   */
  public withCircuitBreaker(config: boolean | Omit<CircuitBreakerOptions, 'name'>): this {
    this.circuitBreakerConfig = config;
    return this;
  }

  /**
   * Configures retry behavior using defaults (`true`), max attempts (`number`), or detailed options.
   */
  public withRetry(config: number | boolean | Omit<RetryOptions, 'name'>): this {
    this.retryConfig = config;
    return this;
  }

  /**
   * Configures an execution timeout using milliseconds or detailed options.
   */
  public withTimeout(durationOrConfig: number | Omit<TimeoutOptions, 'name'>): this {
    this.timeoutConfig = durationOrConfig;
    return this;
  }

  /**
   * Configures bulkhead concurrency isolation using a max-concurrent number or detailed options.
   */
  public withBulkhead(maxConcurrentOrConfig: number | Omit<BulkheadOptions, 'name'>): this {
    this.bulkheadConfig = maxConcurrentOrConfig;
    return this;
  }

  /**
   * Configures a default fallback value or async handler when execution fails.
   */
  public withFallback<T>(handler: FallbackHandler<T>): this {
    this.fallbackConfig = handler;
    return this;
  }

  /**
   * Finalizes the configuration and returns a reusable {@link BlossamPolicy}.
   */
  public build(): BlossamPolicy {
    const config: BlossamConfig = {
      name: this.name,
      ...(this.circuitBreakerConfig !== undefined
        ? { circuitBreaker: this.circuitBreakerConfig }
        : {}),
      ...(this.retryConfig !== undefined ? { retry: this.retryConfig } : {}),
      ...(this.timeoutConfig !== undefined ? { timeout: this.timeoutConfig } : {}),
      ...(this.bulkheadConfig !== undefined ? { bulkhead: this.bulkheadConfig } : {}),
      ...(this.fallbackConfig !== undefined ? { fallback: this.fallbackConfig } : {}),
    };
    return new BlossamPolicy(config);
  }
}

/**
 * Primary factory entry point for creating composed Blossam policies.
 */
export const Blossam = {
  /**
   * Creates a {@link BlossamPolicy} from a configuration object.
   *
   * @param config - Policy configuration object.
   * @returns A reusable {@link BlossamPolicy} instance.
   */
  create<TFallback = unknown>(config: BlossamConfig<TFallback>): BlossamPolicy<TFallback> {
    return new BlossamPolicy(config);
  },

  /**
   * Creates a fluent {@link BlossamBuilder} for the given dependency name.
   *
   * @param name - Logical name identifying the protected dependency.
   * @returns A new {@link BlossamBuilder} instance.
   */
  builder(name: string): BlossamBuilder {
    return new BlossamBuilder(name);
  },
};
