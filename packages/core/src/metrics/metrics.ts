export interface MetricsSnapshot {
  readonly totalRequests: number;
  readonly successes: number;
  readonly failures: number;
  readonly rejections: number;
  readonly averageLatencyMs: number;
}

export class MetricsCollector {
  private successes = 0;
  private failures = 0;
  private rejections = 0;
  private totalLatencyMs = 0;
  private latencySamples = 0;

  public recordSuccess(durationMs: number): void {
    this.successes += 1;
    this.totalLatencyMs += durationMs;
    this.latencySamples += 1;
  }

  public recordFailure(durationMs: number): void {
    this.failures += 1;
    this.totalLatencyMs += durationMs;
    this.latencySamples += 1;
  }

  public recordRejection(): void {
    this.rejections += 1;
  }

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

  public reset(): void {
    this.successes = 0;
    this.failures = 0;
    this.rejections = 0;
    this.totalLatencyMs = 0;
    this.latencySamples = 0;
  }
}
