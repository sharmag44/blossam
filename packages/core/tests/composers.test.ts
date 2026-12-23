import { describe, expect, it } from 'vitest';
import {
  Fallback,
  handleAll,
  handleType,
  handleWhen,
  Retry,
  wrap,
} from '../src/index.js';

describe('error matchers', () => {
  it('matches errors with handleAll, handleType, and handleWhen', () => {
    expect(handleAll()(new Error('x'))).toBe(true);
    expect(handleType(TypeError)(new TypeError('bad'))).toBe(true);
    expect(handleType(TypeError)(new Error('other'))).toBe(false);
    expect(handleWhen((e) => (e as { status?: number })?.status === 503)({ status: 503 })).toBe(
      true
    );
  });
});

describe('wrap', () => {
  it('composes policies from outermost to innermost', async () => {
    const order: string[] = [];
    const outer = new Fallback({
      handler: () => {
        order.push('fallback');
        return 'recovered';
      },
    });
    const inner = new Retry({ maxAttempts: 2, initialDelay: 0 });

    const composed = wrap(outer, inner);
    const result = await composed.execute(() => {
      order.push('attempt');
      throw new Error('fail');
    });

    expect(result).toBe('recovered');
    expect(order).toEqual(['attempt', 'attempt', 'fallback']);
  });
});
