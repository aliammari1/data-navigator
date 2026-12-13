# Implementation Plan: Package Ownership Migration

**Branch**: `feat/tauri-migration` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: `specs/002-package-ownership-migration/spec.md`. Spec Kit reports the feature identifier as BRANCH; the actual Git branch remains unchanged.

## Summary

Move complete capability ownership into portable packages, retain product composition in the app, and isolate host implementations under app adapters. Remove `src/features` and `src/platform` only after consumers and tooling migrate. Reuse existing composition and preserve current operations-chat behavior. Deliver through independently reversible capability slices, without changing persisted schemas or product behavior.

## Technical Context

**Language/Version**: TypeScript 6.0.3, Node >=24, pnpm 11.28.2; existing Rust toolchain retained.

**Primary Dependencies**: React 19.2.7, Next.js 16.4.6, Tauri, DuckDB, SQLite, Zustand, ECharts, existing package build tooling and plugin-sdk. No new external dependency is required by this design.

**Storage**: Existing localStorage working copies, SQLite backup/native records, IndexedDB collaboration state, and existing file/OPFS adapters. No schema or key changes.

**Testing**: Vitest, Playwright, existing Rust tests, workspace boundary and external package-consumer tests.

**Target Platform**: Current browser/static-export surface and Tauri desktop; preserve existing capability limitations. Legacy Electron-related surfaces require consumer inventory before retirement.

**Project Type**: Portable capability monorepo with product/runtime shells.

**Performance Goals**: Spec SC-006; capture synthetic same-machine baseline before implementation. No performance improvement is assumed from file movement.

**Constraints**: Local execution, native at edges, no package-to-app imports, no duplicate state owners, no new package cycles, unchanged storage/wire contracts, preserve dirty worktree changes.

**Scale/Scope**: All current feature/platform responsibilities and their consumers, tests, generators, public exports, workers, assets, and dependency rules. Existing packages are the default destinations; one coherent telecom domain package is planned.

## Constitution Check

`.specify/memory/constitution.md` is an unfilled template, so constitutional compliance cannot be certified. Do not ratify it implicitly. The applicable user and AGENTS.md requirements supply the concrete gates below.

| Gate | Pre-research | Post-design |
| --- | --- | --- |
| Portable packages do not import app/native implementation | Required | Enforced by boundary contract and phase 0 rules |
| Existing composition and native engines reused | Required | Existing composition retained; Rust remains execution authority |
| Persistence and compatibility unchanged | Required | Inventory, mixed-import tests, rollback rehearsal specified |
| Small reversible changes; no unrelated feature work | Required | Capability slices with per-slice contraction |
| Synthetic fixtures and scoped verification | Required | Quickstart defines targeted and final checks |

No known design violation of these applicable rules. Implementation gates remain unexecuted; this document is a plan, not evidence that the current code passes them.

## Project Structure

### Documentation (this feature)

`spec.md`, `plan.md`, `research.md`, `data-model.md`, `ownership-map.md`, `contracts/package-boundaries.md`, `quickstart.md`, and `checklists/requirements.md`. Task generation is the next phase; no tasks file is generated here.

### Source Code (target structure)

```text
apps/data-navigator/
  src/app/                 routes, layouts, host providers
  src/composition/         existing product/plugin registration and wiring
  src/adapters/            Tauri/browser/server-specific implementations
  src/workers/             host worker entrypoints and asset wiring
  src-tauri/               existing native execution and persistence
packages/
  analytics/               shared analytical definitions
  visualization/           chart logic, reusable UI and contracts
  ai-assistant/            conversation/operations UI and state
  ai-engine/               portable inference contracts/helpers
  telecom/                 telecom domain and report behavior (new)
  ...                      existing capability owners
```

Use existing package conventions for internal structure and exports. Do not generate empty layers. Product routes, providers, composition, worker entrypoints, and host-specific utilities may remain app-local. The goal is explicit ownership, not an empty application.

## Delivery Sequence

Each row follows expand → migrate → verify → contract. Before any move, inventory that slice's consumers and persisted readers/writers. Expand with public exports and narrowly required host ports; migrate implementation once; retain temporary reexports only as needed; verify both import paths; remove compatibility only after the slice gate passes.

