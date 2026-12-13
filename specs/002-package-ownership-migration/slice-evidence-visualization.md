# Phase 2 Visualization Pilot — Slice Evidence & Rollback Baseline

**Date**: 2026-12-04  
**Branch**: `feat/tauri-migration`  
**Rollback Baseline Commit**: `bfb02840b37b71990aadf6730329b855bacee88b`  
**Canonical Target Package**: `@dn/visualization` (`packages/visualization`)  
**Host Adapters**: `apps/data-navigator/src/adapters/viz/`

## 1. Authoritative Ownership & Consumer Inventory

### 1.1 `apps/data-navigator/src/platform/viz/*`

| Source Module | Target Ownership | Active App Consumers (Pre-Migration) | Test Consumers (Pre-Migration) |
| --- | --- | --- | --- |
| `echarts-core.ts` | `@dn/visualization` (`packages/visualization/src/echarts-core.ts`) | `src/workers/chart.worker.ts`, `src/features/data-formulator/core/chart-options.ts`, `src/features/data-formulator/components/moudir-chat/chat-chart-artifact.tsx`, `src/features/telecom/components/echart.tsx`, `src/features/telecom/components/canal-sunburst-explorer.tsx` | `tests/features/data-formulator/core/echarts-registration.test.ts` |
| `chart-options.ts` | `@dn/visualization` (`packages/visualization/src/platform-chart-options.ts`) | Re-exported via `platform/viz` | `tests/platform/viz/chart-options.test.ts` |
| `chart-export.ts` | `@dn/visualization/ui` (`packages/visualization/src/ui/chart-export.ts`) | Exported for chart PNG/CSV/clipboard helpers | `tests/platform/viz/chart-export.test.ts` |
| `uplot-config.ts` | `@dn/visualization` (`packages/visualization/src/uplot-config.ts`) | Pure uPlot option builders | `tests/platform/viz/uplot-config.test.ts` |
| `use-uplot.ts` | `@dn/visualization/ui` (`packages/visualization/src/ui/use-uplot.ts`) | React mount hook for uPlot | `tests/platform/viz/use-uplot.test.ts` |
| `OffscreenChart.tsx` | `@dn/visualization/ui` (`packages/visualization/src/ui/OffscreenChart.tsx`) | `src/features/collaboration/screens/CollaborationScreen.tsx`, `src/features/telecom/components/echart.tsx` | `tests/platform/viz/OffscreenChart.test.tsx` |
| `chart-client.ts` | Portable port in `@dn/visualization/ui` + host worker factory in `apps/data-navigator/src/adapters/viz/chart-worker-adapter.ts` | `OffscreenChart.tsx` | `tests/platform/viz/chart-client.test.ts`, `tests/platform/viz/OffscreenChart.test.tsx` |
| `save-bytes.ts` | Portable port/listener registry in `@dn/visualization` + host FS adapter in `apps/data-navigator/src/adapters/viz/save-bytes-adapter.ts` | `src/features/desktop/store/desktop-store.ts` (`onDocumentSaved`), `src/features/telecom/export/{pdf,excel,docx,pptx}-export.ts` (`saveBytes`) | `tests/platform/viz/save-bytes.test.ts`, `tests/features/export/export-validation.test.ts` |
| `seeded-rng.ts` | Already in `@dn/visualization` (shim only) | `platform/viz/seeded-rng.ts` | `tests/platform/viz/seeded-rng.test.ts` |
| `stats-core.ts` | Already in `@dn/visualization` (shim only) | `platform/viz/stats-core.ts` | `tests/platform/viz/stats-core.test.ts` |
| `viz-ambient.d.ts` | `packages/visualization/src/viz-ambient.d.ts` | Ambient `*.css` declaration for `uplot/dist/uPlot.min.css` | None |

### 1.2 `apps/data-navigator/src/features/data-formulator/core/*` & `interactive-table-chart.tsx`

