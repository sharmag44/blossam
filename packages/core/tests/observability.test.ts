import { describe, expect, it } from 'vitest';
import { BlossamEventBus, MetricsCollector } from '../src/index.js';

describe('BlossamEventBus', () => {
  it('emits events and supports unsubscribing', () => {
    const bus = new BlossamEventBus();
    const received: string[] = [];

    const off = bus.on('circuit.open', (payload) => {
      received.push(payload.policy);
    });

    bus.emit('circuit.open', { policy: 'payments', timestamp: 1 });
    off();
    bus.emit('circuit.open', { policy: 'orders', timestamp: 2 });

    expect(received).toEqual(['payments']);
  });
});

describe('MetricsCollector', () => {
  it('tracks counts and average latency', () => {
    const metrics = new MetricsCollector();
    metrics.recordSuccess(100);
    metrics.recordFailure(200);
    metrics.recordRejection();

    expect(metrics.getSnapshot()).toEqual({
      totalRequests: 3,
      successes: 1,
      failures: 1,
      rejections: 1,
      averageLatencyMs: 150,
    });
  });
});
