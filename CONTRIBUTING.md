# Contributing to Blossam

Thank you for your interest in contributing to Blossam!

## Prerequisites

- **Node.js** 22+
- **pnpm** 9+

## Getting Started

```bash
pnpm install
pnpm build
pnpm test
```

## Development Workflow

1. Create a feature branch from `main`.
2. Keep changes focused and well-typed.
3. Add or update unit tests (target: 95%+ coverage for core).
4. Ensure the core package (`blossam`) stays **zero runtime dependencies**.
5. Run linting, type-checking, and tests before opening a pull request.
6. Add a changeset if your change affects a published package API.

## Pull Request Guidelines

- Reference the related issue or planning doc where applicable.
- Do not include sensitive payloads or credentials in tests, examples, or logs.
- Keep commits clear and concise.
