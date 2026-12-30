# @blossam/redis

Optional Redis distributed state adapter for [Blossam](https://www.npmjs.com/package/blossam).

Use it when running multiple Node.js instances (PM2 cluster, Docker replicas, Kubernetes pods) that need shared circuit state and coordinated half-open probe leases.

Requires **Node.js 22+**.

## Install

```sh
npm install @blossam/redis blossam
```

## Real-Time Usage

Pass any Redis client implementing `get`, `set` (with `NX` / `PX`), and `del`:

```ts
import { createClient } from 'redis';
import { RedisStateStore } from '@blossam/redis';

const client = createClient({ url: process.env.REDIS_URL });
await client.connect();

const store = new RedisStateStore({
  client,
  prefix: 'blossam:',
  defaultTtlMs: 60_000,
});

// Persist circuit state across pods
await store.setState('payment-api', 'OPEN');
const state = await store.getState('payment-api');

// Coordinate an exclusive half-open recovery probe across instances
const acquired = await store.acquireProbeLease('payment-api', process.env.HOSTNAME ?? 'pod-1', 5000);
if (acquired) {
  try {
    const res = await fetch('https://api.example.com/health');
    if (res.ok) await store.setState('payment-api', 'CLOSED');
  } finally {
    await store.releaseProbeLease('payment-api', process.env.HOSTNAME ?? 'pod-1');
  }
}
```

## TypeScript Exports

- `RedisStateStore`
- `RedisStateStoreOptions`
- `RedisClientLike`
- `DistributedCircuitState`

See the [core Blossam README](https://github.com/sharmag44/blossam#readme) for full policy options.

## License

MIT
