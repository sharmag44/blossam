import {
  BlossamEventBus,
  CircuitBreaker,
  CircuitOpenError,
  Coalescer,
  Fallback,
  MetricsCollector,
  Retry,
  Timeout,
} from '../../packages/core/dist/index.js';
import { formatPrometheusMetrics } from '../../packages/prometheus/dist/index.js';

const bus = new BlossamEventBus();
const metrics = new MetricsCollector();

bus.on('circuit.open', (e) => console.log(`[EVENT] circuit.open      policy=${e.policy}`));
bus.on('circuit.halfOpen', (e) => console.log(`[EVENT] circuit.halfOpen  policy=${e.policy}`));
bus.on('circuit.close', (e) => console.log(`[EVENT] circuit.close     policy=${e.policy}`));

const breaker = new CircuitBreaker({
  name: 'payment-service',
  failureThreshold: 3,
  resetTimeout: 150,
  halfOpenMaxCalls: 1,
  onTransition: (from, to) => {
    const event =
      to === 'OPEN' ? 'circuit.open' : to === 'HALF_OPEN' ? 'circuit.halfOpen' : 'circuit.close';
    bus.emit(event, { policy: 'payment-service', timestamp: Date.now(), metadata: { from, to } });
  },
});

const timeout = new Timeout({ name: 'payment-service', duration: 80 });
const fallback = new Fallback({
  name: 'payment-service',
  handler: () => ({ status: 'cached-fallback' }),
});
const coalescer = new Coalescer();
const retry = new Retry({
  name: 'payment-service',
  maxAttempts: 2,
  initialDelay: 20,
  strategy: 'exponential',
  jitter: 'full',
  shouldRetry: (err) => !(err instanceof CircuitOpenError),
});

let serviceHealthy = false;
async function callPaymentService(id) {
  const start = Date.now();
  try {
    const result = await fallback.execute(() =>
      retry.execute(() =>
        breaker.execute(() =>
          timeout.execute(
            () =>
              new Promise((resolve, reject) => {
                setTimeout(() => {
                  if (!serviceHealthy) reject(new Error('503 Service Unavailable'));
                  else resolve({ id, status: 'paid' });
                }, 15);
              })
          )
        )
      )
    );
    metrics.recordSuccess(Date.now() - start);
    return result;
  } catch (err) {
    if (err instanceof CircuitOpenError) metrics.recordRejection();
    else metrics.recordFailure(Date.now() - start);
    throw err;
  }
}

console.log('--- 1. Simulated outage (breaker trips OPEN) ---');
for (let i = 1; i <= 4; i++) {
  const res = await callPaymentService(`tx-${i}`);
  console.log(`Request ${i}: state=${breaker.getState()} result=${JSON.stringify(res)}`);
}

console.log('\n--- 2. Coalescing 3 concurrent identical requests ---');
let upstreamCalls = 0;
const fetchProduct = () =>
  new Promise((resolve) => {
    upstreamCalls += 1;
    setTimeout(() => resolve({ sku: 'SKU-1', price: 42 }), 25);
  });
const coalesced = await Promise.all([
  coalescer.execute('product:SKU-1', fetchProduct),
  coalescer.execute('product:SKU-1', fetchProduct),
  coalescer.execute('product:SKU-1', fetchProduct),
]);
console.log(`Coalesced responses=${coalesced.length}, upstream calls executed=${upstreamCalls}`);

console.log('\n--- 3. Waiting for cooldown and recovery ---');
serviceHealthy = true;
await new Promise((r) => setTimeout(r, 170));
const recovered = await callPaymentService('tx-5');
console.log(`Recovery request: state=${breaker.getState()} result=${JSON.stringify(recovered)}`);

console.log('\n--- 4. Prometheus Metrics Output ---');
console.log(formatPrometheusMetrics('payment-service', metrics.getSnapshot()));
