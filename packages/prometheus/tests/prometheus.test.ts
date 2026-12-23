import { describe, expect, it } from 'vitest';
import { formatPrometheusMetrics } from '../src/index.js';

describe('@blossam/prometheus', () => {
  it('formats metrics in Prometheus exposition format', () => {
    const output = formatPrometheusMetrics('payment', {
      totalRequests: 10,
      successes: 8,
      failures: 1,
      rejections: 1,
      averageLatencyMs: 42,
    });
    expect(output).toContain('blossam_requests_total{policy="payment"} 10');
    expect(output).toContain('blossam_request_latency_avg_ms{policy="payment"} 42');
  });
});
