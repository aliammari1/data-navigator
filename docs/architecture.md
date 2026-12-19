# Architecture

Data Navigator is a local-first data analysis platform built as a Bun/Turborepo monorepo (Bun >=1.4.5, package manager `bun@1.4.5`). The app is a Vite renderer inside a Tauri shell, backed by an in-process DuckDB query engine and a shared portable capability-package layer.

## Root folders

- `apps/data-navigator/`: The product — Vite renderer (`src/`), Tauri shell and Rust integrations (`src-tauri/`), tests (`tests/`), and the declarative Tunisie Télécom V4.4 spec (`telecom-spec.config.yaml`, loaded via `c12` and synced to `packages/telecom/src/domain/telecom-spec-default.ts` via `bun run --filter @dn/data-navigator telecom:spec:sync`). Per-package guidance lives in `apps/data-navigator/AGENTS.md` and takes precedence for code under that directory.
- `packages/`: Portable capability packages (`@dn/*`) — `core`, `ui`, `data-engine`, `data-import`, `data-catalog`, `analytics`, `visualization`, `ai-engine`, `ai-assistant`, `collaboration`, `storage`, `settings`, `documents`, `desktop`, `desktop-bridge`, `plugin-sdk`. Portable packages must never import native or runtime-specific modules (`@tauri-apps/*`, `@duckdb/node-api`, `better-sqlite3`, `node-llama-cpp`) — enforced by Turborepo boundaries (`turbo boundaries`) and the architecture guard (`apps/data-navigator/scripts/check-architecture.mjs`).
- `tooling/`: Workspace generators, release tooling, monorepo test suites.

## Core architecture

- **Portable core, runtime shells** — shared types/logic live in `packages/*`; the Vite renderer, Tauri shell, and workers are thin shells over them.
- **Contribution model** — features register through `packages/plugin-sdk` and the `packages/*/src/plugin/` surface instead of ad-hoc imports.
- **Cross-platform rendering** — the same UI runs in the Vite web shell and the Tauri shell; never assume Tauri-only APIs in `packages/*` or renderer code.
- **Native at the edges** — DuckDB, SQLite, and the local model already run natively (`@duckdb/node-api`, `better-sqlite3`, and the Rust llama runtime). Do not re-implement what a native engine already does.

## Finding related code

1. **Semantic search first**: Use file search for general concepts across `apps/` and `packages/`.
2. **Grep for exact strings**: Use grep for error messages, SQL fragments, channel names, or specific function names.
3. **Follow imports**: Check what files import the module you are touching and what it re-exports.
4. **Check test files**: Existing `tests/` and `packages/*/tests/` suites reveal usage patterns and expected behavior.