| Phase | Scope and dependencies | Exit evidence |
| --- | --- | --- |
| 0 — Baseline and guardrails | Capture current synthetic workflows, persistence fixtures, dependency graph, current failures, and performance. Correct stale dependency-cruiser package names and native/path coverage. Preserve existing exceptions only where justified. | Actual packages covered; forbidden-import fixtures fail; existing failures explicitly recorded; no weakened rules or new cycles. |
| 1 — Shared ownership and host seams | Depends on 0. Canonical analytics metric/scope/result contracts with ai-assistant compatibility reexports. Extract pure query/chart helpers into existing owners. Classify runtime transport and inject only services required by real consumers. | Built exports work; analytics does not depend back on assistant; old/new contracts and stores retain identity; command and error shapes unchanged. |
| 2 — Visualization pilot | Depends on 1. Move chart state/rendering/customization into visualization. Keep artifact orchestration in assistant. Inject query, save, and worker creation at actual host crossings. | Chart creation/customization/pinning/export and cancellation match baseline; worker protocol/assets, CSS, client directives and external consumer pass. |
| 3 — Assistant and operations | Depends on 2. Move assistant UI, stores, timeline/artifacts and operations application logic to ai-assistant; ai-engine retains portable provider contracts. Bind native adapters in composition. | Streaming/cancel/error/reload, skills display, evidence/scopes/investigations/briefs/saved analyses/refresh parity; Rust remains sole production tool-loop authority. |
| 4 — Telecom domain | Depends on 1 and established host seams; integrate after 3. Move telecom-specific reports, formulas, session state and reusable screens into telecom. Keep generic metric primitives in analytics. Update spec generation destination coherently. | Generated defaults match YAML source; reports and assistant share identical existing definitions; no formula, classification, or stored-state changes. |
| 5 — Remaining capabilities | Depends on pilot patterns. Move import/parser, catalog/folders, settings, collaboration, desktop reusable behavior and documents to their owners. Host routing, auth enforcement, LAN/native transport stay adapters/composition. | Per-capability workflow, restore and rollback proof; plugin enablement/order/activation cleanup preserved. |
| 6 — Final contraction | Depends on every capability passing its gates. Remove remaining shims, aliases, stale paths, dead exports and obsolete rules; retire legacy bridge packages only if consumers are proven absent. | Zero active references to old folders in source/config/tests/generators; both folders removed; all final build/portability/architecture and product smoke gates pass. |

Keep each phase divisible into reviewable capability slices. Do not move all files first and defer boundary repair to the end. The [ownership map](ownership-map.md) determines destinations; the [boundary contract](contracts/package-boundaries.md) defines legal dependencies.

## Acceptance and Traceability

| Requirements | Delivery and proof |
| --- | --- |
| FR-001, FR-011 | Baseline in 0, affected workflow parity in 2–5, final packaged smoke in 6; SC-001 and SC-006 |
| FR-002, FR-005 | Persistence inventory in 0; identity/hydration/mixed imports and rollback per slice; SC-003 and SC-004 |
| FR-003, FR-004, FR-008 | Canonical ownership and adapter seams in 1–5; built consumption and forbidden dependency checks; SC-002 |
| FR-006 | Every phase records prerequisites, evidence and rollback commit range; SC-003 |
| FR-007 | Existing composition reused in 1–5; plugin lifecycle parity |
| FR-009, FR-010 | Per-slice built-consumer checks and final contraction gate in 6; SC-005 |

## Rollback and Contraction

Record a clean slice boundary and its exact diff/commit range during implementation; do not roll back unrelated work or reset the dirty checkout. Revert only the failing slice, restore former exports and wiring, and reopen the same synthetic persisted workspace. Because formats and keys are unchanged, rollback requires no down migration or data restore. A proposed schema change invalidates this premise and must be split into a separately authorized migration.

Compatibility paths forward to the canonical module and instance; they must not allocate stores, attach listeners, or dual-write. Remove a shim only after its source/config/test/generator consumers reach zero and package consumers still resolve supported exports. Folder removal is authorized as future source cleanup after these gates; deleting user data or storage namespaces is outside scope.

## Complexity Tracking

No constitutional exception is asserted. The new telecom package reflects an existing domain rather than a folder-per-package policy. Temporary shims have an explicit removal gate. No generic runtime framework, replacement plugin registry, new service locator, or second agent loop is planned.
