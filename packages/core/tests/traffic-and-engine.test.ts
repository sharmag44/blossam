import { describe, expect, it } from 'vitest';
import {
  Blossam,
  Bulkhead,
  BulkheadRejectedError,
  Coalescer,
  RateLimiter,
  RateLimitExceededError,
} from '../src/index.js';

describe('Bulkhead', () => {
  it('rejects when maxConcurrent and maxQueueSize are exceeded', async () => {
    const bulkhead = new Bulkhead({ maxConcurrent: 1, maxQueueSize: 0 });
    const first = bulkhead.execute(() => new Promise((r) => setTimeout(() => r('ok'), 30)));
    await expect(bulkhead.execute(() => Promise.resolve('blocked'))).rejects.toBeInstanceOf(
      BulkheadRejectedError
    );
    expect(await first).toBe('ok');
  });
});

describe('RateLimiter', () => {
  it('rejects when token bucket is exhausted', async () => {
    const limiter = new RateLimiter({ capacity: 1, refillRate: 1, refillInterval: 1000 });
    await expect(limiter.execute(() => 'ok')).resolves.toBe('ok');
    await expect(limiter.execute(() => 'nope')).rejects.toBeInstanceOf(RateLimitExceededError);
  });

  it('enforces strict limits with sliding-window algorithm', async () => {
    let now = 0;
    const limiter = new RateLimiter({
      algorithm: 'sliding-window',
      capacity: 2,
      refillInterval: 1000,
      clock: { now: () => now },
    });

    await expect(limiter.execute(() => 'r1')).resolves.toBe('r1');
    now = 500;
    await expect(limiter.execute(() => 'r2')).resolves.toBe('r2');
    await expect(limiter.execute(() => 'r3')).rejects.toBeInstanceOf(RateLimitExceededError);

    now = 1000; // r1 expires out of window
    await expect(limiter.execute(() => 'r4')).resolves.toBe('r4');
  });
});

describe('Coalescer', () => {
  it('executes underlying function only once for concurrent same-key calls', async () => {
    const coalescer = new Coalescer();
    let calls = 0;

    const task = () =>
      new Promise<string>((resolve) => {
        calls += 1;
        setTimeout(() => resolve('value'), 20);
      });

    const results = await Promise.all([
      coalescer.execute('k1', task),
      coalescer.execute('k1', task),
    ]);

    expect(results).toEqual(['value', 'value']);
    expect(calls).toBe(1);
    expect(coalescer.size).toBe(0);
  });
});

describe('Blossam unified API', () => {
  it('builds and executes a composed policy', async () => {
    const policy = Blossam.builder('payment')
      .withCircuitBreaker({ failureThreshold: 3 })
      .withRetry({ maxAttempts: 2, initialDelay: 0 })
      .withTimeout(100)
      .withBulkhead(5)
      .build();

    const result = await policy.execute(() => Promise.resolve('paid'));
    expect(result).toBe('paid');
  });

  it('supports shorthand options and built-in fallback', async () => {
    const payment = Blossam.create({
      name: 'payment-api',
      circuitBreaker: true,
      retry: 2,
      timeout: 100,
      bulkhead: 5,
      fallback: () => ({ status: 'temporarily_unavailable' }),
    });

    const result = await payment.execute(() => Promise.reject(new Error('down')));
    expect(result).toEqual({ status: 'temporarily_unavailable' });
  });

  it('supports per-call fallback override', async () => {
    const policy = Blossam.create({ name: 'override-test', timeout: 50 });
    const result = await policy.execute(() => Promise.reject(new Error('boom')), {
      fallback: 'cached-value',
    });
    expect(result).toBe('cached-value');
  });
});
