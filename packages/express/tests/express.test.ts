import { describe, expect, it } from 'vitest';
import { createBlossamMiddleware } from '../src/index.js';

describe('@blossam/express', () => {
  it('calls next() on success and next(error) on rejection', async () => {
    let called = false;
    const okMiddleware = createBlossamMiddleware({
      execute: (fn) => Promise.resolve(fn()),
    });

    await okMiddleware({}, {}, (err) => {
      expect(err).toBeUndefined();
      called = true;
    });
    expect(called).toBe(true);

    const boom = new Error('open');
    let received: unknown;
    const failMiddleware = createBlossamMiddleware({
      execute: () => Promise.reject(boom),
    });

    await failMiddleware({}, {}, (err) => {
      received = err;
    });
    expect(received).toBe(boom);
  });
});
