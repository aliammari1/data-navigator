---
description: "Dependency-ordered implementation task breakdown for Package Ownership Migration (Phases 0–6)"
---

# Tasks: Package Ownership Migration

**Input**: Design documents from `specs/002-package-ownership-migration/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `ownership-map.md`, `contracts/package-boundaries.md`, `quickstart.md`, `checklists/requirements.md`)

**Prerequisites**: Node >=24, pnpm 11.28.2, existing branch `feat/tauri-migration` with all unrelated dirty work preserved. Do not run `pnpm install` unless dependency inputs change or validation reports missing dependencies. Do not ratify `.specify/memory/constitution.md` implicitly.

**Execution Model**: This breakdown covers the full Phase 0–6 migration and is structured for bounded, parallel-safe execution by subsequent workers. Each capability slice follows **expand → migrate → verify → contract** with explicit file ownership, dependency gates, scoped validation, storage invariants, and rollback rehearsal. No schema, key, formula, prompt, or wire-contract changes are permitted.

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Parallelizable (disjoint file ownership, no dependency on incomplete tasks in the same wave)
- **[Story]**: User story traceability for delivery phases (`[US1]`, `[US2]`, `[US3]`). Setup/Guardrails (Phase 0), Foundational Seams (Phase 1), and Final Contraction (Phase 6) omit `[Story]` labels per Spec Kit rules.
- Every task cites exact repository-relative file paths verified against the current source tree.

---

## Phase 0: Baseline and Guardrails (Setup Prerequisites)

**Purpose**: Establish synthetic baselines, persistence reader/writer inventory, performance measurements (SC-006), legacy bridge consumer audit, and corrected package/native boundary guardrails before any code moves. (Note: check for in-flight Phase 0 baseline/guardrail work in the worktree before repeating.)

**Exit Gate**: Actual workspace packages are covered by boundary rules; forbidden-import fixtures fail as expected; pre-existing failures are recorded explicitly; baseline performance and synthetic fixtures exist; zero weakened rules or new cycles.

- [x] T001 Capture current git status, base revision, and pre-existing test/lint/typecheck/architecture failures in `specs/002-package-ownership-migration/baseline-audit.md` without modifying or resetting unrelated dirty worktree changes (FR-006)
- [x] T002 [P] Inventory all readers, writers, and store-local keys across `apps/data-navigator/src/platform/storage/storage-keys.ts`, `apps/data-navigator/src/platform/storage/drizzle-storage.ts`, `apps/data-navigator/src/core/stores/`, `apps/data-navigator/src/features/data-formulator/core/widget-registry.ts`, `apps/data-navigator/src/features/telecom/store.ts`, `apps/data-navigator/src-tauri/src/chat.rs`, and `apps/data-navigator/src-tauri/src/settings.rs` into `specs/002-package-ownership-migration/baseline-audit.md`, explicitly locking frozen keys (`data-navigator-datasets`, `data-navigator-folders`, `data-navigator-settings`, `data-navigator-settings-backup`, `data-navigator-desktop`, `data-navigator-shell`, `data-navigator-dashboard-history`, `theme`, `telecom-session-context-v1`, `telecom-session-v1`, `app-context-v1`, `formulator-widget-registry-v1`, `dn_guest_session`, `dn-room-<id>`, `dn-session`/`dn-invite`, and `chat.db` tables) (FR-002, FR-005)
- [x] T003 [P] Audit all active consumers and runtime references to `packages/electron-bridge/` and `apps/data-navigator/src/platform/electron/electron-fs.ts` across `apps/`, `packages/`, `tooling/`, and `turbo/generators/` and record retirement or retention criteria in `specs/002-package-ownership-migration/baseline-audit.md` (FR-009, FR-010)
- [ ] T004 [P] Capture deterministic synthetic baseline fixtures and 5-run same-machine production-mode latency medians (startup-to-ready, chart-action-to-render, chat-submit-to-first-visible-event) per `specs/002-package-ownership-migration/quickstart.md` and record method, environment, and medians in `specs/002-package-ownership-migration/baseline-evidence.md` (FR-001, SC-001, SC-006)
- [x] T005 [P] Update stale package names (`data` → `data-engine`, `desktop-shell` → `desktop`), add missing portable packages (`ai-engine`, future `telecom`), block `@tauri-apps/` imports from portable packages, and add transitional `src/adapters/` coverage alongside existing justified exceptions in `.dependency-cruiser.js` without weakening any existing error rule (FR-003, FR-004, FR-008)
- [x] T006 [P] Synchronize `portablePackages` and `forbiddenNativeModules` (adding `data-engine`, `ai-engine`, `ai-assistant`, `visualization`, `data-import`, `data-catalog`, `settings`, `collaboration`, `desktop`, `documents`, future `telecom`, and `@tauri-apps/api`) in `apps/data-navigator/scripts/check-architecture.mjs` so architecture checks match `.dependency-cruiser.js` (FR-003, FR-004, FR-008)
- [x] T007 Add forbidden-import boundary regression tests (proving package-to-app, portable-to-native/Tauri/Node, and analytics-to-ai-assistant imports fail) in `tooling/tests/package-boundaries.test.mjs` (depends on T005, T006) (FR-004, FR-008)
- [x] T008 Validate Phase 0 guardrails by running `pnpm run check:workspaces`, `pnpm run check:architecture`, and `pnpm run check:deps:packages` and recording results in `specs/002-package-ownership-migration/baseline-audit.md` (depends on T005, T006, T007) (FR-006)

**Checkpoint (Phase 0 Gate)**: Baseline evidence is recorded and dependency guardrails catch forbidden imports across all real packages. Phase 1 may begin.

---

## Phase 1: Shared Ownership and Host Seams (Foundational Prerequisites)

**Purpose**: Establish single canonical ownership for shared analytical contracts, extract pure query/storage/AI helpers into existing packages, and create narrow host-adapter seams under `apps/data-navigator/src/adapters/` wired via existing composition.

**⚠️ CRITICAL**: No capability migration slice in Phases 2–5 may begin until its Phase 1 contract and host-seam prerequisites pass.

- [x] T009 Audit exact field-level parity (field names, optionality, discriminants, runtime validation) between `packages/analytics/src/metric-contracts.ts` and `packages/ai-assistant/src/contracts/operations-scope.ts` and canonicalize shared metric, scope, and verified-result definitions in `packages/analytics/src/metric-contracts.ts` and `packages/analytics/src/index.ts` (depends on T008) (FR-002, FR-003, FR-011)
- [x] T010 Replace duplicate declarations in `packages/ai-assistant/src/contracts/operations-scope.ts` with forwarding compatibility reexports from `@dn/analytics` (keeping assistant-only conversation/workflow types in `packages/ai-assistant/src/contracts/operations-workflows.ts`) and declare `@dn/analytics` in `packages/ai-assistant/package.json` without creating a reverse dependency (depends on T009) (FR-003, FR-005, FR-011)
- [x] T011 [P] Add contract parity and built-export resolution tests for canonical `@dn/analytics` types and `@dn/ai-assistant` compatibility reexports in `packages/analytics/tests/metric-contracts.test.ts` and `packages/ai-assistant/tests/operations-scope-compat.test.ts` (depends on T010) (FR-003, FR-009)
- [x] T012 [P] Extract pure DuckDB query/schema/stats helpers from `apps/data-navigator/src/platform/duckdb/{column-stats,pushdown,sql-guard}.ts` into `packages/data-engine/src/` with forwarding reexports in `apps/data-navigator/src/platform/duckdb/`, and isolate native DuckDB bridge/ingest execution (`duckdb-client.ts`, `duckdb-fs.ts`, `duckdb.ts`, `upload-to-duckdb.ts`) into `apps/data-navigator/src/adapters/duckdb/` with forwarding shims in `apps/data-navigator/src/platform/duckdb/` (depends on T008) (FR-003, FR-004, FR-008)
- [x] T013 [P] Extract portable storage contracts and pure helpers (`storage-keys.ts`, `storage-constants.ts`, `compression.ts`, `create-selectors.ts`, `persist-helpers.ts`, `apply-settings.ts`) from `apps/data-navigator/src/platform/storage/` into `packages/storage/src/` with forwarding reexports in `apps/data-navigator/src/platform/storage/`, and isolate host SQLite/OPFS/bootstrap adapters (`app-db.ts`, `db-bootstrap.ts`, `drizzle-storage.ts`, `opfs-handles.ts`, `query-persister.ts`, `storage-info.ts`) into `apps/data-navigator/src/adapters/storage/` preserving exact `drizzle-storage.ts` localStorage working-copy + SQLite backup restoration precedence and write counts (depends on T008) (FR-002, FR-003, FR-004, FR-005)
- [x] T014 [P] Extract portable AI contracts, structured-output helpers, and manifest schemas from `apps/data-navigator/src/platform/ai/{provider/types,provider/structured,provider/zod-json-schema,models/model-manifest}.ts` into `packages/ai-engine/src/` with forwarding reexports, and isolate host inference/provider transport (`inference-client.ts`, `provider/registry.ts`, `provider/store.ts`, `provider/use-ai.ts`, `report-ai.ts`, `models/use-model-status.ts`, `models/ModelRequiredDialog.tsx`) into `apps/data-navigator/src/adapters/ai/` keeping Rust `apps/data-navigator/src-tauri/src/ai_runtime.rs` as sole production tool-loop authority (depends on T008) (FR-003, FR-004, FR-008)
- [x] T015 Wire narrow injected host ports (query execution, storage, file save, worker factory, native chat/settings command invokers) in `apps/data-navigator/src/composition/feature-composition.ts` and `apps/data-navigator/src/composition/plugins.config.ts` using existing `@dn/plugin-sdk` registration without adding a service locator or changing plugin IDs, ordering, or activation rollback semantics (depends on T010, T012, T013, T014) (FR-004, FR-007)
- [x] T016 Add storage hydration precedence tests (both localStorage and SQLite present, localStorage missing, SQLite missing, restart during hydration, single write count) in `apps/data-navigator/tests/platform/storage-hydration-invariants.test.ts` and verify Phase 1 with `pnpm --filter @dn/analytics run test`, `pnpm --filter @dn/ai-assistant run test`, `pnpm --filter @dn/data-engine run test`, `pnpm --filter @dn/storage run test`, `pnpm --filter @dn/ai-engine run test`, `pnpm run build:packages`, `pnpm run typecheck:packages`, `pnpm run typecheck:app`, `pnpm run check:architecture`, and `pnpm run check:deps:packages` (depends on T011, T015) (FR-002, FR-005, FR-006, FR-009)

**Checkpoint (Phase 1 Gate)**: Canonical `@dn/analytics` contracts, pure `@dn/data-engine`/`@dn/storage`/`@dn/ai-engine` helpers, and host adapter seams build cleanly and pass scoped tests without cycles. Capability slices may now proceed.

---

## Phase 2: Visualization Pilot — User Story 2 (Priority: P2)

**Goal**: Prove end-to-end UI, state, worker-factory, CSS-scanning, and built-package consumption patterns by moving authoritative charting ownership into `@dn/visualization` while keeping artifact/chat orchestration in `@dn/ai-assistant` and host worker/save/query adapters in `apps/data-navigator/src/adapters/viz/`.

**Independent Test**: Import `@dn/visualization` through its built public export in an external consumer, create category counts and numeric aggregates, customize labels/type, pin/unpin, filter, export, cancel an active worker, and reload in the app; confirm unchanged results, single widget-registry store identity (`formulator-widget-registry-v1`), and clean rollback rehearsal.

### Inventory & Expansion

- [x] T017 [US2] Record Visualization slice consumer inventory, persisted reader/writer trace (`formulator-widget-registry-v1`), and rollback baseline commit range in `specs/002-package-ownership-migration/slice-evidence-visualization.md`, covering `apps/data-navigator/src/platform/viz/*` and `apps/data-navigator/src/features/data-formulator/core/{chart-options,chart-statistics,constants,helpers,result-chart-adapter,sql,types,widget-registry}.ts` (depends on T016) (FR-002, FR-006)
- [x] T018 [P] [US2] Expand `packages/visualization/package.json` with separate pure (`.`) and client UI (`./ui` or package convention) exports, required peer dependencies (`react`, `react-dom`, `zustand`, `echarts`), and `"use client"` preservation in `packages/visualization/tsdown.config.ts` (depends on T017) (FR-003, FR-004, FR-009)
- [x] T019 [P] [US2] Define narrow injected host ports (`ChartWorkerFactory`, `ChartQueryExecutor`, `ChartBytesSaver`) in `packages/visualization/src/ports.ts` and implement host adapters wrapping `apps/data-navigator/src/workers/chart.worker.ts` and `save-bytes` in `apps/data-navigator/src/adapters/viz/chart-worker-adapter.ts` and `apps/data-navigator/src/adapters/viz/save-bytes-adapter.ts` without relative package-to-app worker URLs (depends on T017) (FR-004, FR-008)

### Migration

- [x] T020 [US2] Move pure chart options, statistics, SQL/result-chart projection, and widget registry store (`formulator-widget-registry-v1`) from `apps/data-navigator/src/features/data-formulator/core/{chart-options,chart-statistics,constants,helpers,result-chart-adapter,sql,types,widget-registry}.ts` and `apps/data-navigator/src/platform/viz/{chart-options,chart-export,echarts-core,uplot-config}.ts` into `packages/visualization/src/`, preserving single ECharts tree-shaken instance and single Zustand store identity (depends on T018, T019) (FR-001, FR-002, FR-003, FR-005)
- [x] T021 [US2] Move reusable chart UI (`OffscreenChart.tsx`, `use-uplot.ts`, `interactive-table-chart.tsx`) from `apps/data-navigator/src/platform/viz/` and `apps/data-navigator/src/features/data-formulator/components/moudir-chat/interactive-table-chart.tsx` into `packages/visualization/src/ui/` consuming injected ports from T019 (depends on T020) (FR-001, FR-003, FR-004)
- [x] T022 [US2] Replace moved source files in `apps/data-navigator/src/platform/viz/` and `apps/data-navigator/src/features/data-formulator/core/` with forwarding-only compatibility reexports (zero store allocation, zero listener registration) and wire `@dn/visualization` adapters in `apps/data-navigator/src/composition/feature-composition.ts`, `apps/data-navigator/next.config.ts` (`transpilePackages`), `apps/data-navigator/src/app/globals.css` (`@source`), and `apps/data-navigator/build-workers.mjs` (depends on T021) (FR-005, FR-007, FR-009)

### Verification & Contraction Gate

- [x] T023 [P] [US2] Add mixed-import identity and single-write tests (verifying old `@/platform/viz/*` and `@/features/data-formulator/core/widget-registry` imports share one store, one ECharts registry, one action application, and clean worker cancellation/disposal) in `apps/data-navigator/tests/features/visualization-migration-compat.test.ts` (depends on T022) (FR-002, FR-005, SC-004)
- [x] T024 [P] [US2] Add built-distribution external consumer test for `@dn/visualization` (pure and UI entrypoints, declarations, `"use client"` directives, no app/native imports) in `tooling/tests/external-portability.test.mjs` (depends on T022) (FR-003, FR-009, SC-002)
- [x] T025 [US2] Migrate all active app consumers from `@/platform/viz/*` and moved chart core paths to `@dn/visualization`, run scoped verification (`pnpm --filter @dn/visualization run build && pnpm --filter @dn/visualization run test`, affected `vitest` selectors, `pnpm --filter @dn/data-navigator run worker:build`, `pnpm run typecheck:packages`, `pnpm run typecheck:app`, `pnpm run check:architecture`, `pnpm run check:portability`), rehearse code rollback on pre/post synthetic workspaces without data conversion, and contract visualization compatibility shims once consumers reach zero (depends on T023, T024) (FR-001, FR-006, FR-009, SC-001, SC-003)

**Checkpoint (Phase 2 Gate)**: Visualization pilot passes external consumer, worker/asset, CSS, mixed-import identity, parity, and rollback checks. Pilot pattern is proven for Phases 3–5.

---

## Phase 3: Assistant and Operations — User Story 1 (Priority: P1) 🎯 MVP

**Goal**: Move Moudir conversation UI, chat store, timeline/artifact orchestration, and completed operations-chat logic (evidence, persistent scopes, investigations, editable briefs, saved analyses, refresh availability) into `@dn/ai-assistant` while keeping native Tauri/Rust execution (`ai_runtime.rs`, `chat.rs`, `operations_workflows.rs`, `operations_metrics.rs`) behind explicit host adapters.

**Independent Test**: Open a synthetic pre-migration workspace containing conversations, rich message parts, scopes, investigations, briefs, and saved analyses; stream narration/tool/chart artifacts, cancel and handle errors, reload, verify unchanged `chat.db` records, ordering, revisions, and capability errors, and rehearse rollback without data conversion.

### Inventory & Expansion

- [x] T026 [US1] Record Assistant/Operations slice consumer inventory, persistence trace (`chat.db` tables, `operations-chat-client.ts`, `chat-history-client.ts`, `chat-session-client.ts`, `moudir-chat-store.ts`), and rollback baseline commit range in `specs/002-package-ownership-migration/slice-evidence-assistant.md` (depends on T025) (FR-002, FR-006, FR-011)
- [x] T027 [P] [US1] Expand `packages/ai-assistant/package.json` exports (pure contracts/model vs client UI/store) and define narrow injected host ports (`ChatSessionTransport`, `ChatHistoryTransport`, `OperationsCommandInvoker`, `ReportContextSource`, `OfficeExportPort`) in `packages/ai-assistant/src/contracts/host-ports.ts` reusing the injectable invoker pattern from `apps/data-navigator/src/platform/chat/operations-chat-client.ts` (depends on T026) (FR-003, FR-004, FR-008, FR-011)
- [x] T028 [P] [US1] Create host native chat/operations adapters in `apps/data-navigator/src/adapters/chat/{chat-history-adapter,chat-session-adapter,operations-chat-adapter,stream-text-adapter}.ts` wrapping existing Tauri commands without changing command names, payload fields, revision/conflict semantics, or Rust `src-tauri/src/ai_runtime.rs` tool-loop authority (depends on T026) (FR-004, FR-008, FR-011)

### Migration

- [x] T029 [US1] Move portable chat/operations state and logic (`moudir-chat-store.ts`, `operations-playbooks.ts`, `deck-generator.ts`, `moudir-office-exporter.ts`, `parse-citations.ts`, `parse-thinking.ts`, `word-diff.tsx`, `sandbox/*`, and portable client logic from `platform/chat/operations-chat-client.ts`) from `apps/data-navigator/src/features/data-formulator/` and `apps/data-navigator/src/platform/chat/` into `packages/ai-assistant/src/` consuming canonical `@dn/analytics` contracts and `@dn/visualization` chart adapters (depends on T027, T028) (FR-001, FR-003, FR-005, FR-011)
- [x] T030 [US1] Move Moudir chat and operations UI components (`MoudirChatScreen.tsx`, `chat-chart-artifact.tsx`, `chat-clarification-dock.tsx`, `chat-composer.tsx`, `chat-filter-breadcrumbs.tsx`, `chat-search-palette.tsx`, `conversation-sidebar.tsx`, `investigation-card.tsx`, `mention-popover.tsx`, `message-bubble.tsx`, `message-content.tsx`, `message-list.tsx`, `moudir-rust-tools-bar.tsx`, `moudir-voice-query-modal.tsx`, `operations-brief-card.tsx`, `refresh-availability-banner.tsx`, `scope-context-bar.tsx`, `moudir-kit.tsx`) into `packages/ai-assistant/src/components/` without importing `@dn/telecom` or `apps/data-navigator` (depends on T029) (FR-001, FR-003, FR-004, FR-011)
- [x] T031 [US1] Replace moved files under `apps/data-navigator/src/features/data-formulator/` and `apps/data-navigator/src/platform/chat/` with forwarding-only compatibility reexports, wire native adapters and report-context injection in `apps/data-navigator/src/composition/feature-composition.ts`, and update `apps/data-navigator/next.config.ts` (`transpilePackages`) and `apps/data-navigator/src/app/globals.css` (`@source`) for `@dn/ai-assistant` (depends on T030) (FR-005, FR-007, FR-009)

### Verification & Contraction Gate

- [x] T032 [P] [US1] Add mixed-import identity, streaming/cancel/error, and operations-record parity tests (covering `moudir-chat-store`, rich parts reload, scope/evidence/investigation/brief/saved-analysis/refresh behavior, and zero duplicate events/writes) in `apps/data-navigator/tests/features/assistant-migration-compat.test.ts` (depends on T031) (FR-001, FR-002, FR-005, FR-011, SC-004)
- [x] T033 [P] [US1] Add built-distribution external consumer test for `@dn/ai-assistant` (verifying built exports, no `@dn/telecom` or app/native imports, explicit unsupported-host errors) in `tooling/tests/external-portability.test.mjs` (depends on T031) (FR-003, FR-004, FR-009, SC-002)
- [x] T034 [US1] Migrate all active app consumers from `@/features/data-formulator/*` and `@/platform/chat/*` to `@dn/ai-assistant`, run scoped validation (`pnpm --filter @dn/ai-assistant run build && pnpm --filter @dn/ai-assistant run test`, affected Moudir/operations `vitest` selectors, `pnpm run typecheck:packages`, `pnpm run typecheck:app`, `pnpm run check:architecture`, `pnpm run check:portability`), rehearse rollback against synthetic `chat.db` + workspace fixtures, and contract assistant compatibility shims once consumers reach zero (depends on T032, T033) (FR-001, FR-006, FR-009, FR-011, SC-001, SC-003)

**Checkpoint (Phase 3 Gate)**: Moudir assistant and all operations-chat features (evidence, scopes, investigations, briefs, saved analyses, refresh) are canonically owned by `@dn/ai-assistant` with full parity and verified rollback.

---

## Phase 4: Telecom Domain — User Story 2 (Priority: P2)

**Goal**: Introduce `@dn/telecom` as the single authoritative owner for Tunisie Télécom reports, domain formulas, view models, session state, and reusable screens while keeping generic metric primitives in `@dn/analytics`, YAML spec generation coherent, and assistant report context decoupled via `@dn/ai-assistant` contracts.

**Independent Test**: Regenerate defaults from `apps/data-navigator/telecom-spec.config.yaml`, run deterministic synthetic telecom report and metric parity checks, restore saved `telecom-session-context-v1` and `telecom-session-v1` state, verify Moudir receives identical report context without `@dn/ai-assistant` importing `@dn/telecom`, verify external built consumption, and rehearse rollback.

### Inventory & Package Scaffolding

- [x] T035 [US2] Record Telecom slice consumer inventory, persisted reader/writer trace (`telecom-session-context-v1`, `telecom-session-v1`, `analytics-sqlite-snapshot.ts`, `analytics-snapshot-legacy-migration.ts`), and rollback baseline commit range in `specs/002-package-ownership-migration/slice-evidence-telecom.md` (depends on T034) (FR-002, FR-006)
- [x] T036 [US2] Scaffold `packages/telecom/` (`@dn/telecom`) following existing workspace generator conventions (`turbo/generators/config.ts`) with `package.json`, `tsconfig.json`, `tsdown.config.ts`, `vitest.config.ts`, pure/UI entrypoints, and workspace dependency registration in `apps/data-navigator/package.json` (depends on T035) (FR-003, FR-004, FR-009)
- [x] T037 [P] [US2] Update `.dependency-cruiser.js` and `apps/data-navigator/scripts/check-architecture.mjs` to enforce portable constraints on `packages/telecom/` and forbid `@dn/analytics` or `@dn/ai-assistant` from importing `@dn/telecom` (depends on T036) (FR-003, FR-004)

### Migration

- [x] T038 [US2] Move telecom domain models, formulas, canal/revenue/status/period/anomaly/KPI logic, spec schema, and default spec module from `apps/data-navigator/src/features/telecom/{types.ts,lib/*}` into `packages/telecom/src/domain/` while keeping generic metric primitives in `@dn/analytics` and preserving identical calculation/classification outputs (depends on T036, T037) (FR-001, FR-003)
- [x] T039 [US2] Update `apps/data-navigator/scripts/sync-telecom-spec.mjs` to write generated `DEFAULT_TELECOM_SPEC` and `SPEC_CATEGORY_LABELS` into `packages/telecom/src/domain/telecom-spec-default.ts` (importing `TelecomSpec` from `./telecom-spec-schema`), run `pnpm --filter @dn/data-navigator run telecom:spec:sync`, and verify generated output matches `apps/data-navigator/telecom-spec.config.yaml` byte-for-byte in semantics (depends on T038) (FR-001, FR-003)
- [x] T040 [US2] Move telecom session/time stores (`store.ts`, `lib/telecom-time-store.ts`), hooks (`hooks/*`), components (`components/*`), and reusable screens (`screens/*`) into `packages/telecom/src/`, injecting native query, SQLite analytics snapshot, and broadcast-sync adapters from `apps/data-navigator/src/adapters/telecom/` while preserving frozen `telecom-session-context-v1` and `telecom-session-v1` keys and `moudir-report-context` contract bridging in `apps/data-navigator/src/composition/feature-composition.ts` (depends on T039) (FR-001, FR-002, FR-004, FR-005)
- [x] T041 [US2] Replace moved files under `apps/data-navigator/src/features/telecom/` with forwarding-only compatibility reexports and update `apps/data-navigator/next.config.ts` (`transpilePackages`) and `apps/data-navigator/src/app/globals.css` (`@source`) for `@dn/telecom` (depends on T040) (FR-005, FR-009)

### Verification & Contraction Gate

- [x] T042 [P] [US2] Add mixed-import session identity, YAML spec-sync parity, deterministic telecom report calculation parity, and Moudir report-context parity tests in `apps/data-navigator/tests/features/telecom-migration-compat.test.ts` and `packages/telecom/tests/` (depends on T041) (FR-001, FR-002, FR-005, FR-011, SC-001, SC-004)
- [x] T043 [P] [US2] Add built-distribution external consumer and pack validation coverage for `@dn/telecom` in `tooling/tests/external-portability.test.mjs` and `tooling/tests/pack-validation.test.mjs` (depends on T041) (FR-003, FR-009, SC-002)
- [x] T044 [US2] Migrate all active app consumers from `@/features/telecom/*` to `@dn/telecom`, run scoped validation (`pnpm --filter @dn/telecom run build && pnpm --filter @dn/telecom run test`, affected telecom `vitest` selectors, `pnpm run typecheck:packages`, `pnpm run typecheck:app`, `pnpm run check:workspaces`, `pnpm run check:architecture`, `pnpm run check:portability`), rehearse rollback on synthetic telecom workspaces, and contract telecom shims once consumers reach zero (depends on T042, T043) (FR-001, FR-006, FR-009, SC-001, SC-003)

**Checkpoint (Phase 4 Gate)**: `@dn/telecom` owns all telecom domain/report behavior with verified YAML sync, unchanged formulas/keys, decoupled Moudir context, and clean rollback.

---

## Phase 5: Remaining Capabilities and Host Adapters — User Story 3 (Priority: P2)

**Goal**: Deliver the remaining capability moves (Data Import, Data Catalog/Folders, Settings, Collaboration, Documents, Desktop/Dashboard Shell) and relocate host-only platform adapters (`auth`, `lan`, `notifications`, `perf`, `pyodide`, `desktop`, `electron`, `security`, `runtime-mode`, `telemetry`) as independently verifiable, reversible slices reusing existing `@dn/plugin-sdk` composition.

**Independent Test**: For each sub-slice (5A–5G), exercise its synthetic workflow and persisted state before and after migration, verify mixed-import identity, plugin enablement/disablement/activation-failure cleanup, external built consumption (for package slices), and isolated code rollback without data conversion.

**Parallelism Note**: Slices 5A (`@dn/data-import`), 5B (`@dn/data-catalog`), 5C (`@dn/settings`), 5D (`@dn/collaboration`), and 5E (`@dn/documents`) own disjoint target packages and source feature directories and may run in parallel once Phase 2's pilot pattern is established (and after Phase 3 for 5A's refresh-coordinator wiring). Slice 5F (`@dn/desktop`) depends on 5A–5E screen/plugin exports settling so desktop window registrations resolve cleanly. Slice 5G (host-only platform adapters) may run in parallel with 5A–5E for disjoint `platform/*` folders.

### Slice 5A: Data Import and Parsers (`@dn/data-import`)

- [x] T045 [P] [US3] Inventory consumers, persistence (`data-navigator-datasets`, import session/history), and rollback range for `apps/data-navigator/src/features/csv-parser/`, `apps/data-navigator/src/features/data-import/`, and `apps/data-navigator/src/platform/parsers/` in `specs/002-package-ownership-migration/slice-evidence-data-import.md` (depends on T034) (FR-002, FR-006)
- [x] T046 [US3] Move pure CSV/Excel parsers (`platform/parsers/file-parsers/*`, `xlsx-to-csv.ts`), draft/filter/profile/types (`features/csv-parser/lib/*`), import session/pipeline/refresh-coordinator/UI (`features/data-import/*`) into `packages/data-import/src/` with injected native ingest and operations-refresh ports wired via `apps/data-navigator/src/adapters/import/` and `apps/data-navigator/src/composition/feature-composition.ts`, keeping forwarding shims during consumer migration (depends on T045) (FR-001, FR-003, FR-004, FR-005, FR-007, FR-011)
- [x] T047 [US3] Verify Slice 5A (mixed-import identity, import-triggered operations refresh parity, built consumer check, scoped `vitest`/`@dn/data-import` tests, `next.config.ts`/`globals.css` updates, rollback rehearsal) and contract `@/features/csv-parser`, `@/features/data-import`, and `@/platform/parsers` shims once consumers reach zero (depends on T046) (FR-001, FR-006, FR-009, SC-001, SC-003, SC-004)

### Slice 5B: Data Catalog and Folders (`@dn/data-catalog`)

- [x] T048 [P] [US3] Inventory consumers, persistence (`data-navigator-folders`, `data-navigator-datasets`), and rollback range for `apps/data-navigator/src/features/folders/` and `apps/data-navigator/src/core/stores/folders-store.ts` in `specs/002-package-ownership-migration/slice-evidence-data-catalog.md` (depends on T025) (FR-002, FR-006)
- [x] T049 [US3] Move folder tree/filters/naming/date-organizer logic, hooks, components, `FoldersScreen.tsx`, and portable folder store bindings from `apps/data-navigator/src/features/folders/` into `packages/data-catalog/src/` preserving `data-navigator-folders` key, plugin descriptor (`@dn/data-catalog/plugin`), and injected dataset/navigation host ports in `apps/data-navigator/src/composition/feature-composition.ts` (depends on T048) (FR-001, FR-002, FR-003, FR-005, FR-007)
- [x] T050 [US3] Verify Slice 5B (mixed-import identity, folder/dataset restore parity, built consumer check, scoped `vitest`/`@dn/data-catalog` tests, `next.config.ts`/`globals.css` updates, rollback rehearsal) and contract `@/features/folders` shims once consumers reach zero (depends on T049) (FR-001, FR-006, FR-009, SC-001, SC-003, SC-004)

### Slice 5C: Settings (`@dn/settings`)

- [x] T051 [P] [US3] Inventory consumers, persistence (`data-navigator-settings`, `data-navigator-settings-backup`, `theme`, Rust `src-tauri/src/settings.rs` snapshots), and rollback range for `apps/data-navigator/src/features/settings/` and `apps/data-navigator/src/platform/settings/` in `specs/002-package-ownership-migration/slice-evidence-settings.md` (depends on T025) (FR-002, FR-006)
- [x] T052 [US3] Move portable settings schema, backup/notifications/storage-stats helpers, `settings-effects.tsx`, panels, and `SettingsScreen.tsx` from `apps/data-navigator/src/features/settings/` into `packages/settings/src/`, isolate native settings/analytics-snapshot command invokers (`platform/settings/{settings-client,analytics-snapshot-client}.ts`) into `apps/data-navigator/src/adapters/settings/`, and wire plugin descriptor (`@dn/settings/plugin`) in `apps/data-navigator/src/composition/feature-composition.ts` (depends on T051) (FR-001, FR-002, FR-003, FR-004, FR-005, FR-007)
- [x] T053 [US3] Verify Slice 5C (mixed-import identity, backup/restore precedence, single-write count, built consumer check, scoped `vitest`/`@dn/settings` tests, `next.config.ts`/`globals.css` updates, rollback rehearsal) and contract `@/features/settings` and `@/platform/settings` shims once consumers reach zero (depends on T052) (FR-001, FR-006, FR-009, SC-001, SC-003, SC-004)

### Slice 5D: Collaboration (`@dn/collaboration`)

- [x] T054 [P] [US3] Inventory consumers, persistence (`collab-hub-store`, `collab:username`, IndexedDB `dn-room-<id>`, cookie `dn_guest_session`, JWT `dn-session`/`dn-invite` token semantics), and rollback range for `apps/data-navigator/src/features/collaboration/` and `apps/data-navigator/src/platform/collab/` in `specs/002-package-ownership-migration/slice-evidence-collaboration.md` (depends on T025) (FR-002, FR-006, FR-008)
- [x] T055 [US3] Move portable CRDT/awareness/room/persistence helpers (`platform/collab/*`) and collaboration components, hooks, stores, and screens (`features/collaboration/*`) into `packages/collaboration/src/` while keeping host LAN/WebSocket transport and auth/session enforcement in `apps/data-navigator/src/adapters/lan/` and `apps/data-navigator/src/adapters/auth/` wired through `apps/data-navigator/src/composition/feature-composition.ts` (depends on T054) (FR-001, FR-002, FR-003, FR-004, FR-005, FR-007, FR-008)
- [x] T056 [US3] Verify Slice 5D (mixed-import identity, synthetic room/session restore, authorization enforcement, `tooling/tests/collaboration-declarations.test.mjs`, built consumer check, scoped `vitest`/`@dn/collaboration` tests, `next.config.ts`/`globals.css` updates, rollback rehearsal) and contract `@/features/collaboration` and `@/platform/collab` shims once consumers reach zero (depends on T055) (FR-001, FR-006, FR-008, FR-009, SC-001, SC-003, SC-004)

### Slice 5E: Documents (`@dn/documents`)

- [x] T057 [P] [US3] Inventory document-responsibility modules under `apps/data-navigator/src/features/desktop/lib/{blank-office-file,data-exporter,date-report-generator,editable-export,powerpoint-exporter,reader-view-state}.ts` and `apps/data-navigator/src/features/desktop/screens/{DocumentEditorScreen,OfficeAppScreen,OfficeFileEditor,OfficeReadingView,PdfViewerScreen,PlainFileViewer,PowerPointEditingWorkspace,WordEditingWorkspace}.tsx`, their consumers, and rollback range in `specs/002-package-ownership-migration/slice-evidence-documents.md` (depends on T025) (FR-003, FR-006)
- [x] T058 [US3] Move reusable document editors, viewers, and office exporters into `packages/documents/src/` with injected host file open/save/print ports in `apps/data-navigator/src/adapters/documents/` and plugin descriptor (`@dn/documents/plugin`) wired in `apps/data-navigator/src/composition/feature-composition.ts`, keeping forwarding shims during consumer migration (depends on T057) (FR-001, FR-003, FR-004, FR-005, FR-007)
- [x] T059 [US3] Verify Slice 5E (document open/edit/export/print parity, built consumer check, scoped `vitest`/`@dn/documents` tests, `next.config.ts`/`globals.css` updates, rollback rehearsal) and contract moved document shims once consumers reach zero (depends on T058) (FR-001, FR-006, FR-009, SC-001, SC-003)

### Slice 5F: Desktop and Dashboard Shell (`@dn/desktop`)

- [x] T060 [US3] Inventory consumers, persistence (`data-navigator-desktop`, `data-navigator-shell`, `data-navigator-dashboard-history`, `app-context-v1`, `workspace-activity-v1`), and rollback range for `apps/data-navigator/src/features/desktop/` (remaining windowing/dock/menu/inspector/apps) and `apps/data-navigator/src/features/dashboard-shell/` in `specs/002-package-ownership-migration/slice-evidence-desktop.md` (depends on T047, T050, T053, T056, T059) (FR-002, FR-006, FR-007)
- [x] T061 [US3] Move reusable window manager, dock, menubar, inspector, command palette, sidebar/topbar chrome, mascot UI, and `desktop-store.ts`/`shell-store.ts` from `apps/data-navigator/src/features/desktop/` and `apps/data-navigator/src/features/dashboard-shell/` into `packages/desktop/src/` while retaining product route wiring, layouts, guest route guard, LAN access gate, and plugin registration in `apps/data-navigator/src/app/` and `apps/data-navigator/src/composition/` (depends on T060) (FR-001, FR-002, FR-003, FR-004, FR-005, FR-007)
- [x] T062 [US3] Verify Slice 5F (mixed-import identity, window/shell state restore, disabled-plugin omission, failed-activation rollback and reverse-order cleanup, built consumer check, scoped `vitest`/`@dn/desktop` tests, `next.config.ts`/`globals.css` updates, rollback rehearsal) and contract `@/features/desktop` and `@/features/dashboard-shell` shims once consumers reach zero (depends on T061) (FR-001, FR-005, FR-006, FR-007, FR-009, SC-001, SC-003, SC-004)

### Slice 5G: Host-Only Platform Adapters (`apps/data-navigator/src/adapters/`)

- [x] T063 [P] [US3] Relocate host-specific runtime adapters from `apps/data-navigator/src/platform/{auth,lan,notifications,perf,pyodide,desktop,electron,security,runtime-mode.ts,telemetry.ts}` into `apps/data-navigator/src/adapters/{auth,lan,notifications,perf,pyodide,desktop,electron,security,runtime-mode.ts,telemetry.ts}` preserving all authentication, authorization, WAF/SQL security checks, Tauri bridge contracts, and browser fallback behavior, with temporary forwarding shims in `apps/data-navigator/src/platform/` (depends on T016) (FR-004, FR-008, FR-010)
- [x] T064 [US3] Update path-specific exceptions in `.dependency-cruiser.js` (`auth-database.ts`, `db-bootstrap.ts`, `react-scan-dev.ts`, `ai-engine-only-in-adapters-or-workers`) to target `apps/data-navigator/src/adapters/...`, migrate all active app/test/script consumers off `@/platform/*`, verify auth/LAN/security/desktop-bridge tests and rollback rehearsal, and contract `@/platform/*` shims once consumers reach zero (depends on T062, T063) (FR-006, FR-008, FR-009, FR-010)

**Checkpoint (Phase 5 Gate)**: Every capability responsibility has a single canonical owner in `packages/*` or `apps/data-navigator/src/adapters/`/`src/composition/`, all slices passed workflow/restore/rollback gates, and zero active consumers depend on `src/features/` or `src/platform/`.

---

## Phase 6: Final Contraction, Polish & Cross-Cutting Gates

**Purpose**: Remove retired organizational folders (`apps/data-navigator/src/features/` and `apps/data-navigator/src/platform/`), resolve `packages/electron-bridge` per Phase 0 audit, tighten permanent boundary rules, verify SC-006 performance against baseline, and run all final merge gates.

**⚠️ CRITICAL**: Do NOT delete `apps/data-navigator/src/features/` or `apps/data-navigator/src/platform/` until T065 proves zero active references across source, tests, scripts, configs, CSS, workers, and generators. Deleting user data or storage namespaces is strictly out of scope.

- [x] T065 Run exhaustive zero-reference audit for `src/features`, `@/features`, `src/platform`, and `@/platform` across `apps/`, `packages/`, `tooling/`, `turbo/generators/`, `apps/data-navigator/tsconfig.json`, `apps/data-navigator/next.config.ts`, `apps/data-navigator/src/app/globals.css`, `apps/data-navigator/build-workers.mjs`, `apps/data-navigator/scripts/`, and `.dependency-cruiser.js`, recording zero active references in `specs/002-package-ownership-migration/contraction-evidence.md` (depends on T044, T064) (FR-009, FR-010, SC-005)
- [x] T066 Remove retired compatibility shims and empty organizational directories `apps/data-navigator/src/features/` and `apps/data-navigator/src/platform/` while verifying `apps/data-navigator/src/adapters/` and `apps/data-navigator/src/composition/` remain intact (depends on T065) (FR-010, SC-005)
- [x] T067 Resolve `packages/electron-bridge/` according to T003 consumer-audit findings (retire only if active consumers and runtime support are proven absent; otherwise document explicit retained boundary) and remove obsolete `features`/`platform` path rules and dead exports in `.dependency-cruiser.js` and `apps/data-navigator/scripts/check-architecture.mjs`, replacing them with hard errors forbidding reintroduction of `src/features/` or `src/platform/` (depends on T066) (FR-003, FR-008, FR-010, SC-002, SC-005)
- [x] T068 [P] Update `AGENTS.md` and `apps/data-navigator/AGENTS.md` (only where documenting retired `src/features/`/`src/platform/` or `telecom:spec:sync` destination paths) and verify `pnpm run check:deadcode` reports no migration leftovers (depends on T067) (FR-010)
- [ ] T069 [P] Re-run the 5-run same-machine production-mode synthetic benchmark (startup-to-ready, chart-action-to-render, chat-submit-to-first-visible-event) from T004, compare medians against Phase 0 baseline in `specs/002-package-ownership-migration/contraction-evidence.md`, and investigate/resolve any >10% regression before finalizing (depends on T066) (FR-001, SC-006)
- [ ] T070 Run all final contraction merge gates from `specs/002-package-ownership-migration/quickstart.md` (`pnpm run build:packages`, `pnpm run check:workspaces`, `pnpm run check:static`, `pnpm run check:architecture`, `pnpm run check:deps`, `pnpm run check:portability`, `pnpm run test:packages`, `pnpm run test:app`, `pnpm run test:e2e`, `pnpm run desktop:build`, plus Rust `cargo test` in `apps/data-navigator/src-tauri/` if any native contract/file was touched) and record pass/pre-existing-failure evidence in `specs/002-package-ownership-migration/contraction-evidence.md` (depends on T067, T068, T069) (FR-001, FR-006, FR-009, FR-010, FR-011, SC-001, SC-002, SC-003, SC-004, SC-005, SC-006)

**Open acceptance gates (2026-12-06)**: T004/T069 stay open because no valid same-machine pre-migration baseline can be reconstructed (SC-006 unproven). T070 stays open because `pnpm run test:e2e` cannot pass: it targets `next dev` and `/api/auth/*`, and native UI E2E needs `WebKitWebDriver`, `tauri-driver` and a WebDriver suite. All other T070 gates pass or are recorded with exact commands in `contraction-evidence.md`; the Tauri LAN hub was repaired and is verified by `pnpm --filter @dn/data-navigator run test:native:collab-hub`.

**Outstanding after fifth dispatch (2026-12-06)**: HTTP sidecar, read-only import of the old `collab-hub.sqlite` and owner-only auth/secret file modes are restored and tested (`contraction-evidence.md`). Waiting on reviewed decisions in `legacy-contract-decisions.md`: SQLCipher restoration, LAN TLS, invite-token guest join, WebDriver provisioning for native UI E2E. Invites are NOT complete end to end: the guest credential trust boundary and native host-approval wiring were repaired in the seventh dispatch, browser guest rendering (G1) awaits a decision. SC-006 stays unproven; T004, T069 and T070 stay unticked.

**Checkpoint (Final Contraction Gate)**: All merge gates, portability checks, performance checks, and product smoke tests pass; `src/features/` and `src/platform/` are retired; every capability has one canonical owner; all persisted data formats and operations-chat behaviors are preserved.

---

## Requirements & Success Criteria Coverage Matrix

| Requirement / Criterion | Covering Tasks | Verification Gate |
| --- | --- | --- |
| **FR-001** (Workflow, UI, analytical & Moudir parity) | T004, T020–T022, T025, T029–T034, T038–T044, T046–T062, T069–T070 | Per-slice synthetic workflow parity + Phase 6 E2E & desktop build |
| **FR-002** (Persisted IDs, keys, formats, precedence, no conversion) | T002, T009, T013, T016–T017, T020, T023, T026, T032, T035, T040, T042, T045, T048–T049, T051–T052, T054–T055, T060–T061 | Storage hydration invariant tests (T016) + per-slice restore & rollback rehearsal |
| **FR-003** (Single authoritative owner & supported interface) | T005–T006, T009–T014, T018, T020–T021, T024, T027, T029–T030, T033, T036–T040, T043, T046, T049, T052, T055, T057–T058, T061, T067 | Built external-consumer tests + dependency-cruiser/architecture checks |
| **FR-004** (Explicit isolated host responsibilities) | T005–T007, T012–T015, T018–T019, T021, T027–T028, T030, T033, T036–T037, T040, T046, T052, T055, T058, T061, T063 | Forbidden-import fixtures (T007) + portability tests |
| **FR-005** (Single state owner & single action across compatibility paths) | T002, T010, T013, T016, T020, T022–T023, T029, T031–T032, T040–T042, T046, T049, T052, T055, T058, T061–T062 | Mixed-import identity & single-write tests per slice |
| **FR-006** (Independently verifiable slices, evidence, rollback) | T001, T008, T016–T017, T025–T026, T034–T035, T044–T045, T047–T048, T050–T051, T053–T054, T056–T057, T059–T060, T062, T064, T070 | Per-slice `slice-evidence-*.md` + isolated rollback rehearsal |
| **FR-007** (Plugin enablement, ordering, activation & failure cleanup) | T015, T022, T031, T046, T049, T052, T055, T058, T061–T062 | Composition reuse + disabled-plugin & failed-activation tests (T062) |
| **FR-008** (Local execution, privacy, auth, validation, cancellation) | T005–T007, T012, T014, T019, T027–T028, T054–T056, T063–T064, T067 | Native/cloud-AI boundary rules + auth/LAN/Rust authority preservation |
| **FR-009** (Dev + packaged verification & external consumption before removal) | T003, T011, T016, T018, T022, T024–T025, T031, T033–T034, T036, T041, T043–T044, T047, T050, T053, T056, T059, T062, T064–T065, T070 | Built-package external portability + static export + `desktop:build` |
| **FR-010** (Folder removal only after full ownership & zero consumers) | T003, T063–T068, T070 | Zero-reference audit (T065) → folder removal (T066) → permanent rules (T067) |
| **FR-011** (Preserve completed operations-chat functionality) | T009–T010, T026–T034, T042, T046, T070 | Operations parity tests (T032, T034, T042, T047, T070) |
| **SC-001** (Baseline workflow & analytical parity) | T004, T025, T034, T042, T044, T047, T050, T053, T056, T059, T062, T070 | Synthetic parity suite across all slices |
| **SC-002** (Single owner & external consumption) | T024, T033, T043, T047, T050, T053, T056, T059, T062, T067, T070 | `tooling/tests/external-portability.test.mjs` + architecture gates |
| **SC-003** (Rollback rehearsal without data conversion) | T025, T034, T044, T047, T050, T053, T056, T059, T062, T064, T070 | Pre/post synthetic workspace rollback per slice |
| **SC-004** (Zero duplicate actions/writes during transition) | T023, T032, T042, T047, T050, T053, T056, T062, T070 | Mixed-import identity & write-count tests |
| **SC-005** (Zero references to retired folders at completion) | T065–T067, T070 | Zero-reference audit + permanent architecture errors |
| **SC-006** (<=10% median latency delta over 5 comparable runs) | T004, T069, T070 | Same-machine 5-run baseline vs post-contraction median comparison |

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 0 (Baseline & Guardrails)**: Starts immediately — BLOCKS Phase 1.
- **Phase 1 (Shared Ownership & Host Seams)**: Depends on Phase 0 (`T008`) — BLOCKS Phases 2–5.
- **Phase 2 (Visualization Pilot — US2)**: Depends on Phase 1 (`T016`) — BLOCKS Phase 3 (assistant chart artifacts depend on `@dn/visualization`) and proves UI/worker/CSS/built-consumer patterns for Phase 5.
- **Phase 3 (Assistant & Operations — US1)**: Depends on Phase 2 (`T025`) — BLOCKS Phase 4 integration (`moudir-report-context` contract verification) and Slice 5A (`refresh-coordinator` operations notification wiring).
- **Phase 4 (Telecom Domain — US2)**: Depends on Phase 1 (`T016`) for scaffolding/domain extraction and Phase 3 (`T034`) for assistant report-context integration.
- **Phase 5 (Remaining Capabilities — US3)**:
  - Slices 5B (`@dn/data-catalog`), 5C (`@dn/settings`), 5D (`@dn/collaboration`), 5E (`@dn/documents`), and 5G (host adapters `src/adapters/`) can start in parallel after Phase 2 (`T025`) / Phase 1 (`T016` for 5G).
  - Slice 5A (`@dn/data-import`) starts after Phase 3 (`T034`) so `refresh-coordinator.ts` binds cleanly to `@dn/ai-assistant` ports.
  - Slice 5F (`@dn/desktop`) starts after Slices 5A–5E (`T047`, `T050`, `T053`, `T056`, `T059`) so desktop window app registrations consume migrated screens/plugins.
  - Final `platform/*` contraction (`T064`) depends on `T062` and `T063`.
- **Phase 6 (Final Contraction)**: Depends on Phase 4 (`T044`) and Phase 5 (`T064`) — zero-reference audit (`T065`) MUST pass before folder deletion (`T066`).

### Worker Parallelism & File Ownership Map

- **Wave 0 (Phase 0)**: Worker A owns `specs/002-package-ownership-migration/baseline-evidence.md` (`T001`–`T004`); Worker B owns `.dependency-cruiser.js`, `apps/data-navigator/scripts/check-architecture.mjs`, and `tooling/tests/package-boundaries.test.mjs` (`T005`–`T008`).
- **Wave 1 (Phase 1)**: After `T008`, run 4 parallel lanes with disjoint package/adapter ownership:
  - Lane 1A: `packages/analytics/` + `packages/ai-assistant/src/contracts/operations-scope.ts` (`T009`–`T011`)
  - Lane 1B: `packages/data-engine/` + `src/adapters/duckdb/` (`T012`)
  - Lane 1C: `packages/storage/` + `src/adapters/storage/` (`T013`)
  - Lane 1D: `packages/ai-engine/` + `src/adapters/ai/` (`T014`)
  - Then synchronize at `T015`–`T016` (`src/composition/` + storage hydration tests).
- **Wave 2 (Phase 2 — First Ready Capability Slice)**: Single cohesive pilot lane owning `packages/visualization/`, `src/adapters/viz/`, `src/platform/viz/`, and chart core under `src/features/data-formulator/core/` (`T017`–`T025`).
- **Wave 3 (Phase 3)**: Single cohesive lane owning `packages/ai-assistant/`, `src/adapters/chat/`, `src/platform/chat/`, and remaining `src/features/data-formulator/` (`T026`–`T034`).
- **Wave 4 (Phase 4 + Phase 5 Independent Slices)**: After Phase 3 (`T034`), up to 6 parallel workers can execute with disjoint ownership:
  - Worker Telecom: `packages/telecom/` + `src/features/telecom/` + `scripts/sync-telecom-spec.mjs` (`T035`–`T044`)
  - Worker Import: `packages/data-import/` + `src/features/{csv-parser,data-import}/` + `src/platform/parsers/` (`T045`–`T047`)
  - Worker Catalog: `packages/data-catalog/` + `src/features/folders/` (`T048`–`T050`)
  - Worker Settings: `packages/settings/` + `src/features/settings/` + `src/platform/settings/` (`T051`–`T053`)
  - Worker Collab: `packages/collaboration/` + `src/features/collaboration/` + `src/platform/collab/` (`T054`–`T056`)
  - Worker Documents: `packages/documents/` + document screens/exporters in `src/features/desktop/` (`T057`–`T059`)
  - Worker Host Adapters: `src/adapters/{auth,lan,notifications,perf,pyodide,desktop,electron,security}` (`T063`)
  - Note: Shared host files (`apps/data-navigator/next.config.ts`, `apps/data-navigator/src/app/globals.css`, `apps/data-navigator/src/composition/feature-composition.ts`, `tooling/tests/external-portability.test.mjs`) should be updated sequentially at each slice's integration step to avoid merge conflicts.
- **Wave 5 (Desktop/Shell & Contraction)**: `T060`–`T062` → `T064` → `T065`–`T070`.

---

## Implementation Strategy

1. **Stabilize Guardrails First (Phase 0 + Phase 1)**: Complete baseline evidence, dependency-cruiser/architecture corrections, canonical `@dn/analytics` contracts, and host-adapter seams before moving any UI or domain feature.
2. **First Ready Capability Slice (Phase 2 — Visualization Pilot)**: Deliver `@dn/visualization` first as the bounded pilot to prove built-package exports, worker packaging (`build-workers.mjs`), Tailwind `@source` scanning, `transpilePackages`, `"use client"` directives, mixed-import singleton identity, and rollback rehearsal.
3. **MVP Core Preservation (Phase 3 — Assistant & Operations)**: Deliver `@dn/ai-assistant` next (US1 P1) so daily Moudir chat and completed operations-chat workflows are verified end-to-end before fanning out remaining capabilities.
4. **Parallel Domain & Capability Fan-Out (Phase 4 + Phase 5A–5E, 5G)**: Run `@dn/telecom` and remaining independent capabilities in parallel waves with explicit per-slice contraction gates, followed by `@dn/desktop` (5F) and host-adapter contraction (`T064`).
5. **Final Contraction (Phase 6)**: Delete `src/features/` and `src/platform/` only after zero-reference proof (`T065`), verify SC-006 latency (`T069`), and pass all merge gates (`T070`).


**Eighth dispatch (2026-12-06)**: auth.db SQLCipher encryption (OS-keyring key, fail closed, atomic migration), required LAN TLS, allow-listed browser-guest delivery and revocable host-approved sessions are now secure by default (owner decision; see `legacy-contract-decisions.md` section 0). Native WebDriver E2E and its Ubuntu CI workflow are configured but have not been executed here. SC-006 stays unproven; T004, T069 and T070 stay unticked.

**Ninth dispatch (2026-12-06)**: host signing secret and LAN CA key now live only in the OS keyring (no file fallback, fail closed, no regeneration over existing data); the keyring crate backend defect (non-persistent mock) is fixed; failed keyring access is latched until an explicit `keyring_retry`; real-keyring custody proven only in a disposable private daemon. Frozen lockfiles and `actions.lock` integrated; a release build succeeded earlier in the dispatch. Native WebDriver E2E, Windows/macOS builds and CA webview trust are still unexecuted. SC-006 unproven; T004, T069 and T070 stay unticked.