| Source Module | Target Ownership | Active App Consumers (Pre-Migration) | Test Consumers (Pre-Migration) |
| --- | --- | --- | --- |
| `types.ts` | `@dn/visualization` (`packages/visualization/src/types.ts`) | `core/{constants,helpers,sql,chart-options,widget-registry,duckdb-bridge}.ts`, `chat-chart-artifact.tsx`, `moudir-canvas.tsx` | `tests/platform/duckdb/column-stats.test.ts`, `tests/features/data-formulator/core/{chart-options,sql,widget-registry}.test.ts` |
| `constants.ts` | `@dn/visualization` (`packages/visualization/src/constants.ts`) | `chart-options.ts` | `tests/features/data-formulator/core/chart-options.test.ts` |
| `helpers.ts` | `@dn/visualization` (`packages/visualization/src/helpers.ts`) | `chart-options.ts`, `moudir-canvas.tsx`, `chat-chart-artifact.tsx` | `tests/features/data-formulator/core/helpers.test.ts`, `tests/features/data-formulator/moudir-query-presets.test.tsx` |
| `sql.ts` | `@dn/visualization` (`packages/visualization/src/sql.ts`) | `duckdb-bridge.ts`, `chat-chart-artifact.tsx` | `tests/features/data-formulator/core/sql.test.ts` |
| `chart-statistics.ts` | `@dn/visualization` (`packages/visualization/src/chart-statistics.ts`) | `chart-options.ts` | `tests/features/data-formulator/core/chart-statistics.test.ts` |
| `chart-options.ts` | `@dn/visualization` (`packages/visualization/src/formulator-chart-options.ts`) | `src/features/telecom/hooks/use-overview-tab-widget-cards.tsx`, `src/features/desktop/components/widgets/pinned-chart-widget.tsx` | `tests/features/data-formulator/core/chart-options.test.ts` |
| `result-chart-adapter.ts` | `@dn/visualization` (`packages/visualization/src/result-chart-adapter.ts`) | `src/features/data-formulator/components/moudir-chat/chat-chart-artifact.tsx` | `tests/features/data-formulator/result-chart-adapter.test.ts` |
| `widget-registry.ts` | `@dn/visualization/ui` (`packages/visualization/src/ui/widget-registry.ts`) | `src/core/stores/dashboard-history-store.ts`, `src/features/telecom/hooks/use-overview-tab-widget-cards.tsx`, `src/features/desktop/components/widgets/pinned-chart-widget.tsx`, `chat-chart-artifact.tsx` | `tests/features/data-formulator/core/widget-registry.test.ts`, `tests/features/data-formulator/chat-chart-artifact.test.tsx` |
| `interactive-table-chart.tsx` | `@dn/visualization/ui` (`packages/visualization/src/ui/interactive-table-chart.tsx`) | `src/features/data-formulator/components/moudir-chat/message-content.tsx` | `tests/features/data-formulator/moudir-group-b.test.ts` |

## 2. Persisted Reader/Writer Trace (`formulator-widget-registry-v1`)

- **Storage key**: `formulator-widget-registry-v1` (frozen, store-local in `useWidgetRegistry`).
- **Storage backend**: Default Zustand `persist` middleware backed by browser `localStorage` (no `createDrizzleStorage`, version `0`).
- **Schema shape**: `{ state: { widgets: FormulatorWidget[] }, version: 0 }`, where each `FormulatorWidget` holds `id`, `chartSpec`, `result`, `title`, `size`, `attachedTo`, `createdAt`, `tableName`, and optional `pinnedAt`.
- **Readers**: `useWidgetRegistry` subscribers (`use-overview-tab-widget-cards.tsx`, `pinned-chart-widget.tsx`, `chat-chart-artifact.tsx`, `dashboard-history-store.ts`).
- **Writers**: `useWidgetRegistry` actions (`addWidget`, `removeWidget`, `attachToPage`, `detachFromPage`, `updateWidget`, `pinWidget`, `unpinWidget`) — single Zustand store instance only.
- **Invariant**: During compatibility shimming, `apps/data-navigator/src/features/data-formulator/core/widget-registry.ts` MUST only re-export `useWidgetRegistry` from `@dn/visualization/ui` with zero second `create(persist(...))` call so mixed imports share one store identity and emit exactly one `localStorage` write per mutation.

