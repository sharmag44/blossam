import { Bulkhead, type BulkheadOptions } from '../bulkhead/bulkhead.js';
import {
  CircuitBreaker,
  type CircuitBreakerOptions,
} from '../circuit-breaker/circuit-breaker.js';
import { BlossamError } from '../errors/blossam-error.js';
import { Fallback } from '../fallback/fallback.js';
import { Retry, type RetryOptions } from '../retry/retry.js';
import { Timeout, type TimeoutOptions } from '../timeout/timeout.js';

export type FallbackHandler<T = unknown> = T | ((error: unknown) => Promise<T> | T);

export interface ExecuteOptions<T = unknown> {
  readonly fallback?: FallbackHandler<T>;
}

export interface BlossamConfig<TFallback = unknown> {
  readonly name: string;
  readonly circuitBreaker?: boolean | Omit<CircuitBreakerOptions, 'name'>;
  readonly retry?: number | boolean | Omit<RetryOptions, 'name'>;
  readonly timeout?: number | Omit<TimeoutOptions, 'name'>;
  readonly bulkhead?: number | Omit<BulkheadOptions, 'name'>;
  readonly fallback?: FallbackHandler<TFallback>;
}

function defaultShouldRetry(error: unknown): boolean {
  if (error instanceof BlossamError) {
    return error.retryable;
  }
  return true;
}

function normalizeFallback<T>(handler: FallbackHandler<T>, name: string): Fallback<T> {
  return new Fallback<T>({
    name,
    handler:
      typeof handler === 'function'
        ? (handler as (error: unknown) => Promise<T> | T)
        : () => handler,
  });
}

export class BlossamPolicy<TFallback = unknown> {
  public readonly name: string;
  private readonly breaker: CircuitBreaker | undefined;
  private readonly retry: Retry | undefined;
  private readonly timeout: Timeout | undefined;
  private readonly bulkhead: Bulkhead | undefined;
  private readonly fallback: Fallback<TFallback> | undefined;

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

  public async execute<T>(
    fn: (signal: AbortSignal) => Promise<T> | T,
    options?: ExecuteOptions<T>
  ): Promise<T> {
    const runTimeout = (attemptSignal?: AbortSignal): Promise<T> => {
      if (this.timeout) {
        return this.timeout.execute((signal) => fn(signal));
      }
      const fallbackController = new AbortController();
      return Promise.resolve(fn(attemptSignal ?? fallbackController.signal));
    };

    const runBreaker = (): Promise<T> =>
      this.breaker ? this.breaker.execute(() => runTimeout()) : runTimeout();

    const runRetry = (): Promise<T> =>
      this.retry ? this.retry.execute(() => runBreaker()) : runBreaker();

    const runBulkhead = (): Promise<T> =>
      this.bulkhead ? this.bulkhead.execute(() => runRetry()) : runRetry();

    const activeFallback =
      options?.fallback !== undefined
        ? normalizeFallback(options.fallback, this.name)
        : (this.fallback as Fallback<T> | undefined);

    return activeFallback ? activeFallback.execute(runBulkhead) : runBulkhead();
  }

  public async fetch(
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> {
    return this.execute(async (signal) => {
      const response = await globalThis.fetch(input, { ...init, signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    });
  }
}

export class BlossamBuilder {
  private readonly name: string;
  private circuitBreakerConfig: boolean | Omit<CircuitBreakerOptions, 'name'> | undefined;
  private retryConfig: number | boolean | Omit<RetryOptions, 'name'> | undefined;
  private timeoutConfig: number | Omit<TimeoutOptions, 'name'> | undefined;
  private bulkheadConfig: number | Omit<BulkheadOptions, 'name'> | undefined;
  private fallbackConfig: FallbackHandler | undefined;

  constructor(name: string) {
    this.name = name;
  }

  public withCircuitBreaker(config: boolean | Omit<CircuitBreakerOptions, 'name'>): this {
    this.circuitBreakerConfig = config;
    return this;
  }

  public withRetry(config: number | boolean | Omit<RetryOptions, 'name'>): this {
    this.retryConfig = config;
    return this;
  }

  public withTimeout(durationOrConfig: number | Omit<TimeoutOptions, 'name'>): this {
    this.timeoutConfig = durationOrConfig;
    return this;
  }

  public withBulkhead(maxConcurrentOrConfig: number | Omit<BulkheadOptions, 'name'>): this {
    this.bulkheadConfig = maxConcurrentOrConfig;
    return this;
  }

  public withFallback<T>(handler: FallbackHandler<T>): this {
    this.fallbackConfig = handler;
    return this;
  }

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

export const Blossam = {
  create<TFallback = unknown>(config: BlossamConfig<TFallback>): BlossamPolicy<TFallback> {
    return new BlossamPolicy(config);
  },
  builder(name: string): BlossamBuilder {
    return new BlossamBuilder(name);
  },
};
