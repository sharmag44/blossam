export interface BlossamMetricsSnapshot {
  readonly totalRequests: number;
  readonly successes: number;
  readonly failures: number;
  readonly rejections: number;
  readonly averageLatencyMs: number;
}

/**
 * Formats a Blossam metrics snapshot in Prometheus text exposition format.
 */
export function formatPrometheusMetrics(
  policyName: string,
  snapshot: BlossamMetricsSnapshot
): string {
  const label = `policy="${policyName.replace(/"/g, '\\"')}"`;
  return [
    `blossam_requests_total{${label}} ${snapshot.totalRequests}`,
    `blossam_requests_success_total{${label}} ${snapshot.successes}`,
    `blossam_requests_failure_total{${label}} ${snapshot.failures}`,
    `blossam_requests_rejected_total{${label}} ${snapshot.rejections}`,
    `blossam_request_latency_avg_ms{${label}} ${snapshot.averageLatencyMs}`,
  ].join('\n');
}
