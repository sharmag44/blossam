# @blossam/express

Express middleware adapter for [Blossam](https://www.npmjs.com/package/blossam).

Requires **Node.js 22+**.

## Install

```sh
npm install @blossam/express blossam express
```

## Real-Time Usage

In a real Express app, there are two ways to use Blossam:

### 1. Recommended: Protect external API calls inside your route

Create **one shared policy per dependency** (never inside the route handler) and wrap the actual `fetch` / `axios` / SDK call so circuit breakers, retries, timeouts, and bulkheads observe real failures and latency:

```js
import express from 'express';
import {
  Blossam,
  BulkheadRejectedError,
  CircuitOpenError,
  RateLimitExceededError,
} from 'blossam';

const app = express();

// Shared policy reused across all requests
const paymentApi = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
  bulkhead: 20,
  fallback: () => ({ status: 'temporarily_unavailable', cached: true }),
});

app.get('/orders/:id/payment', async (req, res, next) => {
  try {
    const data = await paymentApi.execute(async (signal) => {
      const response = await fetch(`https://api.example.com/payments/${req.params.id}`, {
        signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    });

    res.json(data);
  } catch (err) {
    next(err);
  }
});

// Express error handler mapping Blossam errors to HTTP status codes
app.use((err, _req, res, _next) => {
  if (err instanceof RateLimitExceededError) {
    return res.status(429).json({ error: 'Too many requests', code: err.code });
  }
  if (err instanceof CircuitOpenError || err instanceof BulkheadRejectedError) {
    return res.status(503).json({ error: 'Service unavailable', code: err.code });
  }
  return res.status(500).json({ error: 'Internal server error' });
});

app.listen(3000, () => {
  console.log('Server listening on http://localhost:3000');
});
```

### 2. Using `createBlossamMiddleware` as a request gate

Use `createBlossamMiddleware(executor)` when you want to gate a route with a policy (such as a `RateLimiter`) before the handler runs:

```js
import express from 'express';
import { RateLimiter, RateLimitExceededError } from 'blossam';
import { createBlossamMiddleware } from '@blossam/express';

const app = express();

const limiter = new RateLimiter({
  name: 'public-api',
  algorithm: 'sliding-window',
  capacity: 100,
  refillInterval: 60_000,
});

app.use('/api', createBlossamMiddleware(limiter));

app.get('/api/users', (_req, res) => {
  res.json([{ id: 1, name: 'Ada' }]);
});

app.use((err, _req, res, _next) => {
  if (err instanceof RateLimitExceededError) {
    return res.status(429).json({ error: 'Rate limit exceeded' });
  }
  return res.status(503).json({ error: 'Unavailable' });
});

app.listen(3000);
```

## How `createBlossamMiddleware` Works

`createBlossamMiddleware(executor)` accepts any object implementing `execute(fn): Promise`. It runs `executor.execute(() => Promise.resolve())` before calling `next()`, and forwards any rejection to `next(error)`.

> **Important:** Because it runs a no-op before your route handler, it is ideal for **rate limiting / gating** requests. It does **not** observe failures, timeouts, or latency thrown inside the route handler itself — use pattern #1 (`policy.execute(...)`) to protect downstream API, database, or SDK calls.

## TypeScript Exports

- `createBlossamMiddleware(executor)`
- `ExpressExecutor`
- `ExpressNextFunction`

See the [core Blossam README](https://github.com/sharmag44/blossam#readme) for full policy options.

## License

MIT
