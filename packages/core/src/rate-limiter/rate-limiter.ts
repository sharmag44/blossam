import { systemClock, type Clock } from '../contracts/clock.js';
import { RateLimitExceededError } from '../errors/blossam-error.js';

export type RateLimiterAlgorithm = 'token-bucket' | 'sliding-window';

export interface RateLimiterOptions {
  readonly name?: string;
  readonly algorithm?: RateLimiterAlgorithm;
  /** Max requests allowed per bucket / window. */
  readonly capacity: number;
  /** Tokens added per `refillInterval` (used by `token-bucket`). */
  readonly refillRate?: number;
  /** Interval in ms for token refill (`token-bucket`) or window size (`sliding-window`). */
  readonly refillInterval: number;
  readonly clock?: Clock;
}

/**
 * Rate limiter supporting:
 * - `token-bucket` (default): O(1) memory, great for APIs that allow short bursts.
 * - `sliding-window`: tracks exact request timestamps for strict quota enforcement
 *   (e.g., third-party APIs like Stripe or OpenAI) without window-boundary spikes.
 */
export class RateLimiter {
  public readonly name: string;
  public readonly algorithm: RateLimiterAlgorithm;
  private readonly capacity: number;
  private readonly refillRate: number;
  private readonly refillInterval: number;
  private readonly clock: Clock;

  // token-bucket state
  private tokens: number;
  private lastRefill: number;

  // sliding-window state
  private readonly timestamps: number[] = [];

  constructor(options: RateLimiterOptions) {
    this.name = options.name ?? 'rate-limiter';
    this.algorithm = options.algorithm ?? 'token-bucket';
    this.capacity = options.capacity;
    this.refillRate = options.refillRate ?? options.capacity;
    this.refillInterval = options.refillInterval;
    this.clock = options.clock ?? systemClock;
    this.tokens = options.capacity;
    this.lastRefill = this.clock.now();
  }

  public async execute<T>(fn: () => Promise<T> | T): Promise<T> {
    if (this.algorithm === 'sliding-window') {
      this.consumeSlidingWindow();
    } else {
      this.consumeTokenBucket();
    }
    return fn();
  }

  private consumeTokenBucket(): void {
    const now = this.clock.now();
    const elapsed = now - this.lastRefill;
    if (elapsed > 0) {
      const added = (elapsed / this.refillInterval) * this.refillRate;
      if (added >= 1) {
        this.tokens = Math.min(this.capacity, this.tokens + Math.floor(added));
        this.lastRefill = now;
      }
    }

    if (this.tokens < 1) {
      throw new RateLimitExceededError(this.name, {
        algorithm: this.algorithm,
        capacity: this.capacity,
      });
    }
    this.tokens -= 1;
  }

  private consumeSlidingWindow(): void {
    const now = this.clock.now();
    const cutoff = now - this.refillInterval;

    while (this.timestamps.length > 0 && this.timestamps[0]! <= cutoff) {
      this.timestamps.shift();
    }

    if (this.timestamps.length >= this.capacity) {
      throw new RateLimitExceededError(this.name, {
        algorithm: this.algorithm,
        capacity: this.capacity,
        windowMs: this.refillInterval,
      });
    }
    this.timestamps.push(now);
  }
}
