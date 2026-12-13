# Phase-0 Behavioral, Persistence, and Visualization-Pilot Baseline Audit

**Date**: 2026-12-04 | **Branch**: `feat/tauri-migration` | **HEAD**: `bfb02840b37b71990aadf6730329b855bacee88b` | **Worktree**: Dirty (323 pre-existing modified/untracked/deleted entries from ongoing Tauri and Moudir operations work; concurrent phase-0 workers own task generation and guardrail edits)

**Discovery Method**: `graphify-out/` is not present in this checkout; targeted static inspection (`rg`, file reads) and small targeted Vitest contract suites were used. No source files, manifests, rules, or existing design docs were modified.

## 1. Persisted Readers, Writers, Keys, Versions, and Hydration Precedence

### 1.1 Zustand Persisted Stores

| Store / Module | Storage Key | Version | Backing Storage & Namespace | Source File | Notes / Risks |
| --- | --- | --- | --- | --- | --- |
| `useSettingsStore` | `data-navigator-settings` (`STORAGE_KEYS.settings`) | `5` | `createDrizzleStorage({ namespace: "settings" })` | `apps/data-navigator/src/core/stores/settings-store.ts` | Also reads legacy `data-navigator-dashboard-access-v1` on migration; backup uses `data-navigator-settings-backup` via `features/settings/lib/settings-backup.ts`. |
| `useDataStore` | `data-navigator-datasets` (`STORAGE_KEYS.datasets`) | `1` | `createDrizzleStorage()` (`namespace: "store"`) | `apps/data-navigator/src/core/stores/data-store.ts` | Partializes out `loadedTableNames` so DuckDB tables re-register on reload. |
| `useFoldersStore` | `data-navigator-folders` (`STORAGE_KEYS.folders`) | `1` | `createDrizzleStorage({ namespace: "store" })` | `apps/data-navigator/src/core/stores/folders-store.ts` | Backfills `starred` and `parentId` on migrate. |
| `useActivityStore` | `workspace-activity-v1` (`STORAGE_KEYS.workspaceActivity`) | `1` | `createDrizzleStorage({ namespace: "store" })` | `apps/data-navigator/src/core/stores/activity-store.ts` | Prunes unknown event types and caps length. |
| `useAppContextStore` | `app-context-v1` (`STORAGE_KEYS.appContext`) | `1` | `createDrizzleStorage({ namespace: "store" })` | `apps/data-navigator/src/core/stores/app-context-store.ts` | Coerces invalid `activeDomain` to `"telecom"`. |
| `useAppSessionStore` | `telecom-session-context-v1` (`STORAGE_KEYS.telecomSessionContext`) | `1` | `createDrizzleStorage({ namespace: "store" })` | `apps/data-navigator/src/core/stores/app-session-store.ts` | Coerces missing `tableName` to `TELECOM_TABLE_BASE`. |
| `useDashboardHistoryStore` | `data-navigator-dashboard-history` (`STORAGE_KEYS.dashboardHistory`) | `1` | `createDrizzleStorage({ namespace: "dashboard-history" })` | `apps/data-navigator/src/core/stores/dashboard-history-store.ts` | Partializes `entries` and `undoneIds`. |
| `useCollabHubStore` | `collab-hub-store` (`STORAGE_KEYS.collabHubStore`) | `2` | `createDrizzleStorage({ namespace: "settings" })` | `apps/data-navigator/src/core/stores/collab-hub-store.ts` | Also reads/writes `collab:username` (`STORAGE_KEYS.collabUsername`) directly in `localStorage`. |
| `useDesktopStore` | `data-navigator-desktop` (`STORAGE_KEYS.desktop`) | `2` | `createDrizzleStorage({ namespace: "desktop" })` | `apps/data-navigator/src/features/desktop/store/desktop-store.ts` | Resets `minimized: false` in `partialize`; subscribes to `onDocumentSaved` from `platform/viz/save-bytes.ts`. |
| `useShellStore` | `data-navigator-shell` (`STORAGE_KEYS.shell`) | `1` | `createDrizzleStorage({ namespace: "shell" })` | `apps/data-navigator/src/features/dashboard-shell/shell/shell-store.ts` | Partializes `sidebarCollapsed` and `desktopMode`. |
| `useTelecomStore` | `telecom-session-v1` (store-local, not in `STORAGE_KEYS`) | default (`0`) | `createDrizzleStorage({ namespace: "store" })` | `apps/data-navigator/src/features/telecom/store.ts` | **Dual reader/writer hazard**: `features/telecom/hooks/use-telecom-ui.ts` ALSO reads and writes `localStorage["telecom-session-v1"]` directly with `{ state, version: 0 }`, bypassing `createDrizzleStorage`. |
| `useAIRuntimeStore` | `ai-runtime` (store-local, not in `STORAGE_KEYS`) | default (`0`) | `createDrizzleStorage({ namespace: "settings" })` | `apps/data-navigator/src/platform/ai/provider/store.ts` | Partializes `providerId` and `model`; falls back to default provider if stale `providerId` is persisted. |
| `useWidgetRegistry` | `formulator-widget-registry-v1` (store-local, not in `STORAGE_KEYS`) | default (`0`) | Default Zustand `localStorage` (NO `createDrizzleStorage`) | `apps/data-navigator/src/features/data-formulator/core/widget-registry.ts` | Direct visualization-pilot persistence target; stores `FormulatorWidget[]` including `chartSpec`, `result`, `attachedTo`, `pinnedAt`. |

