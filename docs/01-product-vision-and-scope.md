# 01 — Product Vision & Scope

## Product Vision

Blossam is a lightweight, production-ready resilience toolkit for JavaScript and TypeScript designed to be a competitive alternative to Opossum, Cockatiel, and Java's Resilience4j.

| Attribute           | Specification                                 |
| ------------------- | --------------------------------------------- |
| Package name        | `blossam` (proposed)                          |
| Language            | TypeScript                                    |
| License             | MIT                                           |
| Runtime             | Node.js 22+                                   |
| Module support      | ESM and CommonJS                              |
| Core dependencies   | Zero                                          |
| Architecture        | Modular, composable policies                  |
| Framework support   | NestJS, Express, Fastify, Next.js server-side |
| Distributed support | Redis adapter                                 |
| Target users        | Backend, full-stack and DevOps engineers      |

## Problems Blossam Solves

| Problem                        | Blossam solution               |
| ------------------------------ | ------------------------------ |
| External API unavailable       | Circuit breaker                |
| Temporary network failure      | Retry                          |
| Slow API responses             | Timeout                        |
| Too many concurrent requests   | Bulkhead                       |
| API request limits             | Rate limiter                   |
| Service unavailable            | Fallback                       |
| Repeated expensive requests    | Request coalescing             |
| Multiple application instances | Distributed state              |
| Retry storms                   | Exponential backoff and jitter |
| Difficult production debugging | Events, metrics and tracing    |
| Overloaded dependencies        | Load shedding                  |

## Competitive Differentiation

| Capability              | Opossum              | Cockatiel            | Blossam target    |
| ----------------------- | -------------------- | -------------------- | ----------------- |
| Circuit breaker         | Yes                  | Yes                  | Yes               |
| Retry policies          | External             | Yes                  | Yes               |
| Bulkhead                | Limited              | Yes                  | Yes               |
| Rate limiting           | External             | External             | Yes               |
| Distributed Redis state | External             | External             | Yes               |
| Request coalescing      | Yes                  | Not a core policy    | Yes               |
| Fluent configuration    | Limited              | Policy composition   | Yes               |
| NestJS integration      | External             | External             | Dedicated adapter |
| OpenTelemetry           | Integration required | Integration required | Dedicated adapter |
| Load shedding           | Limited              | Limited              | Planned           |
| Zero core dependencies  | Yes                  | Yes                  | Target            |

> Note: Competitor comparisons are preliminary and must be verified against their latest releases before publishing marketing material.

## Engineering Targets

| Metric                              | Target |
| ----------------------------------- | ------ |
| Core test coverage                  | 95%+   |
| Core runtime dependencies           | 0      |
| In-memory overhead                  | < 1 ms |
| Known high/critical vulnerabilities | 0      |

These are engineering targets, not measured results.
