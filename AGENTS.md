# Data Navigator agent guide

Data Navigator is a local-first data analysis platform built as a Bun/Turborepo monorepo (Bun >=1.4.5, package manager `bun@1.4.5`): a Vite renderer inside a Tauri shell, backed by an in-process DuckDB query engine and a shared portable capability-package layer.

**Read this file like a map.** Detail lives in `docs/`; app-specific guidance lives in `apps/data-navigator/AGENTS.md`. Keep this file under 150 lines.

## Map

- [Architecture](docs/architecture.md) — root folders, core invariants, where code lives
- [Validation](docs/validation.md) — setup, targeted checks, hooks, and quality gates
- [Standards](docs/standards.md) — coding conventions, UI rules, testing and change discipline
- [Public content](docs/public-content.md) — what must never be published
- [Agent and skill configuration](docs/agents.md) — AGENTS and skill layout and authoring rules
- [README](README.md) — setup, features, commands, distribution
- [Telecom configuration](apps/data-navigator/docs/telecom-configuration.md) — runtime overrides and spec sync

## Invariants

- Portable packages in `packages/*` must never import native or runtime-specific modules.
- Install dependencies with Bun only (`bun install`); never npm, yarn, or pnpm.
- Keep credentials, personal or customer data, real telecom datasets, and internal aggregate metrics out of this public repository.
- Agent, skill, and documentation changes must pass `bun run check:docs`.

## Quick start

```bash
bun install
bun run dev:app
bun run check:docs
```
