export interface ExecutionContext {
  readonly policyName: string;
  readonly signal?: AbortSignal;
  readonly startedAt: number;
  readonly attempt?: number;
  readonly metadata?: Record<string, unknown>;
}
