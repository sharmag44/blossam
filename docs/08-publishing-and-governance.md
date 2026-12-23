# 08 — Publishing & Governance

## npm Publishing Strategy

Keep integrations separate so developers only install what they need.

| Package                  | Responsibility                |
| ------------------------ | ----------------------------- |
| `blossam`                | Core resilience toolkit       |
| `@blossam/redis`         | Distributed state             |
| `@blossam/nestjs`        | NestJS decorators and modules |
| `@blossam/express`       | Express middleware            |
| `@blossam/fastify`       | Fastify plugin                |
| `@blossam/prometheus`    | Metrics exporter              |
| `@blossam/opentelemetry` | Distributed tracing           |

### Installation Experience

```bash
npm install blossam
```

Optional integrations:

```bash
npm install @blossam/redis
npm install @blossam/nestjs
```

## Release & Provenance Practices

- **Semantic versioning** managed with Changesets.
- **Automated changelogs** generated per release.
- **npm provenance and trusted publishing** via GitHub Actions.
- **License:** MIT.
- **Package/scope availability:** Must be verified on npm before Phase 1 completes.