### 1.2 Non-Zustand Browser Storage, Cookies, IndexedDB, and Tokens

- `localStorage` direct keys: `theme` (`components/theme-provider.tsx` + `features/settings/components/settings-effects.tsx`, also mirrored best-effort to drizzle settings), `telecom-lan-peer-v2` / `telecom-lan-ws-url-v2` / `telecom-lan-room-v2` / `telecom-lan-pairing-code-v1` (`platform/lan/lan-collab.ts`), `telecom-overview-display-mode-v1` (`features/telecom/lib/telecom-time-store.ts`), `data-navigator:collab-sound-enabled` & `data-navigator:acoustic-theme` (`features/collaboration/lib/collab-audio.ts`), `dn:moudir-mascot-position` & `dn:moudir-mascot-calm` (`features/dashboard-shell/companion/moudir-mascot.tsx`), `data-navigator:excel-comments:<path|name>` (`features/desktop/screens/OfficeFileEditor.tsx`), `reader-view-state` prefix keys (`features/desktop/lib/reader-view-state.ts`), and one-shot CRDT migration keys `annotations:<sectionId>` and `audit:events` (`features/collaboration/collab/collab-hub-crdt.ts`).
- `sessionStorage` keys: `dn_runtime_mode` (`platform/runtime-mode.ts`, which actively removes any legacy `localStorage["dn_runtime_mode"]` copy so every session starts offline).
- IndexedDB databases: `dn-room-<id>` and `collab-app-doc` (`platform/collab/room-doc.ts` and `platform/collab/persistence.ts`), telecom analytics cache DB (`features/telecom/lib/analytics-cache.ts`), and export branding DB (`core/branding/export-branding.ts`).
- Auth / LAN contracts: `dn_guest_session` cookie (`server/require-guest-moderator.ts`), `dn-session` and `dn-invite` JWT `typ` values (`platform/lan/lan-common.ts`).

### 1.3 Native Rust SQLite Schemas (`apps/data-navigator/src-tauri/src/`)

- `settings.db` (`src-tauri/src/settings.rs`): tables `app_setting`, `audit_log`, `analytics_snapshot_history` (unversioned `CREATE TABLE IF NOT EXISTS`).
- `chat.db` (`src-tauri/src/chat.rs`): `PRAGMA user_version = 4` with atomic migrations:
  - v1: `chat_conversation`, `chat_message` (including serialized `parts` JSON)
  - v2: `analysis_result`, `analysis_result_ref` (`ON DELETE RESTRICT`)
  - v3: `conversation_scope`, `turn_scope`
  - v4: `investigation`, `finding`, `finding_event`, `operations_brief`, `brief_action`, `source_family`, `source_family_binding`, `saved_analysis`, `refresh_run`
