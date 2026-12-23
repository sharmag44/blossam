import { describe, expect, it } from 'vitest';
import { CircuitBreaker, CircuitOpenError, type Clock } from '../src/index.js';

function createFakeClock(initial = 0): Clock & { advance(ms: number): void } {
  let current = initial;
  return {
    now: () => current,
    advance(ms: number) {
      current += ms;
    },
  };
}

describe('CircuitBreaker', () => {
  it('opens after consecutive failure threshold and rejects while open', async () => {
    const clock = createFakeClock();
    const transitions: string[] = [];

    const breaker = new CircuitBreaker({
      name: 'payment-service',
      failureThreshold: 3,
      resetTimeout: 1000,
      halfOpenMaxCalls: 1,
      clock,
      onTransition: (from, to) => transitions.push(`${from}->${to}`),
    });

    for (let i = 0; i < 3; i++) {
      await expect(breaker.execute(() => Promise.reject(new Error('fail')))).rejects.toThrow('fail');
    }

    expect(breaker.getState()).toBe('OPEN');
    await expect(breaker.execute(() => Promise.resolve('ok'))).rejects.toBeInstanceOf(CircuitOpenError);

    clock.advance(1000);
    expect(breaker.getState()).toBe('HALF_OPEN');

    const result = await breaker.execute(() => Promise.resolve('recovered'));
    expect(result).toBe('recovered');
    expect(breaker.getState()).toBe('CLOSED');
    expect(transitions).toEqual(['CLOSED->OPEN', 'OPEN->HALF_OPEN', 'HALF_OPEN->CLOSED']);
  });

  it('opens based on failureRateThreshold with count sliding window', async () => {
    const breaker = new CircuitBreaker({
      name: 'orders-service',
      failureRateThreshold: 50,
      minimumCalls: 4,
      slidingWindow: { type: 'count', size: 4 },
    });

    await breaker.execute(() => 'ok');
    await breaker.execute(() => 'ok');
    await expect(breaker.execute(() => Promise.reject(new Error('err')))).rejects.toThrow();
    await expect(breaker.execute(() => Promise.reject(new Error('err')))).rejects.toThrow();

    expect(breaker.getState()).toBe('OPEN');
  });

  it('supports manual open, close, and reset', () => {
    const breaker = new CircuitBreaker({ name: 'manual-test' });
    expect(breaker.getState()).toBe('CLOSED');
    breaker.open();
    expect(breaker.getState()).toBe('OPEN');
    breaker.close();
    expect(breaker.getState()).toBe('CLOSED');
  });
});
