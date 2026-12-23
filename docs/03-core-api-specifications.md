# 03 — Core API Specifications

## 1. Circuit Breaker

The primary component of Blossam.

### Required Capabilities

- Consecutive failure threshold.
- Percentage-based failure threshold.
- Slow-call detection.
- Count-based and time-based sliding windows.
- Minimum request threshold.
- Configurable recovery timeout.
- Limited half-open requests.
- Custom error classification.
- Manual open, close, and reset.
- Automatic recovery through trial requests.
- State transition events (`circuit.open`, `circuit.close`, `circuit.halfOpen`).

### Proposed API

```typescript
import { CircuitBreaker } from 'blossam';

const breaker = new CircuitBreaker({
  name: 'payment-service',

  failureRateThreshold: 50,
  slowCallRateThreshold: 80,
  slowCallDurationThreshold: 2000,

  minimumCalls: 10,
  slidingWindow: {
    type: 'time',
    duration: 60000,
  },

  resetTimeout: 30000,
  halfOpenMaxCalls: 3,
});

const result = await breaker.execute(
  () => paymentService.getStatus()
);
```

### State Machine

- `CLOSED`: Requests flow normally; failures/slow calls are recorded in the sliding window.
- `OPEN`: Requests are immediately rejected with `CircuitOpenError` until `resetTimeout` elapses.
- `HALF_OPEN`: Up to `halfOpenMaxCalls` trial requests are permitted; success transitions back to `CLOSED`, failure transitions back to `OPEN`.

---

## 2. Retry Engine

Supports retry strategies without creating unnecessary load on downstream services.

| Strategy    | Example delays    |
| ----------- | ----------------- |
| Fixed       | 1s, 1s, 1s, 1s    |
| Linear      | 1s, 2s, 3s, 4s    |
| Exponential | 1s, 2s, 4s, 8s    |
| Fibonacci   | 1s, 1s, 2s, 3s    |
| Custom      | Developer-defined |

### Additional Requirements

- Cancellation via `AbortSignal`.
- Retry budgets.
- `Retry-After` header/value support.
- Idempotency-aware retry rules.
- Jitter strategies (e.g. `full`).

### Proposed API

```typescript
const retry = new Retry({
  maxAttempts: 3,
  initialDelay: 1000,
  maxDelay: 10000,
  strategy: 'exponential',
  jitter: 'full',

  shouldRetry: (error) => {
    return error.status === 429 ||
           error.status >= 500;
  },
});
```

---

## 3. Timeout Policy

### Requirements

- Execution deadlines.
- Cooperative cancellation via `AbortSignal`.
- Timer cleanup on completion or abort.
- Typed `TimeoutError`.
- Documentation must clearly state that a timeout does **not** stop underlying operations unless those operations support cancellation.

### Proposed API

```typescript
const timeout = new Timeout({
  duration: 3000,
});

await timeout.execute((signal) =>
  fetch(url, { signal })
);
```

---

## 4. Bulkhead Isolation

Prevents one dependency from consuming all available application resources. Each dependency maintains an independent concurrency limit.

### Proposed API

```typescript
const bulkhead = new Bulkhead({
  maxConcurrent: 10,
  maxQueueSize: 50,
  queueTimeout: 5000,
  overflowStrategy: 'reject',
});
```

---

## 5. Rate Limiter

| Algorithm      | Use case                  |
| -------------- | ------------------------- |
| Token bucket   | APIs that allow bursts    |
| Leaky bucket   | Smooth request processing |
| Fixed window   | Simple quotas             |
| Sliding window | Accurate rate limiting    |

### Proposed API

```typescript
const limiter = new RateLimiter({
  algorithm: 'token-bucket',
  capacity: 100,
  refillRate: 10,
  refillInterval: 1000,
});

await limiter.execute(() => callAPI());
```

---

## 6. Fallback Policy

Supports static values, asynchronous functions, cached responses, and conditional fallbacks.

### Proposed API

```typescript
const fallback = new Fallback({
  handler: async (error) => {
    return cache.get('products');
  },
});

const products = await fallback.execute(
  () => productService.getAll()
);
```

---

## 7. Request Coalescing

When multiple concurrent callers request the same resource key simultaneously, execute the underlying operation only once (prevents cache stampedes).

### Proposed API

```typescript
const coalescer = new Coalescer();

await coalescer.execute(
  `product:${productId}`,
  () => fetchProduct(productId)
);
```