- `auth.rs`: tables `user`, `account`, `session`.

### 1.4 Hydration Precedence and Transport Shim (`drizzle-storage.ts` & `settings-client.ts`)

`apps/data-navigator/src/platform/storage/drizzle-storage.ts` implements a synchronous-first `localStorage` working copy backed by SQLite `app_setting` via `apps/data-navigator/src/platform/settings/settings-client.ts`:

- **Warm path (`localStorage` hit)**: `getItem` returns the `localStorage` string immediately. On first read per session (`durablySynced` module-level `Set<string>`), if `canUseSettingsApi()` is true, it fires a one-time idempotent background `putAppSettingRemote(namespace, name, local)` upsert. Thus **`localStorage` always wins when both exist**.
- **Cold path (`localStorage` miss)**: If `canUseSettingsApi()` is true, `getItem` awaits `getAppSettingRemote(namespace, name)`, backfills `localStorage`, and returns the durable string. On error, it calls `onError("get", name, error)` and returns `null`.
- **Write path (`setItem` / `removeItem`)**: Mutates `localStorage` synchronously first, marks `durablySynced`, and fires async `putAppSettingRemote` / `deleteAppSettingRemote`.
- **Transport shim**: `settings-client.ts` still checks `window.electronSettings`, which is installed at runtime by `apps/data-navigator/src/platform/desktop/tauri-bridge.ts` mapping `.get/.set/.delete/.export` to Tauri commands `settings_get`, `settings_set`, `settings_delete`, `settings_export`. Any migration moving `createDrizzleStorage` or `settings-client` must preserve this adapter seam and `durablySynced` singleton identity.

## 2. Singleton Instances and State Ownership Hazards

| Singleton | Location | Mechanism | Migration Risk |
| --- | --- | --- | --- |
| `echarts` core registry | `apps/data-navigator/src/platform/viz/echarts-core.ts` | Single `echarts.use([...])` side-effect registering 11 chart types, 9 components, 2 renderers | Split module instance between `@dn/visualization` and app causes blank charts; both main-thread `ReactEChartsCore` (`chat-chart-artifact.tsx`, `telecom/components/echart.tsx`, `canal-sunburst-explorer.tsx`) and `src/workers/chart.worker.ts` must resolve ONE `echarts/core` registry. |
| Chart worker proxy & ID counter | `apps/data-navigator/src/platform/viz/chart-client.ts` | Module-level `worker`, `proxy`, `unavailable`, `nextId` | Duplicate module instances spawn two Web Workers and collide chart IDs (`1, 2, ...`). Currently hard-codes `new URL("../../workers/chart.worker.ts", import.meta.url)`. |
| Document export listeners | `apps/data-navigator/src/platform/viz/save-bytes.ts` | Module-level `savedListeners = new Set<SavedDocumentListener>()` | `desktop-store.ts` subscribes via `onDocumentSaved`, while telecom exporters (`pdf-export.ts`, `xlsx-export.ts`, `docx-export.ts`, `pptx-export.ts`) call `saveBytes`. Splitting instances silently breaks desktop saved-document notifications. |
| Widget registry store | `apps/data-navigator/src/features/data-formulator/core/widget-registry.ts` | Zustand `useWidgetRegistry` persisted to `formulator-widget-registry-v1` | Mixed old/new imports during Phase 2 must reexport the exact same store instance or pinning/unpinning diverges and double-writes `localStorage`. |
| Durable-sync dedup set | `apps/data-navigator/src/platform/storage/drizzle-storage.ts` | Module-level `durablySynced = new Set<string>()` | Duplicate instances trigger duplicate startup SQLite upserts on every hydrated store. |
| Import refresh coordinator | `apps/data-navigator/src/features/data-import/lib/refresh-coordinator.ts` | `createRefreshCoordinator()` with `inFlight` Map, `completed` Set, `queueTail` Promise | Duplicate instances break `(datasetId, generation)` deduplication and serialization. |
| Plugin composition maps | `apps/data-navigator/src/composition/plugins.config.ts` & `feature-composition.ts` | `HOST_PLUGINS`, `ACTIVE_PLUGIN_DESCRIPTORS`, `HOST_PLUGIN_BY_ID`, `HOST_PLUGIN_BY_APP_ID` | Single source of truth for 6 active plugins (`collaboration`, `catalog`, `import`, `settings`, `analytics`, `documents`), dependency validation (`MissingServiceDependencyError`), and reverse-order rollback/deactivation. |

