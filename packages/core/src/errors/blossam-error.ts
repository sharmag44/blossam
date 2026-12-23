export interface BlossamErrorOptions {
  readonly code: string;
  readonly policy?: string | undefined;
  readonly retryable?: boolean | undefined;
  readonly cause?: unknown;
  readonly metadata?: Record<string, unknown> | undefined;
}

export class BlossamError extends Error {
  public readonly code: string;
  public readonly policy: string | undefined;
  public readonly retryable: boolean;
  public readonly metadata: Record<string, unknown> | undefined;

  constructor(message: string, options: BlossamErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = this.constructor.name;
    this.code = options.code;
    this.policy = options.policy;
    this.retryable = options.retryable ?? false;
    this.metadata = options.metadata;
  }
}

export class CircuitOpenError extends BlossamError {
  constructor(policy?: string, metadata?: Record<string, unknown>) {
    super(`Circuit breaker${policy ? ` "${policy}"` : ''} is OPEN`, {
      code: 'BLOSSAM_CIRCUIT_OPEN',
      policy,
      retryable: false,
      metadata,
    });
  }
}

export class HalfOpenLimitError extends BlossamError {
  constructor(policy?: string, metadata?: Record<string, unknown>) {
    super(`Circuit breaker${policy ? ` "${policy}"` : ''} half-open call limit reached`, {
      code: 'BLOSSAM_HALF_OPEN_LIMIT',
      policy,
      retryable: false,
      metadata,
    });
  }
}

export class TimeoutError extends BlossamError {
  constructor(durationMs: number, policy?: string, cause?: unknown) {
    super(`Operation timed out after ${durationMs}ms`, {
      code: 'BLOSSAM_TIMEOUT',
      policy,
      retryable: true,
      cause,
      metadata: { durationMs },
    });
  }
}

export class RetryExhaustedError extends BlossamError {
  constructor(attempts: number, policy?: string, cause?: unknown) {
    super(`Retry attempts exhausted after ${attempts} attempts`, {
      code: 'BLOSSAM_RETRY_EXHAUSTED',
      policy,
      retryable: false,
      cause,
      metadata: { attempts },
    });
  }
}

export class BulkheadRejectedError extends BlossamError {
  constructor(policy?: string, metadata?: Record<string, unknown>) {
    super(`Bulkhead${policy ? ` "${policy}"` : ''} rejected the execution`, {
      code: 'BLOSSAM_BULKHEAD_REJECTED',
      policy,
      retryable: false,
      metadata,
    });
  }
}

export class RateLimitExceededError extends BlossamError {
  constructor(policy?: string, metadata?: Record<string, unknown>) {
    super(`Rate limit${policy ? ` for "${policy}"` : ''} exceeded`, {
      code: 'BLOSSAM_RATE_LIMIT_EXCEEDED',
      policy,
      retryable: true,
      metadata,
    });
  }
}

export class QueueTimeoutError extends BlossamError {
  constructor(queueTimeoutMs: number, policy?: string) {
    super(`Timed out waiting in queue after ${queueTimeoutMs}ms`, {
      code: 'BLOSSAM_QUEUE_TIMEOUT',
      policy,
      retryable: false,
      metadata: { queueTimeoutMs },
    });
  }
}

export class FallbackError extends BlossamError {
  constructor(message: string, policy?: string, cause?: unknown) {
    super(message, {
      code: 'BLOSSAM_FALLBACK_ERROR',
      policy,
      retryable: false,
      cause,
    });
  }
}

export class OperationAbortedError extends BlossamError {
  constructor(policy?: string, cause?: unknown) {
    super(`Operation${policy ? ` "${policy}"` : ''} was aborted`, {
      code: 'BLOSSAM_OPERATION_ABORTED',
      policy,
      retryable: false,
      cause,
    });
  }
}

export class StateStoreError extends BlossamError {
  constructor(message: string, policy?: string, cause?: unknown) {
    super(message, {
      code: 'BLOSSAM_STATE_STORE_ERROR',
      policy,
      retryable: true,
      cause,
    });
  }
}

export class ConfigurationError extends BlossamError {
  constructor(message: string, policy?: string) {
    super(message, {
      code: 'BLOSSAM_CONFIGURATION_ERROR',
      policy,
      retryable: false,
    });
  }
}
