# Slice 5A Evidence: Data Import Capability Ownership (`@dn/data-import`) & Host Import Adapters

**Slice**: 5A — Data import/parsers (Tasks T045–T047)
**Branch**: `feat/tauri-migration` | **Baseline HEAD**: `bfb02840b37b71990aadf6730329b855bacee88b`
**Status**: All portable import code moved (parsers, csv, session, pipeline, summarize, helpers, history hook, `DataImportScreen`, `RejectRowsDialog`); native ingest, refresh and navigation stay behind ports. Forwarding shims retained; contraction (T047 tail) is lead-owned.

## 1. Pre-Existing Dirty Files Preserved

`features/data-import/lib/import-pipeline.ts` (M), `features/data-import/screens/DataImportScreen.tsx` (M) and the untracked `features/data-import/lib/refresh-coordinator.ts` came from concurrent operations-refresh work. The coordinator content was moved (not rewritten) into the package; the two modified files were not touched.

## 2. Consumer Inventory (T045)

| Consumer | Imports | Notes |
| --- | --- | --- |
| `features/data-import/lib/import-pipeline.ts` | `@/features/data-import/lib/refresh-coordinator`, `model/{helpers,import-session-store,summarize,types}` | Host pipeline (DuckDB/telecom/data-store); stays in app |
| `features/data-import/screens/DataImportScreen.tsx` | `model/*`, `lib/*`, `@/features/csv-parser/*`, `@/platform/parsers/xlsx-to-csv` | Screen-level; stays in app |
| `features/data-import/lib/use-import-history.ts`, `model/summarize.ts`, `model/helpers.tsx` | host DuckDB / data-store / electron-fs | Host-bound; stay in app |
| `features/data-import/components/reject-rows-dialog.tsx` | `@/components/ui/*`, `model/types` | Host UI; stays (package already ships `RejectRowsModal`) |
| `app/dashboard/upload/page.tsx`, `features/desktop/core/app-registry.tsx`, `features/dashboard-shell/companion/moudir-mascot-drop.ts` | `@/features/data-import/*` | Unchanged paths via shims |
| Tests | `tests/features/{csv-parser,data-import}/**`, `tests/platform/parsers/**`, `tests/features/desktop/core/app-registry.test.tsx` | Run unchanged against shims, except `draft-store.test.ts` (see §4) |

Config references to retired-path strings (not edited, still valid because shims keep the paths): `vitest.config.ts:162` (`features/data-import/model/helpers.tsx` coverage), `stryker.config.mjs`, `vitest.mutation.config.ts` (`summarize.ts`).

## 3. Persisted Reader / Writer Trace (Frozen Invariants)

| Key / store | Owner | Notes |
| --- | --- | --- |
| `data-navigator-datasets` | App data store (`core/stores/data-store`), written by `import-pipeline.ts` | Untouched |
| Import session (`useImportSession`) | Zustand, in-memory only; now defined once in `@dn/data-import/session` | No persistence; singleton identity preserved (old path re-exports the same hook) |
| Import history | `use-import-history.ts` via host DuckDB/electron-fs | Untouched |
| CSV draft `csv-parser-draft.json` (OPFS, `version: 1`) | `@dn/data-import/csv` `saveDraft/loadDraft/clearDraft` | File name, version and 4 MiB cap unchanged. Availability gate is the same `navigator.storage.getDirectory` check that `isOpfsAvailable()` performed |
| Refresh dedupe `(datasetId:generation)` | One coordinator instance, `@/adapters/import/refresh-coordinator` | In-memory only |

## 4. Ownership Relocation

