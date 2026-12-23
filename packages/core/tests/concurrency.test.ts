import { describe, expect, it } from 'vitest';
import {
  Bulkhead,
  CircuitBreaker,
  HalfOpenLimitError,
  type Clock,
} from '../src/index.js';

function createFakeClock(initial = 0): Clock & { advance(ms: number): void } {
  let current = initial;
  return {
    now: () => current,
    advance(ms: number) {
      current += ms;
    },
  };
}

describe('Concurrency & failure injection', () => {
  it('enforces halfOpenMaxCalls under concurrent recovery probes', async () => {
    const clock = createFakeClock();
    const breaker = new CircuitBreaker({
      name: 'probe-limit',
      failureThreshold: 1,
      resetTimeout: 1000,
      halfOpenMaxCalls: 1,
      clock,
    });

    await expect(breaker.execute(() => Promise.reject(new Error('trip')))).rejects.toThrow('trip');
    clock.advance(1000);

    const p1 = breaker.execute(() => new Promise((r) => setTimeout(() => r('ok'), 30)));
    await expect(breaker.execute(() => Promise.resolve('blocked'))).rejects.toBeInstanceOf(
      HalfOpenLimitError
    );
    expect(await p1).toBe('ok');
    expect(breaker.getState()).toBe('CLOSED');
  });

  it('bounds concurrent executions with Bulkhead', async () => {
    const bulkhead = new Bulkhead({ maxConcurrent: 2, maxQueueSize: 10 });
    let inFlight = 0;
    let peak = 0;

    const tasks = Array.from({ length: 6 }, () =>
      bulkhead.execute(async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 15));
        inFlight -= 1;
      })
    );

    await Promise.all(tasks);
    expect(peak).toBeLessThanOrEqual(2);
  });
});
