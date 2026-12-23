# 04 — Error Handling & Observability

## Error Hierarchy

All errors inherit from `BlossamError` so developers can reliably handle distinct failure conditions.

```plaintext
BlossamError
├── CircuitOpenError
├── HalfOpenLimitError
├── TimeoutError
├── RetryExhaustedError
├── BulkheadRejectedError
├── RateLimitExceededError
├── QueueTimeoutError
├── FallbackError
├── OperationAbortedError
├── StateStoreError
└── ConfigurationError
```

### Error Contract

Every error should expose:
- A stable error `code`
- `policy` name
- Original `cause` (where applicable)
- `retryable` boolean flag
- Relevant execution metadata

## Event Catalog

| Event                | Description                  |
| -------------------- | ---------------------------- |
| `circuit.open`       | Circuit transitioned to open |
| `circuit.close`      | Circuit recovered            |
| `circuit.halfOpen`   | Recovery testing started     |
| `execution.success`  | Operation completed          |
| `execution.failure`  | Operation failed             |
| `execution.rejected` | Operation blocked            |
| `retry.attempt`      | Retry scheduled              |
| `timeout.exceeded`   | Deadline exceeded            |
| `fallback.executed`  | Fallback invoked             |
| `bulkhead.rejected`  | Capacity exceeded            |

## Metrics & Tracing

- Export metrics through optional `@blossam/prometheus` and `@blossam/opentelemetry` packages.
- Core package emits structured events and lightweight counters/timings with zero external dependencies.
- **Privacy & Cardinality rules:**
  - Never record sensitive request payloads in events, errors, or spans.
  - Avoid unbounded metric labels (e.g., raw URLs with IDs, user IDs).
