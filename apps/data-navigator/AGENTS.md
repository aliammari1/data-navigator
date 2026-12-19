# Data Navigator App Guide

`apps/data-navigator/` is the product application:

- `src/` — Vite renderer, including routes, features, adapters, workers, and shared UI code.
- `src-tauri/` — Tauri 2 Rust shell, native storage/model/IPC integrations, and bundled Moudir skills.
- `tests/` — Vitest suites for renderer, shared logic, and native bridges.
- `scripts/` — app maintenance, architecture checks, fixture generation, and release scripts.
- `telecom-spec.config.yaml` — source for the bundled Tunisie Télécom V4.4 spec.
- `docs/telecom-configuration.md` — runtime override behavior and spec sync details.

Root conventions and validation guidance live in `../..` via [AGENTS.md](../../AGENTS.md), [architecture](../../docs/architecture.md), [validation](../../docs/validation.md), and [standards](../../docs/standards.md).

## Commands (from the repository root)

- Dev app: `bun run dev:app`; renderer only: `bun run dev:web`
- Typecheck: `bun run --cwd apps/data-navigator typecheck`
- Targeted tests: `bunx --cwd apps/data-navigator vitest run tests/<path>...`
- App suite: `bun run --cwd apps/data-navigator test`
- Architecture guard: `bun run --cwd apps/data-navigator check:architecture`
- Dead-code audit: `bun run --cwd apps/data-navigator check:deadcode`
- Telecom spec sync: `bun run --filter @dn/data-navigator telecom:spec:sync`

## App-specific rules

- Keep renderer and web-shell compatibility: put platform access behind the existing adapter/composition layers rather than assuming Tauri-only APIs in components.
- Keep shared logic in `packages/*`; do not move portable capability logic into the renderer shell.
- After editing `telecom-spec.config.yaml`, run the telecom spec sync and keep `packages/telecom/src/domain/telecom-spec-default.ts` generated, never hand-edited.
- Generated desktop IPC bindings under `src/adapters/desktop/bindings/` are refreshed by the Rust binding-export test; do not edit them by hand.
- Moudir runtime skills live in `src-tauri/skills/` and are embedded via `moudir_skills.rs`. Read `src-tauri/skills/README.md` and update the Rust embed entries, `read_skill` allowlists, and tests together.
- Add tests to the existing suites under `tests/` that match the code you touch; follow the testing and change discipline in [standards](../../docs/standards.md).
