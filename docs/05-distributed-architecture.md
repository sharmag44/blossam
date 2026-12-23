# 05 — Distributed Architecture

An in-memory circuit breaker maintains separate state per process. When running with PM2 cluster mode, Docker replicas, or Kubernetes pods, applications may opt into shared state using `@blossam/redis`.

## Proposed API

```typescript
import { CircuitBreaker } from 'blossam';
import { RedisStateStore } from '@blossam/redis';

const breaker = new CircuitBreaker({
  name: 'payment-service',
  store: new RedisStateStore({
    client: redis,
    prefix: 'blossam:',
  }),
});
```

## Implementation Requirements

- **Atomic Redis operations:** State updates and threshold checks must execute atomically (e.g., via `SET NX PX` or Lua scripts).
- **Distributed half-open probe leases:** Coordinate trial requests across instances so multiple pods do not simultaneously flood a recovering service.
- **State expiration:** TTLs on keys so stale or retired services clean up automatically.
- **Stale-result protection:** Ignore delayed results from older circuit generations/epochs.
- **Degraded Redis behavior:** Configurable behavior when Redis is unavailable (fail-open, fail-closed, or local fallback).
- **Opt-in only:** Distributed state remains optional because it adds latency and operational dependencies.
