/**
 * Immutable snapshot of collected request counts and average latency.
 */
export interface MetricsSnapshot {
  /** Total number of recorded requests (successes + failures + rejections). */
  readonly totalRequests: number;
  /** Number of successful executions. */
  readonly successes: number;
  /** Number of failed executions. */
  readonly failures: number;
  /** Number of rejected executions (e.g. open circuit or full bulkhead). */
  readonly rejections: number;
  /** Mean latency (ms) across recorded successes and failures. */
  readonly averageLatencyMs: number;
}

/**
 * Lightweight in-memory collector for request outcomes and average latency.
 */
export class MetricsCollector {
  private successes = 0;
  private failures = 0;
  private rejections = 0;
  private totalLatencyMs = 0;
  private latencySamples = 0;

  /**
   * Records a successful execution and its duration in milliseconds.
   */
  public recordSuccess(durationMs: number): void {
    this.successes += 1;
    this.totalLatencyMs += durationMs;
    this.latencySamples += 1;
  }

  /**
   * Records a failed execution and its duration in milliseconds.
   */
  public recordFailure(durationMs: number): void {
    this.failures += 1;
    this.totalLatencyMs += durationMs;
    this.latencySamples += 1;
  }

  /**
   * Records a rejected execution (without adding a latency sample).
   */
  public recordRejection(): void {
    this.rejections += 1;
  }

  /**
   * Returns a point-in-time {@link MetricsSnapshot} of the collected counters.
   */
  public getSnapshot(): MetricsSnapshot {
    const totalRequests = this.successes + this.failures + this.rejections;
    return {
      totalRequests,
      successes: this.successes,
      failures: this.failures,
      rejections: this.rejections,
      averageLatencyMs:
        this.latencySamples > 0 ? this.totalLatencyMs / this.latencySamples : 0,
    };
  }

  /**
   * Resets all collected counters and latency totals to zero.
   */
  public reset(): void {
    this.successes = 0;
    this.failures = 0;
    this.rejections = 0;
    this.totalLatencyMs = 0;
    this.latencySamples = 0;
  }
}
