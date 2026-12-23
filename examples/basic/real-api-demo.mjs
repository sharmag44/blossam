import http from 'node:http';
import { Blossam, CircuitOpenError, Fallback } from '../../packages/core/dist/index.js';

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

const apiPolicy = Blossam.create({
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
    shouldRetry: (err) => !(err instanceof CircuitOpenError),
  },
  timeout: 150,
  bulkhead: {
    maxConcurrent: 5,
    maxQueueSize: 5,
  },
});

const fallback = new Fallback({
  handler: (err) => ({
    cached: true,
    reason: err instanceof Error ? err.message : String(err),
  }),
});

async function callApi() {
  return fallback.execute(() =>
    apiPolicy.execute(async (signal) => {
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
  );
}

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
} finally {
  server.close();
}