## 3. Singleton & Port Boundaries

1. **Single ECharts core registry**: `packages/visualization/src/echarts-core.ts` is the sole module calling `echarts.use([...])` for the 11 chart types, 9 components, and 2 renderers. Both main-thread consumers and `apps/data-navigator/src/workers/chart.worker.ts` resolve this single registry.
2. **Chart worker port (`ChartWorkerFactory`)**: `packages/visualization/src/ports.ts` defines `ChartWorkerFactory` and `ChartWorkerApi`. `packages/visualization/src/ui/chart-client.ts` holds the singleton proxy/id allocator and accepts an injected factory (`registerChartWorkerFactory` / per-call factory) with zero relative package-to-app URLs. `apps/data-navigator/src/adapters/viz/chart-worker-adapter.ts` constructs `new Worker(new URL("../../workers/chart.worker.ts", import.meta.url), { type: "module", name: "echarts" })` and registers it with `@dn/visualization/ui`.
3. **Bytes save port (`ChartBytesSaver`) & single `onDocumentSaved` listener set**: `packages/visualization/src/ports.ts` defines `ChartBytesSaver`, `ExportKind`, `SaveResult`, `SavedDocumentEvent`, and `SavedDocumentListener`. `packages/visualization/src/ui/save-bytes.ts` owns the single `savedListeners` `Set` and `saveBytes` / `onDocumentSaved` orchestration, delegating native FS dialog+write to the injected `ChartBytesSaver` registered by `apps/data-navigator/src/adapters/viz/save-bytes-adapter.ts` (which wraps `@/platform/electron/electron-fs`).
4. **Query execution port (`ChartQueryExecutor`)**: Defined in `packages/visualization/src/ports.ts` for portable query-backed chart consumers without importing DuckDB or app stores into `@dn/visualization`.

## 4. Rollback Baseline & Rehearsal Plan

- **Baseline commit**: `bfb02840b37b71990aadf6730329b855bacee88b`.
- **Persistence compatibility**: Because `formulator-widget-registry-v1` keeps the exact key name, Zustand default `localStorage` envelope (`{ state: { widgets }, version: 0 }`), and `FormulatorWidget` field schema without migration or version bump, reverting the Phase 2 code diff reopens post-migration `localStorage` state with zero data conversion.
- **Rehearsal check**: Verified via synthetic pre/post `formulator-widget-registry-v1` JSON round-trip in `apps/data-navigator/tests/features/visualization-migration-compat.test.ts` (T023/T025).

## 6. Close-out Notes (worker verification pass)

- Added pure `packages/visualization/src/duckdb-sql.ts` (`MoudirQueryResult`, `translateNaturalLanguageToSql`, `exportQueryResultsToCsv`); host DuckDB wiring stays in `apps/data-navigator/src/adapters/viz/duckdb-chart-bridge.ts`.
- Relocated `chart-client.test.ts` and `OffscreenChart.test.tsx` from `apps/data-navigator/tests/platform/viz/` to `packages/visualization/tests/` (they mocked app-local paths that no longer hold the implementation). The Worker `{ type: "module", name: "echarts" }` option check now lives in `apps/data-navigator/tests/features/visualization-migration-compat.test.ts` against the host adapter. Package tests use `tests/setup.ts` (ResizeObserver mock + RTL cleanup); package `tsc` covers `src` only, matching the app's `tests` exclusion.
- `visualization-migration-compat.test.ts` (6 tests) covers: widget registry singleton + single `formulator-widget-registry-v1` write, shared `echarts`, shared `saveBytes`/`onDocumentSaved`, lazy single worker + shared id counter, OffscreenCanvas-unavailable fallback, worker termination on reset.

## 7. T024/T025 Pilot Gate (second worker)

