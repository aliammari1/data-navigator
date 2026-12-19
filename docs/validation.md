# Validation

## Setup

```bash
bun install
bun run dev:app      # Vite + Tauri dev
bun run setup:hooks  # re-register prek hooks after changing hook types
bun run check:hooks  # run all prek hooks across the repository
```

## Validating TypeScript changes

Choose validation by scope and risk. Large builds and workspace-wide checks are slow — prefer the smallest targeted tests that cover the changed behavior, and treat a full `check` as a merge-time gate, not a per-edit ritual.

- Targeted unit tests: `bunx --cwd apps/data-navigator vitest run <path>...` (batch related selectors in one invocation). Package suites: `bun run --filter @dn/<package> test`.
- Typecheck only the affected lane: `bun run typecheck:app` for `apps/data-navigator`, `bun run typecheck:packages` for `packages/*`. Prefer `bun run check:static` (lint + typecheck) for cross-cutting changes.
- Architecture/dep gates when layering may be affected: `bun run check:architecture`, `bun run check:workspaces`.
- Agent, skill, and documentation changes: `bun run check:docs` validates the root map, internal Markdown links, skill frontmatter, trigger descriptions, references, and argument framing.
- Reuse successful validation while its inputs are unchanged, including when moving into review, commit, or PR creation. Do not re-run broad checks as a completion ritual.
- Dependencies install with Bun only (`packageManager` pins the version) — never npm/yarn/pnpm. Run `bun install` only when dependency inputs change or validation reports missing dependencies. Never share or symlink `node_modules` between worktrees.

## Quality gates

`bun run check` runs the documentation check, workspace checks, static analysis, architecture guard, and test suite. The pre-commit and pre-push hooks run `check:docs` for touched agent and skill files, and Tier 1 CI runs it on every pull request.
