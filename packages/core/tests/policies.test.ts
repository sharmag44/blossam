import { describe, expect, it } from 'vitest';
import {
  Fallback,
  parseRetryAfter,
  Retry,
  RetryExhaustedError,
  Timeout,
  TimeoutError,
} from '../src/index.js';

describe('Retry', () => {
  it('retries until success within maxAttempts', async () => {
    const retry = new Retry({ maxAttempts: 3, initialDelay: 0, strategy: 'fixed' });
    let attempts = 0;

    const result = await retry.execute(() => {
      attempts += 1;
      if (attempts < 3) throw new Error('transient');
      return 'ok';
    });

    expect(result).toBe('ok');
    expect(attempts).toBe(3);
  });

  it('throws RetryExhaustedError after maxAttempts', async () => {
    const retry = new Retry({ maxAttempts: 2, initialDelay: 0, strategy: 'exponential' });
    await expect(retry.execute(() => Promise.reject(new Error('down')))).rejects.toBeInstanceOf(
      RetryExhaustedError
    );
  });

  it('parses Retry-After seconds and HTTP-date values', () => {
    expect(parseRetryAfter('2')).toBe(2000);
    expect(parseRetryAfter(3)).toBe(3000);
    const future = new Date(10_000).toUTCString();
    expect(parseRetryAfter(future, 5_000)).toBe(5000);
    expect(parseRetryAfter('invalid')).toBeUndefined();
  });

  it('enforces maxRetryBudget and allows resetBudget()', async () => {
    const retry = new Retry({ maxAttempts: 5, initialDelay: 0, maxRetryBudget: 1 });
    let calls = 0;

    await expect(
      retry.execute(() => {
        calls += 1;
        throw new Error('fail');
      })
    ).rejects.toBeInstanceOf(RetryExhaustedError);

    expect(calls).toBe(2); // 1 initial + 1 budgeted retry
    retry.resetBudget();
  });
});

describe('Timeout', () => {
  it('throws TimeoutError when duration elapses', async () => {
    const timeout = new Timeout({ duration: 20 });
    await expect(
      timeout.execute(
        () => new Promise((resolve) => setTimeout(() => resolve('late'), 100))
      )
    ).rejects.toBeInstanceOf(TimeoutError);
  });
});

describe('Fallback', () => {
  it('returns fallback value on error', async () => {
    const fallback = new Fallback({ handler: () => 'cached' });
    const result = await fallback.execute(() => Promise.reject(new Error('boom')));
    expect(result).toBe('cached');
  });
});