**Consumers migrated to `@dn/visualization`** (compat shims kept only where consumers remain):
- Canonical imports: `chart.worker.ts`, `CollaborationScreen`, telecom `echart.tsx`, `canal-sunburst-explorer.tsx`, `use-overview-tab-widget-cards.tsx`, `pinned-chart-widget.tsx`, `dashboard-history-store.ts`, `moudir-canvas.tsx` (query bridge via `@/adapters/viz/duckdb-chart-bridge`).
- Host-registered paths: UI consumers import `@/adapters/viz` (new `index.ts`, registers chart worker factory and bytes saver once); telecom `{pdf,excel,docx,pptx}-export.ts` and `desktop-store.ts` import `saveBytes`/`onDocumentSaved` from `@/adapters/viz/save-bytes-adapter`.
- Tests now import canonical packages (`tests/platform/viz/*`, `tests/features/data-formulator/core/*`, `column-stats`, `chat-chart-artifact`); `export-validation.test.ts` mocks the real boundary `@/adapters/viz/save-bytes-adapter` instead of spying on the `@/platform/viz` namespace.
- Contracted (zero consumers): `platform/viz/{use-uplot,uplot-config,stats-core,seeded-rng,OffscreenChart,chart-options,chart-export}`.
- Shims remaining: `platform/viz/{index,echarts-core,save-bytes,chart-client}` (still used by `chat-chart-artifact.tsx` and the T023 compat test) and `features/data-formulator/core/{chart-options,chart-statistics,constants,helpers,result-chart-adapter,sql,types,widget-registry,duckdb-bridge}` (relative imports from moudir-chat components owned by the assistant slice). Contract them in T026+ once those components migrate.

**T024**: `tooling/tests/external-portability.test.mjs` gained a `@dn/visualization built distribution` suite: builds the package, imports pure ESM+CJS entrypoints, asserts `"use client"` on both UI entrypoints, manifest exports/peers, declarations shipped, every dist import declared and free of `@/`, Electron, DuckDB, SQLite, llama; and typechecks both declaration entrypoints from a detached consumer. 4/4 pass. It runs against the built `dist` (not packed tarballs) to avoid the shared tarball list/offline-peer-install path.

**Validation (this worker)**: package build, 55 tests and typecheck pass; `node apps/data-navigator/build-workers.mjs` passes; vitest selectors `tests/features/visualization-migration-compat.test.ts tests/platform/viz tests/features/data-formulator/core chat-chart-artifact tests/features/export` → 17 files / 542 tests pass. `echarts.use` appears only in `packages/visualization/src/echarts-core.ts`; `uplot` is imported only inside the package. `check:deps` reports no viz errors (remaining warnings are orphan/cycle warnings elsewhere). `tsconfig` of the package covers `src` only (tests run through vitest/jsdom with `tests/setup.ts`), same as the app, which excludes `tests`. No architecture exception was added for tests.

**Failure attribution**: `viz` caused and fixed: `use-uplot`/compat first-import timeouts (cold barrel import; 30s per-test/file timeout), `export-validation` (spy on moved namespace plus strict `electron-fs` mock; now mocks the adapter). Not viz: `@dn/telecom` unresolved imports and VFP assertions (telecom slice), `@dn/data-catalog/model` unresolved at typecheck (catalog dist not built), `desktop-store` `updateDesktopFile`/document-saved catalog handler and `canvas-file-tree` TS errors, `moudir-attachments`/`moudir-tool-events`/`moudir-office-export`/`moudir-executive-summary` (assistant/desktop slices), `ai-assistant` dist export targets in the existing manifest test.

**Performance**: no benchmark was run; only structure is verified (single ECharts registry, lazy single worker). Real render timing remains unmeasured.

**Rollback**: revert the working-tree diff for `packages/visualization`, `src/adapters/viz`, `src/platform/viz`, `features/data-formulator/core` and the consumer import edits above (baseline `bfb0284`); `formulator-widget-registry-v1` keeps key, envelope and version 0, so no data conversion is needed.

**Lead actions**: add `@dn/visualization` to `transpilePackages` in `next.config.ts` and an `@source` for `packages/visualization/src` in `globals.css` (not edited here); ensure `@dn/visualization` is built before app tests/typecheck in CI ordering.
