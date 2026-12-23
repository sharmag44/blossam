export interface SpanLike {
  setAttribute(key: string, value: string | number | boolean): void;
  recordException?(error: unknown): void;
  end(): void;
}

export interface TracerLike {
  startActiveSpan<T>(name: string, fn: (span: SpanLike) => Promise<T>): Promise<T>;
}

export async function traceExecution<T>(
  tracer: TracerLike,
  policyName: string,
  fn: () => Promise<T>
): Promise<T> {
  return tracer.startActiveSpan(`blossam.${policyName}`, async (span) => {
    span.setAttribute('blossam.policy', policyName);
    try {
      const result = await fn();
      span.setAttribute('blossam.outcome', 'success');
      return result;
    } catch (error) {
      span.setAttribute('blossam.outcome', 'failure');
      span.recordException?.(error);
      throw error;
    } finally {
      span.end();
    }
  });
}
