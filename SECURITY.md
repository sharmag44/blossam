# Security Policy

## Supported Versions

Blossam is currently in the planning / pre-1.0 development phase. Security updates will apply to the latest minor release once published.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report suspected vulnerabilities privately to the maintainers with:
- A clear description of the issue and affected package(s).
- Steps to reproduce or a minimal proof of concept.
- Potential impact assessment.

## Security Principles

- Zero runtime dependencies in the core `blossam` package.
- No sensitive request payloads recorded in errors, events, metrics, or traces.
- npm provenance and trusted publishing via GitHub Actions.
- Target of **0 known high/critical vulnerabilities** for every release.