## 3. Native Command Shapes and Operations-Chat Implementation

### 3.1 Operations-Chat Client (`apps/data-navigator/src/platform/chat/operations-chat-client.ts`)

`operations-chat-client.ts` already implements the reference injectable-port pattern (`TauriCommandInvoker`, defaulting to `rawInvoke` from `@tauri-apps/api/core` guarded by `isTauriRuntime()`), throwing `OperationsChatCapabilityError` (`code: "E_CAPABILITY_UNAVAILABLE"`) outside Tauri and `ChatScopeRevisionConflictError` (`code: "revision-conflict"`) on optimistic concurrency conflicts. All 18 commands match `tauri::generate_handler!` in `apps/data-navigator/src-tauri/src/lib.rs`:

- **Recipes & Results**: `moudir_register_turn_recipes`, `analysis_result_get`, `analysis_result_ref_add`, `analysis_result_ref_remove`
- **Conversation Scope**: `chat_scope_get`, `chat_scope_set`
- **Investigations & Briefs**: `investigation_get`, `brief_list`, `brief_get`, `brief_save_revision`, `brief_action_update`
- **Source Families, Saved Analyses & Refresh**: `source_family_bind`, `saved_analysis_create`, `saved_analysis_set_refresh`, `refresh_on_import_committed`, `refresh_run_list`, `refresh_run_cancel`, `refresh_adopt`

### 3.2 Desktop Bridge (`apps/data-navigator/src/platform/desktop/tauri-bridge.ts`)

Exposes Tauri `invoke` wrappers for runtime mode (`runtime_*`), auth (`auth_*`), settings/audit/snapshots (`settings_*`, `analytics_*`), chat history/sessions (`chat_history_*`, `chat_session_*`), filesystem (`fs_*`), DuckDB (`duckdb_*`), models/llama/embeddings (`models_*`, `llama_*`, `embed_*`), collaboration (`collab_*`), Pyodide (`pyodide_*`), telecom spec (`telecom_spec_*`), office/PDF/SVG (`excel_*`, `pdf_export_typst_report`, `svg_render_to_png`), voice (`voice_*`), RAG (`rag_*`), and sandbox (`sandbox_*`).

### 3.3 Contract Duplication Between `@dn/analytics` and `@dn/ai-assistant`

`packages/analytics/src/metric-contracts.ts` and `packages/ai-assistant/src/contracts/operations-scope.ts` currently declare 22 duplicated types/interfaces (`MetricId` through `SnapshotProvenance`). `operations-scope.ts` additionally defines 17 assistant/tool-specific contracts (`RegisterTurnRecipesInput` through `ChatScopeState`), and `packages/ai-assistant/src/contracts/operations-workflows.ts` owns workflow contracts (playbooks, investigations, briefs, refresh runs). Phase 1 can safely make `@dn/analytics` the canonical owner of the 22 shared types and have `@dn/ai-assistant` reexport them without creating any cycle.

## 4. Visualization Pilot, Worker, CSS, and Build Consumers

### 4.1 Current Visualization Split

