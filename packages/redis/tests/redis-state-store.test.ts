import { describe, expect, it } from 'vitest';
import { RedisStateStore, type RedisClientLike } from '../src/index.js';

function createFakeRedis(): RedisClientLike {
  const map = new Map<string, string>();
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, value, options) {
      if (options?.NX && map.has(key)) {
        return null;
      }
      map.set(key, value);
      return 'OK';
    },
    async del(key) {
      return map.delete(key) ? 1 : 0;
    },
  };
}

describe('RedisStateStore', () => {
  it('persists circuit state and resets cleanly', async () => {
    const store = new RedisStateStore({ client: createFakeRedis() });
    expect(await store.getState('payment')).toBeNull();

    await store.setState('payment', 'OPEN');
    expect(await store.getState('payment')).toBe('OPEN');

    await store.reset('payment');
    expect(await store.getState('payment')).toBeNull();
  });

  it('coordinates exclusive distributed half-open probe leases', async () => {
    const store = new RedisStateStore({ client: createFakeRedis() });

    expect(await store.acquireProbeLease('payment', 'pod-a')).toBe(true);
    expect(await store.acquireProbeLease('payment', 'pod-b')).toBe(false);

    expect(await store.releaseProbeLease('payment', 'pod-b')).toBe(false);
    expect(await store.releaseProbeLease('payment', 'pod-a')).toBe(true);

    expect(await store.acquireProbeLease('payment', 'pod-b')).toBe(true);
  });
});
