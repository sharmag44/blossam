import { systemClock, type Clock } from '../contracts/clock.js';
import { RateLimitExceededError } from '../errors/blossam-error.js';

export interface RateLimiterOptions {
  readonly name?: string;
  readonly algorithm?: 'token-bucket';
  readonly capacity: number;
  readonly refillRate: number;
  readonly refillInterval: number;
  readonly clock?: Clock;
}

export class RateLimiter {
  public readonly name: string;
  private readonly capacity: number;
  private readonly refillRate: number;
  private readonly refillInterval: number;
  private readonly clock: Clock;
  private tokens: number;
  private lastRefill: number;

  constructor(options: RateLimiterOptions) {
    this.name = options.name ?? 'rate-limiter';
    this.capacity = options.capacity;
    this.refillRate = options.refillRate;
    this.refillInterval = options.refillInterval;
    this.clock = options.clock ?? systemClock;
    this.tokens = options.capacity;
    this.lastRefill = this.clock.now();
  }

  public async execute<T>(fn: () => Promise<T> | T): Promise<T> {
    this.refill();
    if (this.tokens < 1) {
      throw new RateLimitExceededError(this.name, { capacity: this.capacity });
    }
    this.tokens -= 1;
    return fn();
  }

  private refill(): void {
    const now = this.clock.now();
    const elapsed = now - this.lastRefill;
    if (elapsed <= 0) return;

    const added = (elapsed / this.refillInterval) * this.refillRate;
    if (added >= 1) {
      this.tokens = Math.min(this.capacity, this.tokens + Math.floor(added));
      this.lastRefill = now;
    }
  }
}
