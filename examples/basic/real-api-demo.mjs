import http from 'node:http';
import {
  Blossam,
  RateLimiter,
  RateLimitExceededError,
} from '../../packages/core/dist/index.js';

let mode = '503'; // '503' | 'slow' | '200'

const server = http.createServer((req, res) => {
  if (mode === '503') {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Service Unavailable' }));
    return;
  }
  if (mode === 'slow') {
    setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }
    }, 500);
    return;
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ users: [{ id: 1, name: 'Ada' }] }));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/users`;

// Minimal Blossam 0.2.1 config: shorthand options, built-in fallback,
// and automatic skipping of non-retryable errors (CircuitOpenError, etc.).
const api = Blossam.create({
  name: 'users-api',
  circuitBreaker: {
    failureThreshold: 3,
    resetTimeout: 200,
    halfOpenMaxCalls: 1,
    onTransition: (from, to) => console.log(`[circuit] ${from} -> ${to}`),
  },
  retry: {
    maxAttempts: 2,
    initialDelay: 20,
    strategy: 'exponential',
    jitter: 'full',
    respectRetryAfter: true,
    maxRetryBudget: 10,
  },
  timeout: 150,
  bulkhead: 5,
  fallback: (err) => ({
    cached: true,
    reason: err instanceof Error ? err.message : String(err),
  }),
});

const limiter = new RateLimiter({
  name: 'users-api-limit',
  algorithm: 'sliding-window',
  capacity: 5,
  refillInterval: 1000,
});

const callApi = () =>
  api.execute(async (signal) => {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });

try {
  console.log('--- 1. Server returns 503 (trips circuit OPEN) ---');
  console.log('Call 1:', await callApi());
  console.log('Call 2:', await callApi());
  console.log('Call 3:', await callApi());

  console.log('\n--- 2. Server recovers to 200 after cooldown ---');
  mode = '200';
  await new Promise((r) => setTimeout(r, 220));
  console.log('Call 4:', await callApi());

  console.log('\n--- 3. Server is slow (triggers Timeout + AbortSignal) ---');
  mode = 'slow';
  console.log('Call 5:', await callApi());

  console.log('\n--- 4. Sliding-window RateLimiter ---');
  for (let i = 1; i <= 6; i++) {
    try {
      await limiter.execute(() => `ok-${i}`);
      console.log(`Limit check ${i}: allowed`);
    } catch (err) {
      if (err instanceof RateLimitExceededError) {
        console.log(`Limit check ${i}: rejected (${err.code})`);
      }
    }
  }
} finally {
  server.close();
}
