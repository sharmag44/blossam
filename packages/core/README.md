<p align="center">
  <img src="https://raw.githubusercontent.com/sharmag44/blossam/main/assets/blossam-logo.jpg" alt="Blossam Logo" width="120" />
</p>

# Blossam

**A lightweight, zero-dependency resilience toolkit for JavaScript and TypeScript.**

Blossam helps you build fault-tolerant applications, protect microservices from cascading failures, handle unreliable APIs and third-party SDKs, and improve availability without introducing unnecessary complexity.

## Features

| Feature                | Description                                                                   |
| ---------------------- | ----------------------------------------------------------------------------- |
| **Circuit Breaker**    | Consecutive & percentage thresholds, slow-call detection, sliding windows     |
| **Retry Engine**       | Fixed, linear, exponential, fibonacci & custom backoff with jitter            |
| **Timeout**            | Cooperative `AbortSignal` cancellation, timer cleanup, typed `TimeoutError`   |
| **Bulkhead Isolation** | Per-dependency concurrency limits and bounded queues                          |
| **Rate Limiter**       | Token bucket (default) & sliding window algorithms with injectable clock      |
| **Fallback**           | Built-in or standalone static values, async handlers, and conditional logic   |
| **Request Coalescing** | Deduplicates concurrent in-flight calls by key to prevent cache stampedes     |
| **Observability**      | Typed event bus, metrics collector, Prometheus & OpenTelemetry adapters       |
| **Distributed State**  | Optional Redis adapter with atomic half-open probe leases                     |
| **Zero Dependencies**  | Core `blossam` package has zero runtime dependencies                          |

## Requirements

- **Node.js** 22+
- **TypeScript** 5+ (optional, full types included)

## Install

```bash
# Core package (zero runtime dependencies)
npm install blossam

# Optional integrations
npm install @blossam/redis
npm install @blossam/nestjs
npm install @blossam/express
npm install @blossam/fastify
npm install @blossam/prometheus
npm install @blossam/opentelemetry
```

## Quick Start

Create **one shared policy per external dependency** and reuse it across requests:

```typescript
import { Blossam } from 'blossam';

const payment = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true, // production defaults
  retry: 3,             // exponential backoff + full jitter; skips non-retryable errors
  timeout: 3000,        // cooperative AbortSignal timeout
  bulkhead: 20,         // max 20 concurrent executions
  fallback: () => ({ status: 'temporarily_unavailable' }),
});

// Built-in fetch helper (passes AbortSignal, throws on !response.ok)
export const getPaymentStatus = (orderId: string) =>
  payment.fetch(`https://api.example.com/payments/${orderId}`).then((r) => r.json());
```

Override fallback per call when needed:

```typescript
const data = await payment.execute(
  (signal) => fetch('https://api.example.com/status', { signal }).then((r) => r.json()),
  { fallback: { status: 'cached' } }
);
```

## Fluent Builder API

```typescript
import { Blossam } from 'blossam';

const policy = Blossam.builder('orders-api')
  .withCircuitBreaker({ failureRateThreshold: 50, minimumCalls: 10, resetTimeout: 30_000 })
  .withRetry({ maxAttempts: 3, initialDelay: 200, strategy: 'exponential', jitter: 'full' })
  .withTimeout(3000)
  .withBulkhead({ maxConcurrent: 15, maxQueueSize: 50 })
  .withFallback(() => ({ orders: [] }))
  .build();
```

## Works with Axios, NestJS `HttpModule`, and Third-Party SDKs

Blossam wraps **any** async function — not just `fetch`.

### Axios

```typescript
import axios from 'axios';

const { data } = await payment.execute((signal) =>
  axios.get('https://api.example.com/payments/123', { signal })
);
```

### NestJS `HttpModule` (`HttpService`)

```typescript
import { firstValueFrom } from 'rxjs';

const { data } = await payment.execute((signal) =>
  firstValueFrom(this.httpService.get('https://api.example.com/payments/123', { signal }))
);
```

### Stripe / Payment SDK

```typescript
const stripePolicy = Blossam.create({
  name: 'stripe',
  circuitBreaker: true,
  retry: 2,
  timeout: 5000,
  bulkhead: 10,
});

