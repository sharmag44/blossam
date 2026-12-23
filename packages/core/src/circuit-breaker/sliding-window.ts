import { systemClock, type Clock } from '../contracts/clock.js';
import type { SlidingWindowConfig } from './circuit.types.js';

export interface CallRecord {
  readonly timestamp: number;
  readonly failed: boolean;
  readonly slow: boolean;
}

export interface WindowMetrics {
  readonly totalCalls: number;
  readonly failures: number;
  readonly slowCalls: number;
  readonly failureRate: number;
  readonly slowCallRate: number;
}

export class SlidingWindow {
  private readonly config: SlidingWindowConfig;
  private readonly clock: Clock;
  private readonly records: CallRecord[] = [];

  constructor(config: SlidingWindowConfig, clock?: Clock) {
    this.config = config;
    this.clock = clock ?? systemClock;
  }

  public record(failed: boolean, slow: boolean): WindowMetrics {
    const now = this.clock.now();
    this.records.push({ timestamp: now, failed, slow });
    this.prune(now);
    return this.getMetrics(now);
  }

  public getMetrics(now = this.clock.now()): WindowMetrics {
    this.prune(now);
    const totalCalls = this.records.length;
    if (totalCalls === 0) {
      return { totalCalls: 0, failures: 0, slowCalls: 0, failureRate: 0, slowCallRate: 0 };
    }

    let failures = 0;
    let slowCalls = 0;
    for (const rec of this.records) {
      if (rec.failed) failures += 1;
      if (rec.slow) slowCalls += 1;
    }

    return {
      totalCalls,
      failures,
      slowCalls,
      failureRate: (failures / totalCalls) * 100,
      slowCallRate: (slowCalls / totalCalls) * 100,
    };
  }

  public reset(): void {
    this.records.length = 0;
  }

  private prune(now: number): void {
    if (this.config.type === 'count') {
      const overflow = this.records.length - this.config.size;
      if (overflow > 0) {
        this.records.splice(0, overflow);
      }
      return;
    }

    const cutoff = now - this.config.duration;
    let removeCount = 0;
    while (removeCount < this.records.length) {
      const rec = this.records[removeCount];
      if (!rec || rec.timestamp >= cutoff) break;
      removeCount += 1;
    }
    if (removeCount > 0) {
      this.records.splice(0, removeCount);
    }
  }
}
