# 07 — Testing & Benchmarking Strategy

## Technology Stack

| Component              | Technology                |
| ---------------------- | ------------------------- |
| Core language          | TypeScript                |
| Build system           | tsup or equivalent        |
| Monorepo               | pnpm workspaces           |
| Unit testing           | Vitest                    |
| Property-based testing | fast-check                |
| Integration testing    | Testcontainers            |
| Benchmarking           | Tinybench                 |
| HTTP load testing      | Autocannon                |
| Code quality           | ESLint, Prettier          |
| Documentation          | TypeDoc, VitePress        |
| Version management     | Changesets                |
| CI/CD                  | GitHub Actions            |
| Publishing             | npm trusted publishing    |
| Distributed storage    | Redis                     |
| Observability          | OpenTelemetry, Prometheus |

## Test Categories

| Test category        | Scenarios                                    |
| -------------------- | -------------------------------------------- |
| Unit tests           | Every policy and state transition            |
| Integration tests    | HTTP, database and Redis failures            |
| Concurrency tests    | Simultaneous requests and half-open probes   |
| Property-based tests | State machine invariants                     |
| Stress tests         | High concurrency and sustained traffic       |
| Memory tests         | Timer cleanup, queue growth, listener leaks  |
| Cancellation tests   | Abort during execution, retry and queueing   |
| Distributed tests    | Multiple processes and Redis outages         |
| Chaos tests          | Network interruptions and dependency crashes |
| Compatibility tests  | Supported Node.js versions, ESM and CJS      |

## Acceptance Targets

- **Core test coverage:** 95%+
- **Runtime dependencies (core):** 0
- **In-memory overhead:** < 1 ms
- **Known high/critical vulnerabilities:** 0