- `packages/visualization/src/index.ts` currently exports only pure math/PRNG utilities (`chart-math.ts`, `seeded-rng.ts`, `stats-core.ts`). `apps/data-navigator/src/platform/viz/seeded-rng.ts` and `stats-core.ts` are already forwarding shims (`export * from "@dn/visualization"`).
- Pure or near-pure candidates in `features/data-formulator/core/`: `types.ts`, `constants.ts`, `helpers.ts`, `sql.ts`, `chart-statistics.ts`, `chart-options.ts`, `result-chart-adapter.ts`, `widget-registry.ts` (depends only on `zustand`, `./types`, `@/shared/id`).
- Host-coupled visualization files requiring explicit port injection before moving:
  - `apps/data-navigator/src/features/data-formulator/core/duckdb-bridge.ts`: imports `useDesktopStore` (`@/features/desktop/store/desktop-store`) and `runReadOnlyQuery` (`@/platform/duckdb/duckdb`).
  - `apps/data-navigator/src/features/data-formulator/components/moudir-chat/chat-chart-artifact.tsx`: imports `useDashboardHistoryStore`, `useDataStore`, `runReadOnlyQuery`, `useWidgetRegistry`, `useMoudirChatStore`, `@/components/ui/*`, `echarts-for-react/lib/core`, and `@/platform/viz/echarts-core`.
  - `apps/data-navigator/src/platform/viz/chart-client.ts`: hard-codes relative worker URL `../../workers/chart.worker.ts`.
  - `apps/data-navigator/src/platform/viz/save-bytes.ts`: imports `@/platform/electron/electron-fs` (`hasElectronFS`, `saveFileDialog`, `writeLocalFile`).
  - `apps/data-navigator/src/platform/viz/use-uplot.ts`: imports side-effect CSS `"uplot/dist/uPlot.min.css"`.

### 4.2 Worker, CSS, Next.js, and Legacy Bridge Consumers

- **Worker build (`apps/data-navigator/build-workers.mjs`)**: Bundles `src/workers/chart.worker.ts` → `public/workers/chart.worker.js` using `rolldown` (`tsconfig: "./tsconfig.json"`, `codeSplitting: false`) after running `copyWorkerAssets()`. `chart.worker.ts` imports `echarts` from `@/platform/viz/echarts-core`.
- **Next.js config (`apps/data-navigator/next.config.ts`)**: Uses `output: "export"` (static export) and `transpilePackages: ["@dn/core", "@dn/ui", "@dn/data-engine"]`. `@dn/visualization`, `@dn/ai-assistant`, and `@dn/analytics` are NOT listed in `transpilePackages`; moving React client components into `@dn/visualization` requires either verified built ESM output with preserved `"use client"` directives or adding the package to `transpilePackages`.
- **Tailwind CSS v4 scanning (`apps/data-navigator/src/app/globals.css`)**: Line 3 declares `@source "../../packages/ui/src";` only. Moving Tailwind-styled components into `@dn/visualization` (or other packages) will silently drop utility classes unless `@source` is expanded to scan those packages.
- **Legacy `@dn/electron-bridge` consumer count**: Zero TypeScript source imports in `apps/` or `packages/`. Only referenced in `apps/data-navigator/package.json` (`"@dn/electron-bridge": "workspace:*"`), `tooling/tests/source-copy-build.test.mjs`, and `tooling/tests/external-portability.test.mjs`.

## 5. Existing Targeted Contract Test Baseline

Executed small targeted test suites only (no broad builds, installs, or edits):

| Command / Suite | Files | Tests | Result | Notes |
| --- | --- | --- | --- | --- |
| `pnpm --filter @dn/visualization run test` | 2 | 5 | **PASS** | `chart-math.test.ts`, `visualization.test.ts` |
| `pnpm --filter @dn/analytics run test` | 4 | 14 | **PASS** | Includes `metric-contracts.test.ts`, `plugin-descriptor.test.ts`, `components.test.tsx`, `format.test.ts` |
| `pnpm --filter @dn/ai-assistant run test` | 3 | 3 | **PASS** | `prompt-builder.test.ts`, `moudir-assistant.test.ts`, `chat-panel.test.tsx` |
| Targeted app persistence, composition, visualization & operations Vitest batch (19 files) | 19 | 298 | **PASS** | `drizzle-storage`, `persist-helpers`, `storage-constants`, `settings-client`, `plugin-composition`, `plugin-config`, `chart-client`, `chart-export`, `chart-options`, `OffscreenChart`, `save-bytes`, `echarts-registration`, `chat-chart-artifact`, `result-chart-adapter`, `operations-contracts-parity`, `tauri-tool-events`, `scope-context-bar`, `operations-workflows`, `refresh-coordinator`. Pre-existing benign warnings: Vite CJS `vitest.config.ts` warning and jsdom `HTMLCanvasElement.getContext()` log in `echarts-registration`. |
| Core persisted stores Vitest batch (`tests/core/stores/*.test.ts`) | 8 | 271 | **PASS** | `activity-store`, `app-context-store`, `app-session-store`, `collab-hub-store`, `dashboard-history-store`, `data-store`, `folders-store`, `settings-store`. |