- `@dn/data-import/parsers`: `parseCSV`, `parseExcel`, `xlsxToPipeCSV`, `isExcelFile` (papaparse/exceljs; separate entry so wizard/model consumers do not pull them).
- `@dn/data-import/csv` (`"use client"`): draft store, filter compiler, column profiler, `ColType/ColConfig/ColProfile` (simple-statistics).
- `@dn/data-import/session` (`"use client"`): `useImportSession` / `getOrderedFiles`, import-row types and encoding constants, `createRefreshCoordinator(deps)` with **required** `notify` / `isAvailable` ports and a package-local `ImportCommittedInput`. No default singleton in the package.
- Root `@dn/data-import` re-exports `csv` and `session` (names do not collide with the existing model/components).
- `RejectError` is declared structurally in the package (identical to `@dn/data-engine`'s) to avoid a new package edge.
- New dependencies in the package manifest are existing versions only: `exceljs 4.4.0`, `papaparse 5.5.4`, `simple-statistics 7.9.2`, peer/dev `zustand`, dev `@types/papaparse` (no new external dependency in the workspace). Installed with `pnpm install --offline --filter @dn/data-import`; the lockfile was already heavily modified by other workers before this slice.
- Host adapter: `apps/data-navigator/src/adapters/import/refresh-coordinator.ts` binds `notifyImportCommitted` / `isOperationsChatAvailable` from `@/platform/chat/operations-chat-client` and owns the singleton `operationsRefreshCoordinator`; `adapters/import/index.ts` barrel.
- Forwarding shims (no logic, no stores, no listeners): `features/data-import/lib/refresh-coordinator.ts`, `features/data-import/model/import-session-store.ts`, `features/data-import/model/types.ts`, `features/csv-parser/lib/{filter,profile,types,draft-store}.ts`, `platform/parsers/xlsx-to-csv.ts`, `platform/parsers/file-parsers/{csv,excel}-parser.ts`.
- Follow-up move: `pipeline/{import-pipeline,summarize,helpers,use-import-history,types}` and `screens/{DataImportScreen,ports}` plus `components/reject-rows-dialog` now live in `@dn/data-import` (`./pipeline`, `./screens`). The pipeline takes an `ImportIngestPort` (DuckDB upload, summarize, list, telecom dataset profile, import-committed notification); the screen takes an `ImportScreenHost` (access, router, shell/journey state, Electron/Tauri file dialog and drop, LAN announce/subscribe, logout, app commands, dataset store accessors). Primitives come from `@dn/ui/*` subpaths; table-name sanitising comes from `@dn/data-engine`.
- Host adapters in `apps/data-navigator/src/adapters/import/`: `ingest.ts` (`importIngest`: `loadUploadPathToDuckDB`, `duckdbClient`, telecom `getTelecomDatasetProfile`, operations refresh coordinator), `DataImportScreen.tsx` (`useImportHost`: auth `useDashboardAccess`, `next/navigation`, shell/journey stores, LAN, `electron-fs`, `useAppCommands`), `refresh-coordinator.ts`. The `features/data-import/{lib,model,screens,components}` files are thin forwarding shims that bind `importIngest`.
- `DatasetFormat` in the package pipeline types was narrowed to the persisted contract (`csv | tsv | txt | parquet | pq`) so `addDataset` accepts it without a cast; the parsers never produced the extra values.
- Test fix: the two `import-pipeline` suites no longer assert the host `sanitizeUploadTableName` mock was called (the package now calls `@dn/data-engine` directly); the resulting `tableName` assertion is unchanged.
- `tests/features/csv-parser/lib/draft-store.test.ts`: replaced the `@/platform/storage` mock (the gate no longer exists in the package) with a `navigator.storage` fake toggle; assertions unchanged.

## 5. Verification (T047)

| Check | Result |
| --- | --- |
| `pnpm --filter @dn/data-import build` / `typecheck` / `test` | pass (3 files / 11 tests) |
| App vitest `tests/features/data-import tests/features/csv-parser tests/platform/parsers tests/features/data-import-migration-compat.test.ts` | pass (10 files / 286 tests in `tests/features/data-import`; final combined run: 34 collab/shell/settings files pass) |
| Mixed-import identity: `tests/features/data-import-migration-compat.test.ts` | pass: legacy and package `useImportSession`, `operationsRefreshCoordinator`, `createRefreshCoordinator` are the same references; one notification per `(datasetId, generation)` |
| Import-triggered operations refresh parity | `tests/features/data-import/refresh-coordinator.test.ts` passes through the shim |
| Rollback rehearsal: `tests/features/migration-rollback-rehearsal.test.ts` | pass: a legacy v1 OPFS `csv-parser-draft.json` loads through the package `loadDraft`; `saveDraft` writes the identical key set and `version: 1`; `clearDraft` removes it; a synthetic CSV imported through the package pipeline with a fake `ImportIngestPort` yields a dataset the real `useDataStore` accepts with the legacy field set and `source: "upload"`, `format: "csv"` |
| Built consumer: `@dn/data-import built distribution` in `external-portability.test.mjs` | 2/2 pass, rerun after the pipeline/screen move |
| App typecheck (`tsc --noEmit -p apps/data-navigator`) | clean |
| Not performed | real DuckDB ingest of a file (native engine is behind the port; covered by the existing pipeline suites with a fake port); packaged Tauri check |

## 6. Rollback

Revert the working-tree diff for `packages/data-import` (src, tests, manifest, tsdown config), `src/adapters/import`, the shim files listed in §4, `draft-store.test.ts`, the new compat test and the appended portability suite. No storage key, OPFS file, or schema changed, so pre- and post-slice workspaces reopen identically without conversion. The lockfile edit is additive (three existing deps + zustand for one importer).

## 7. Lead Follow-Ups

1. Add `"@dn/data-import"` to `transpilePackages` in `next.config.ts` (currently absent) and `@source "../../packages/data-import/src";` in `globals.css` (wizard classes).
2. Build `@dn/data-import` (and `@dn/documents`, `@dn/telecom`) before app tests/typecheck in CI ordering.
3. `.dependency-cruiser.js` / `check-architecture.mjs`: allow `@dn/data-import` → `papaparse`, `exceljs`, `simple-statistics`, `zustand`; keep the no-app/native rule.
4. Contract the shims once `import-pipeline.ts`, `DataImportScreen.tsx` and tests import canonical paths; update `vitest.config.ts` / stryker / mutation paths for `features/data-import/model/{helpers,summarize}.tsx` only if those files move.

## 8. Contraction Closeout (T047)

- Removed `src/features/csv-parser/**` and `src/features/data-import/**`. Consumers (src, tests, `vi.mock` paths) now import `@dn/data-import/{csv,session,pipeline,screens}` directly; `model/types.ts` consumers split to `@dn/data-import/session`.
- Retained host files, moved with `git mv` to `src/adapters/import/` (they bind the native ingest adapter, so they are host code, not shims): `import-pipeline.ts` (binds `importIngest` to `importBatch`/`processFilePath`), `use-import-history.ts` (binds `importIngest` + `isElectron`), `summarize.ts` (binds `importIngest` to `fetchFullTableColumnInfo`; the pure mappers are re-exported from the package). `DataImportScreen.tsx`, `ingest.ts`, `refresh-coordinator.ts` were already adapters.
- Config repoints: `vitest.config.ts` coverage threshold now targets `packages/data-import/src/pipeline/helpers.tsx`; `stryker.config.mjs` mutates `packages/data-import/src/pipeline/summarize.ts`.
- `DatasetFormat` check: `packages/data-import/src/pipeline/types.ts` declares `"csv"|"tsv"|"txt"|"parquet"|"pq"`. At `HEAD` the persisted `Dataset.format` was `SupportedExtensions | "csv"|"tsv"|"txt"|"parquet"|"pq"` and `SupportedExtensions` is exactly `"csv"` (`src/shared/types.ts`), so the unions are identical. The persisted `data-navigator-datasets` reader still casts `d.format ?? "csv"` unchanged. No widening needed. App typecheck (including `adapters/import/DataImportScreen.tsx`) is clean.
- Compat test `tests/features/data-import-migration-compat.test.ts` now asserts the refresh coordinator notifies once per commit generation (the shim identity assertions became tautological and were removed).
- Verification: `pnpm --filter @dn/data-import run test` 3 files / 11 tests pass; app `vitest run tests/features` 214 files / 3504 tests pass; `tooling/tests/{source-copy-build,pack-validation,external-portability,package-boundaries}` pass (updated closure expectation: `@dn/data-import` now closes over `@dn/data-engine`). Mixed-import identity: single package instances now, since no second import path exists. Built consumer: packed-tarball external consumer run passes. Rollback rehearsal is synthetic only (no real user data); no storage key or schema changed.