const intent = await stripePolicy.execute(() =>
  stripe.paymentIntents.create({ amount: 1000, currency: 'usd' })
);
```

## Using Individual Policies

Import only what you need:

```typescript
import {
  CircuitBreaker,
  Retry,
  Timeout,
  Bulkhead,
  RateLimiter,
  Fallback,
  Coalescer,
} from 'blossam';

const breaker = new CircuitBreaker({
  name: 'payment-service',
  failureRateThreshold: 50,
  slowCallRateThreshold: 80,
  slowCallDurationThreshold: 2000,
  minimumCalls: 10,
  slidingWindow: { type: 'time', duration: 60_000 },
  resetTimeout: 30_000,
  halfOpenMaxCalls: 3,
});

const result = await breaker.execute(() => paymentService.getStatus());
```

### Request Coalescing

Prevents cache stampedes when multiple callers request the same key simultaneously:

```typescript
const coalescer = new Coalescer();

const product = await coalescer.execute(`product:${id}`, () => fetchProduct(id));
```

### Policy Composition & Error Matchers

Compose policies in any order with `wrap(...)` and match errors cleanly with `handleAll`, `handleType`, and `handleWhen`:

```typescript
import { Fallback, RateLimiter, Retry, handleType, handleWhen, wrap } from 'blossam';

const retry = new Retry({
  maxAttempts: 3,
  respectRetryAfter: true,
  maxRetryBudget: 100,
  shouldRetry: handleWhen((err) => (err as { status?: number })?.status === 503),
});

const limiter = new RateLimiter({
  algorithm: 'sliding-window', // or 'token-bucket' (default)
  capacity: 25,
  refillInterval: 1000,
});

const fallback = new Fallback({
  shouldFallback: handleType(Error),
  handler: () => ({ status: 'cached' }),
});

const policy = wrap(fallback, retry, limiter);
const data = await policy.execute(() => callUpstream());
```

## Error Handling

All errors extend `BlossamError` and expose `code`, `policy`, `retryable`, `cause`, and `metadata`:

- `CircuitOpenError` (non-retryable)
- `HalfOpenLimitError` (non-retryable)
- `TimeoutError` (retryable)
- `RetryExhaustedError` (non-retryable)
- `BulkheadRejectedError` (non-retryable)
- `RateLimitExceededError` (retryable)
- `QueueTimeoutError` (non-retryable)
- `FallbackError` (non-retryable)
- `OperationAbortedError` (non-retryable)
- `StateStoreError` (retryable)
- `ConfigurationError` (non-retryable)

When using `Blossam.create(...)`, non-retryable errors (`retryable === false`) are automatically skipped by `Retry` by default.

## Observability

```typescript
import { BlossamEventBus, MetricsCollector } from 'blossam';
import { formatPrometheusMetrics } from '@blossam/prometheus';

const bus = new BlossamEventBus();
const metrics = new MetricsCollector();

const unsubscribe = bus.on('circuit.open', (event) => {
  console.warn(`Circuit opened for ${event.policy}`);
});

console.log(formatPrometheusMetrics('payment-api', metrics.getSnapshot()));
```

Events: `circuit.open`, `circuit.close`, `circuit.halfOpen`, `execution.success`, `execution.failure`, `execution.rejected`, `retry.attempt`, `timeout.exceeded`, `fallback.executed`, `bulkhead.rejected`.

## Distributed State (Optional)

```typescript
import { RedisStateStore } from '@blossam/redis';

const store = new RedisStateStore({
  client: redisClient,
  prefix: 'blossam:',
  defaultTtlMs: 60_000,
});

// Exclusive distributed half-open probe lease
const acquired = await store.acquireProbeLease('payment-api', 'pod-1', 5000);
```

## Available Packages

| Package                  | Responsibility                |
| ------------------------ | ----------------------------- |
| `blossam`                | Core resilience toolkit       |
| `@blossam/redis`         | Distributed state             |
| `@blossam/nestjs`        | NestJS decorators and helpers |
| `@blossam/express`       | Express middleware            |
| `@blossam/fastify`       | Fastify plugin                |
| `@blossam/prometheus`    | Metrics exporter              |
| `@blossam/opentelemetry` | Distributed tracing           |

## Contributing, Security & License

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security:** See [SECURITY.md](SECURITY.md)
- **License:** [MIT License](LICENSE)