**Pre-existing failures observed in tested scope**: None (36 test files, 591 tests passed). Broad workspace tests, full typecheck, Rust `cargo test`, Playwright E2E, and architecture/portability checks were intentionally not run in this bounded read-only audit and remain unverified here.

## 6. Performance Measurement Status (SC-006)

SC-006 same-machine 5-run median latency measurements (startup-to-ready, chart-action-to-render, chat-submit-to-first-visible-event in production build mode) were **not executed** in this bounded read-only audit because production builds and E2E harnesses are out of scope for this task. These measurements remain **missing baseline evidence** that must be captured before contracting Phase 2 (visualization pilot) or Phase 3 (assistant/operations).

## 7. Missing Proof Needed Before Capability Moves & Next-Slice Readiness

### Missing Proof Before Moving Code

1. **Mixed-import singleton identity tests**: No existing test verifies that importing `useWidgetRegistry`, `echarts`, `getChartProxy`, `saveBytes`/`onDocumentSaved`, or `createDrizzleStorage` via both old (`@/platform/...` or `@/features/...`) and new (`@dn/...`) entrypoints shares one store/registry/listener set and emits exactly one persistence write.
2. **Restart-during-hydration & dual-copy tests**: `drizzle-storage.test.ts` tests warm/cold paths, but no test exercises an interrupted hydration or the `telecom-session-v1` dual-writer collision between `features/telecom/store.ts` and `features/telecom/hooks/use-telecom-ui.ts`.
3. **Built-package external consumption & CSS/client-directive proof**: `@dn/visualization` currently has no UI entrypoints, no Tailwind `@source` entry in `globals.css`, and no Next.js `transpilePackages` or `"use client"` bundle verification.
4. **Rollback rehearsal fixture**: No deterministic synthetic persisted workspace fixture exists yet for rehearsing a Phase 2 slice code-revert while reopening pre- and post-slice `formulator-widget-registry-v1` and `chat.db` state.
5. **SC-006 baseline latencies**: Must be recorded on the target machine in production build mode before contracting UI slices.

### Next-Slice Readiness and Blockers

- **Phase 1 (Shared ownership & host seams) — READY** once the concurrent Phase-0 guardrail worker updates `.dependency-cruiser.js`. `packages/analytics/src/metric-contracts.ts` and `packages/ai-assistant/src/contracts/operations-scope.ts` have 100% matching shared declarations (verified by `operations-contracts-parity.test.ts`), and `operations-chat-client.ts` already provides the injectable invoker pattern.
- **Phase 2 (Visualization pilot) — CONDITIONAL (4 concrete prerequisites)**:
  1. Inject worker factory into `chart-client.ts` / `OffscreenChart.tsx` so `@dn/visualization` never constructs `new URL("../../workers/chart.worker.ts", import.meta.url)`.
  2. Inject `saveBytes` host FS adapter (or keep `save-bytes.ts` as an app adapter) and preserve the single `onDocumentSaved` listener set consumed by `desktop-store.ts`.
  3. Decouple `duckdb-bridge.ts` from `useDesktopStore` and `runReadOnlyQuery`, and inject query/history/dataset/chat ports into `chat-chart-artifact.tsx`.
  4. Update `apps/data-navigator/src/app/globals.css` (`@source`) and verify Next.js static export (`output: "export"`) with `@dn/visualization` client entrypoints and the single `echarts/core` registry shared with `chart.worker.ts`.
- **Phase 4 (Telecom) pre-identified blocker**: Resolve the `telecom-session-v1` dual-writer between `features/telecom/store.ts` and `features/telecom/hooks/use-telecom-ui.ts` before migrating telecom persistence.
