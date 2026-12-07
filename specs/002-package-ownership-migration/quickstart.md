# Validation Guide

This guide is for implementation; no application build or migration is performed by creating the plan.

## Prerequisites

Use the pinned Node >=24 / pnpm 11.28.2 setup and existing native build prerequisites. Preserve current worktree edits. Run `pnpm install` only if dependency inputs change or dependencies are missing. Read app AGENTS.md and relevant installed Next.js guides before changing renderer code.

## Per-Slice Proof

1. Record the current revision/diff and known failures. Capture synthetic baseline fixtures for the affected workflows and the [persistence invariants](data-model.md). Record exact readers, writers and dependency edges.
2. Run the affected existing package/app tests before moving code. After migration, run those same selectors and add only meaningful boundary, identity or compatibility checks missing from existing coverage.
3. Import the capability through its built public export. In the app, exercise old and new imports together while compatibility remains: shared state, one action/write, correct cleanup and no duplicated listeners.
4. Reopen pre-migration synthetic work; modify it, restart and verify it. Revert only the slice in an isolated checkout and reopen both old and newly saved fixtures without converting data.
5. Exercise browser supported behavior/fallback and packaged Tauri behavior. Verify disabled plugins and failed activation cleanup where affected.
6. Record measured results and the rollback reference. Contract only after the slice passes; do not delete user data to make a test pass.

## Commands by Scope

Run from the repository root. The following scripts exist at planning time; re-check package selectors when implementing.

```bash
pnpm --filter @dn/visualization run test
pnpm --filter @dn/ai-assistant run test
pnpm run typecheck:packages
pnpm run typecheck:app
pnpm run check:architecture
pnpm run check:deps:packages
pnpm run check:workspaces
pnpm run build:packages
pnpm run check:portability
```

Use only affected package tests/typecheck lanes per slice; use `pnpm --filter @dn/data-navigator exec vitest run` with explicit affected test paths for app tests. For cross-cutting edits use `pnpm run check:static`. Run native tests only if native contracts/code are affected, using the repository's existing Rust suite.

Final contraction requires the complete relevant merge gates, including `pnpm run check:deps`, `pnpm run test:packages`, `pnpm run test:app`, `pnpm run test:e2e`, and `pnpm run desktop:build`, plus the architecture/workspace/portability gates above. Reuse passing results when inputs are unchanged. There is no current `test:e2e:electron` script; use the actual Tauri host.

## Product Scenarios

| Surface | Synthetic parity scenario |
| --- | --- |
| Visualization pilot | Create category counts and numeric aggregates, customize labels/type, pin/unpin, filter, export, cancel an active worker, reload; verify unchanged values and layout/accessibility. |
| Assistant/operations | Stream narration/tool/artifacts, cancel/error, reload rich parts, open evidence/scope, investigation, brief, saved analysis and refresh; verify ordering, revisions and capability errors. |
| Telecom | Regenerate defaults from YAML, compare deterministic reports and metric outputs, restore session, verify assistant report context. |
| Import/catalog/settings | Import fixture, select dataset, organize folders, change settings and restart; verify identities, backup precedence and no extra writes. |
| Collaboration/desktop | Restore synthetic room/session, enforce existing authorization, open/close windows, disable a plugin and simulate activation failure; verify cleanup and unchanged registration behavior. |
| Packaging | Load a built package externally; run static output and packaged desktop offline; verify chart worker/assets, CSS and client/server module separation. |

For SC-006, use the same machine, production build mode, synthetic data and scripted actions for baseline/candidate. Measure five runs each of startup-to-ready, chart-action-to-render and chat-submit-to-first-visible-event with fixed model/settings (or identical deterministic transport for UI-only measurements). Compare medians; do not confuse model variability with package overhead. Record measurement method and environment. Investigate any >10% regression before contraction.

Expected completion: all affected parity scenarios and final gates pass, no new dependency cycles/native leaks, no duplicate store identity, no active reference to retired folders, unchanged saved formats, and a successful rollback rehearsal. Known pre-existing failures must be reported explicitly and cannot be relabeled as passing migration evidence.
