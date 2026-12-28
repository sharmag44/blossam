import assert from 'node:assert/strict';
import http from 'node:http';
import {
  Blossam,
  Coalescer,
  MetricsCollector,
  RateLimiter,
  RateLimitExceededError,
} from '../../packages/core/dist/index.js';

let mode = '503'; // '503' | 'slow' | '200'
let hitCount = 0;

const server = http.createServer((req, res) => {
  hitCount += 1;
  if (mode === '503') {
    res.writeHead(503, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'down' }));
    return;
  }
  if (mode === 'slow') {
    setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      }
    }, 300);
    return;
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ ok: true, hit: hitCount }));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/api`;

const transitions = [];
const metrics = new MetricsCollector();

const client = Blossam.create({
  name: 'realtime-api',
  circuitBreaker: {
    failureThreshold: 3,
    resetTimeout: 150,
    halfOpenMaxCalls: 1,
    onTransition: (from, to) => transitions.push(`${from}->${to}`),
  },
  retry: {
    maxAttempts: 2,
    initialDelay: 10,
    strategy: 'exponential',
    jitter: 'full',
  },
  timeout: 100,
  bulkhead: 5,
  fallback: (err) => ({
    fallback: true,
    reason: err instanceof Error ? err.message : String(err),
  }),
});

async function runCall() {
  const start = Date.now();
  const data = await client.execute(async (signal) => {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });
  const elapsed = Date.now() - start;
  if (data.fallback) metrics.recordRejection();
  else metrics.recordSuccess(elapsed);
  return data;
}

try {
  // 1. Outage trips circuit OPEN
  const r1 = await runCall();
  const r2 = await runCall();
  const r3 = await runCall();
  assert.equal(r1.fallback, true);
  assert.equal(r2.fallback, true);
  assert.equal(r3.fallback, true);
  assert.ok(transitions.includes('CLOSED->OPEN'), 'Circuit should open on 503 outage');

  // 2. While OPEN, upstream is NOT hit
  const hitsBefore = hitCount;
  const rOpen = await runCall();
  assert.equal(rOpen.fallback, true);
  assert.equal(hitCount, hitsBefore, 'Open circuit must short-circuit upstream calls');

  // 3. Recovery after cooldown (OPEN -> HALF_OPEN -> CLOSED)
  mode = '200';
  await new Promise((r) => setTimeout(r, 170));
  const rRecovered = await runCall();
  assert.equal(rRecovered.ok, true);
  assert.ok(transitions.includes('OPEN->HALF_OPEN'));
  assert.ok(transitions.includes('HALF_OPEN->CLOSED'));

  // 4. Slow upstream triggers timeout + fallback
  mode = 'slow';
  const rSlow = await runCall();
  assert.equal(rSlow.fallback, true);

  // 5. Request coalescing deduplicates 5 concurrent calls into 1
  const coalescer = new Coalescer();
  let coalescedHits = 0;
  const shared = await Promise.all(
    Array.from({ length: 5 }, () =>
      coalescer.execute('item:1', async () => {
        coalescedHits += 1;
        await new Promise((r) => setTimeout(r, 20));
        return { id: 1 };
      })
    )
  );
  assert.equal(shared.length, 5);
  assert.equal(coalescedHits, 1, 'Coalescer should execute upstream only once');

  // 6. Sliding-window rate limiter enforces strict cap
  const limiter = new RateLimiter({
    algorithm: 'sliding-window',
    capacity: 3,
    refillInterval: 1000,
  });
  for (let i = 0; i < 3; i++) await limiter.execute(() => 'ok');
  await assert.rejects(() => limiter.execute(() => 'blocked'), RateLimitExceededError);

  console.log('ALL REALTIME CHECKS PASSED');
  console.log('Transitions:', transitions);
  console.log('Metrics:', metrics.getSnapshot());
} finally {
  server.close();
}
