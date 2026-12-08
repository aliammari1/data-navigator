# Data Navigator Copilot Instructions

## Project Overview

Data Navigator is a local-first data analysis platform built as a pnpm/Turborepo monorepo (Node >=24, pnpm 11.28.2). The app is a Vite renderer inside a Tauri shell, backed by an in-process DuckDB query engine and a shared portable capability-package layer.

### Root folders

- `apps/data-navigator/`: The product — Vite renderer (`src/`), Tauri shell and Rust integrations (`src-tauri/`), tests (`tests/`), Playwright/e2e surface, and the declarative Tunisie Télécom V4.4 spec (`telecom-spec.config.yaml`, loaded via `c12` and synced to `packages/telecom/src/domain/telecom-spec-default.ts` via `pnpm --filter @dn/data-navigator run telecom:spec:sync`). Per-package guidance lives in `apps/data-navigator/AGENTS.md` and takes precedence for code under that directory.
- `packages/`: Portable capability packages (`@dn/*`) — `core`, `ui`, `data-engine`, `data-import`, `data-catalog`, `analytics`, `visualization`, `ai-engine`, `ai-assistant`, `collaboration`, `storage`, `settings`, `documents`, `desktop`, `electron-bridge`, `plugin-sdk`. Portable packages must never import native, Electron, or Tauri runtimes (`electron`, `@tauri-apps/*`, `@duckdb/node-api`, `better-sqlite3`, `node-llama-cpp`) — enforced by `.dependency-cruiser.js`.
- `tooling/`: Workspace generators, release tooling, monorepo test suites.

### Core architecture

- **Portable core, runtime shells** — shared types/logic live in `packages/*`; the Vite renderer, Tauri shell, and workers are thin shells over them.
- **Contribution model** — features register through `packages/plugin-sdk` and the `packages/*/src/plugin/` surface instead of ad-hoc imports.
- **Cross-platform rendering** — the same UI runs in the Vite web shell and the Tauri shell; never assume Tauri-only APIs in `packages/*` or renderer code.
- **Native at the edges** — DuckDB, SQLite, and the local model already run natively (`@duckdb/node-api`, `better-sqlite3`, and the Rust llama runtime). Do not re-implement what a native engine already does.

### Finding related code

1. **Semantic search first**: Use file search for general concepts across `apps/` and `packages/`.
2. **Grep for exact strings**: Use grep for error messages, SQL fragments, channel names, or specific function names.
3. **Follow imports**: Check what files import the module you are touching and what it re-exports.
4. **Check test files**: Existing `tests/` and `packages/*/tests/` suites reveal usage patterns and expected behavior.

## Setup

```bash
pnpm install
pnpm run dev:app      # Vite + Tauri dev
pnpm run setup:hooks  # re-register prek hooks after changing hook types
pnpm run check:hooks  # run all prek hooks across the repository
```

## Validating TypeScript Changes

Choose validation by scope and risk. Large builds and workspace-wide checks are slow — prefer the smallest targeted tests that cover the changed behavior, and treat a full `check` as a merge-time gate, not a per-edit ritual.

- Targeted unit tests: `pnpm --filter @dn/data-navigator exec vitest run <path>...` (batch related selectors in one invocation). Package suites: `pnpm --filter @dn/<package> run test`.
- Typecheck only the affected lane: `pnpm run typecheck:app` for `apps/data-navigator`, `pnpm run typecheck:packages` for `packages/*`. Prefer `pnpm run check:static` (lint + typecheck) for cross-cutting changes.
- Architecture/dep gates when layering may be affected: `pnpm run check:architecture`, `pnpm run check:deps`, `pnpm run check:workspaces`.
- Reuse successful validation while its inputs are unchanged, including when moving into review, commit, or PR creation. Do not re-run broad checks as a completion ritual.
- Dependencies install with pnpm only (`packageManager` pins the version) — never npm/yarn. Run `pnpm install` only when dependency inputs change or validation reports missing dependencies. Never share or symlink `node_modules` between worktrees.
- e2e: `pnpm run test:e2e` (Playwright) and the native Tauri WebDriver suite for shell behavior; keep these for user-visible flows, not unit concerns.

## Coding Guidelines

### Markdown

- Do not hard-wrap Markdown prose to a fixed line width. Keep each paragraph on one source line and let the editor or renderer wrap it naturally. Preserve structural line breaks in lists, tables, code blocks, and intentional Markdown hard breaks.

### Indentation

- 2 spaces, double quotes, semicolons, trailing commas — enforced by `biome.json`. Run `pnpm run lint` / `pnpm run format` instead of hand-formatting.

