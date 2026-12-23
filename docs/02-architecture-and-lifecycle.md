# 02 — Architecture & Policy Lifecycle

## Design Principles

- **Independent or composable:** Each resilience policy works standalone or combined with other policies. Developers do not have to configure the entire toolkit to use a single circuit breaker.
- **Zero core dependencies:** The core `blossam` package has zero runtime dependencies.
- **Single execution engine:** All API styles delegate to the same internal execution engine.
- **Optional distributed state:** In-memory is the default; distributed adapters like `@blossam/redis` are opt-in.

## Monorepo Structure

Use `pnpm` workspaces and TypeScript.

```plaintext
blossam/
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   ├── circuit-breaker/
│   │   │   │   ├── circuit-breaker.ts
│   │   │   │   ├── state-machine.ts
│   │   │   │   ├── sliding-window.ts
│   │   │   │   └── circuit.types.ts
│   │   │   ├── retry/
│   │   │   │   ├── retry.ts
│   │   │   │   ├── backoff.ts
│   │   │   │   └── jitter.ts
│   │   │   ├── timeout/
│   │   │   ├── fallback/
│   │   │   ├── bulkhead/
│   │   │   ├── rate-limiter/
│   │   │   ├── coalescer/
│   │   │   ├── engine/
│   │   │   ├── registry/
│   │   │   ├── events/
│   │   │   ├── metrics/
│   │   │   ├── errors/
│   │   │   ├── contracts/
│   │   │   ├── utils/
│   │   │   └── index.ts
│   │   ├── tests/
│   │   ├── package.json
│   │   └── tsconfig.json
│   ├── redis/
│   ├── nestjs/
│   ├── express/
│   ├── fastify/
│   ├── prometheus/
│   └── opentelemetry/
├── examples/
│   ├── basic/
│   ├── microservices/
│   ├── nestjs/
│   └── distributed/
├── benchmarks/
├── docs/
├── .changeset/
├── .github/workflows/
├── pnpm-workspace.yaml
├── package.json
├── README.md
├── CONTRIBUTING.md
├── SECURITY.md
├── CHANGELOG.md
└── LICENSE
```

## Unified Developer API

### Approach A — Independent Policies

```typescript
import {
  CircuitBreaker,
  Retry,
  Timeout,
} from 'blossam';
```

### Approach B — Configuration-Based API

```typescript
import { Blossam } from 'blossam';

const client = Blossam.create({
  name: 'external-service',

  circuitBreaker: {
    failureRateThreshold: 50,
    minimumCalls: 10,
    resetTimeout: 30000,
  },

  retry: {
    maxAttempts: 3,
    strategy: 'exponential',
    jitter: 'full',
  },

  timeout: 5000,

  bulkhead: {
    maxConcurrent: 20,
    maxQueueSize: 100,
  },
});

const data = await client.execute(
  (signal) => fetch(url, { signal })
);
```

### Approach C — Fluent Builder

```typescript
const policy = Blossam.builder('payment')
  .withCircuitBreaker({
    failureRateThreshold: 50,
  })
  .withRetry({
    maxAttempts: 3,
  })
  .withTimeout(3000)
  .withBulkhead(10)
  .build();
```

## Policy Execution Lifecycle

Policy ordering is critical because retries, timeouts, and circuit breakers behave differently depending on their placement.

- The default execution order must be documented and configurable.
- Open-circuit errors (`CircuitOpenError`) and bulkhead rejections (`BulkheadRejectedError`) must **not** trigger retries by default.
- Open-circuit errors and bulkhead rejections must **not** count as downstream service failures.
- An injectable clock and execution context (`AbortSignal`, metadata, policy name) should be passed through the execution chain.