### Naming Conventions

- Use PascalCase for `type` and component names
- Use camelCase for `function` and `method` names
- Use camelCase for `property` names and `local variables`
- Use whole words in names when possible
- Branches and commit scopes follow Conventional Commits (`type/scope` where scope is the codebase area) — no versions, spec codes, or usernames in branch/file/scope names

### Types

- Do not export `types` or `functions` unless you need to share them across multiple components
- Do not introduce new `types` or `values` to the global namespace

### Comments

- Use JSDoc style comments for exported `functions`, `interfaces`, `enums`, and `classes`

### Strings

- User-visible copy uses double quotes and stays local to the component
- Formatted messages use the component's existing copy pattern with placeholders — no string concatenation

### UI labels

- Use title-style capitalization for buttons, menu items, and tabs (each word capitalized)
- Don't capitalize prepositions of four or fewer letters unless it's the first or last word (e.g. "in", "with", "for")

### Designing UI

- When creating, editing, or reviewing any visual surface, reason in **design terms, not pixels**: name the **feeling** (Calm, Focused, Consistent, Delightful), find the **principle** it breaks, then reach for the **move** (token/tier/ramp) that restores it. Reuse design-system tokens (`packages/ui`, Tailwind) instead of inventing spacing, radii, or colors.

### Style

- Use arrow functions for callbacks over anonymous function expressions
- Only surround arrow function parameters when necessary:
  ```typescript
  x => x + x
  (x, y) => x + y
  ```
- Always surround loop and conditional bodies with curly braces
- Open curly braces always go on the same line as whatever necessitates them
- Whenever possible, in top-level scopes, use `export function x(…) {…}` instead of `export const x = (…) => {…}` — the `function` keyword gives better stack traces when debugging

## Code Quality

- Prefer `async` and `await` over `Promise` and `then` calls
- Don't add tests to the wrong test suite (e.g., adding to the end of a file instead of inside the relevant suite)
- Look for existing test patterns before creating new structures
- Use `describe` and `test` consistently with existing patterns
- Prefer regex capture groups with names over numbered capture groups
- If you create any temporary new files, scripts, or helper files for iteration, clean up these files by removing them at the end of the task
- Never duplicate imports. Always reuse existing imports if they are present
- When removing an import, do not leave behind blank lines where the import was. Keep the surrounding code compact
- Do not use `any` or `unknown` as the type for variables, parameters, or return values unless absolutely necessary. If they need type annotations, define proper types or interfaces
- Do not duplicate code. Always look for existing utility functions, helpers, or patterns in the codebase before implementing new functionality. Reuse and extend existing code whenever possible
- Service dependencies MUST be declared in constructors and MUST NOT be accessed through a service locator at any other point in time
- You MUST NOT use storage keys of another component only to make changes to that component. Come up with a proper API to change another component
- Avoid using `bind()`, `call()` and `apply()` solely to control `this` or partially apply arguments; prefer arrow functions or closures to capture the necessary context, and use these methods only when required by an API or interoperability
- Avoid using events to drive control flow between components. Instead, prefer direct method calls or service interactions to ensure clearer dependencies and easier traceability of logic. Events should be reserved for broadcasting state changes or notifications rather than orchestrating behavior across components

## Public Content

This repository is public: pull requests, issues, comments, reviews, commit messages, tests, and documentation are all visible.

- Don't include confidential information: credentials or tokens, personal or customer data, real telecom datasets, generated DuckDB/parquet dumps, pairing codes, or data from internal sources such as telemetry queries, experiment scorecards, and cost reports
- Aggregates derived from real data (volumes, amounts, counts, rates) are confidential too — describe conclusions qualitatively in PR/commit text. Numbers you measured yourself (tests, benchmarks, synthetic fixtures) are fine as long as they aren't cost figures
- Fixtures must be synthetic and deterministic (see `scripts/generate-telecom-*.mjs`); never add a real extract as a test fixture
- Check the text of a pull request, issue, comment or commit message against these rules before you publish it. Commit messages can't be changed after they are merged

## Learnings

- Minimize the amount of assertions in tests. Prefer one snapshot-style equality check over multiple precise assertions, as they are much more difficult to understand and to update
- Do not stub a global object or use `any` casts to install fakes in tests. Instead, make the dependency injectable: add an optional parameter on the production class that defaults to the real implementation, and have the test pass a fake that implements the real interface
- Keep diffs small, reviewable, and reversible. Prefer deletion, existing utilities, and existing patterns before new abstractions; add dependencies only when explicitly requested
- Verify with lint, typecheck, and tests after changes; final reports include changed files, simplifications, and remaining risks

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
