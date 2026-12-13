# Slice 5C Evidence: Settings Capability Ownership (`@dn/settings`) & Host Adapters

**Slice**: 5C — Settings (`@dn/settings`) & Host Settings Adapters (Tasks T051–T052)  
**Branch**: `feat/tauri-migration` | **Baseline HEAD**: `bfb02840b37b71990aadf6730329b855bacee88b`  
**Status**: Expanded & Verified (shims retained pending Phase 6 contraction)

## 1. Pre-Existing Dirty Files Preserved

Three files under `apps/data-navigator/src/features/settings/components/panels/` had pre-existing worktree changes from concurrent Tauri/Moudir work and were left untouched:

- `apps/data-navigator/src/features/settings/components/panels/ai-panel.tsx` (M)
- `apps/data-navigator/src/features/settings/components/panels/moudir-panel.tsx` (M)
- `apps/data-navigator/src/features/settings/components/panels/hardware-model-fit-card.tsx` (??)

## 2. Consumer Inventory

### 2.1 Production Source Consumers

| Consumer File | Imported Path | Imported Symbols | Notes |
| --- | --- | --- | --- |
| `apps/data-navigator/src/composition/plugins.config.ts` | `@dn/settings/plugin` | `settingsPluginDescriptor` | Already consumes package plugin descriptor |
| `apps/data-navigator/src/adapters/storage/apply-settings.ts` | `@dn/settings` | `AccentColorSchema`, `clampNumericSetting`, `DensityModeSchema`, `ThemeSchema` | Already consumes package schema |
| `apps/data-navigator/src/adapters/storage/drizzle-storage.ts` | `@/platform/settings/settings-client` | `canUseSettingsApi`, `deleteAppSettingRemote`, `getAppSettingRemote`, `putAppSettingRemote` | Forwarded to `@/adapters/settings/settings-client` |
| `apps/data-navigator/src/components/theme-provider.tsx` | `@/platform/settings/settings-client` | `getAppSettingRemote`, `putAppSettingRemote` | Forwarded to `@/adapters/settings/settings-client` |
| `apps/data-navigator/src/features/data-formulator/store/moudir-chat-store.ts` | `@/platform/settings/settings-client` | `getAppSettingRemote` | Forwarded to `@/adapters/settings/settings-client` |
| `apps/data-navigator/src/features/telecom/lib/analytics-sqlite-snapshot.ts` | `@/platform/settings/analytics-snapshot-client`, `@/platform/settings/settings-client` | Snapshot & settings remote clients | Forwarded to `@/adapters/settings/*` |
| `apps/data-navigator/src/features/telecom/lib/analytics-snapshot-legacy-migration.ts` | `@/platform/settings/settings-client` | `getAppSettingRemote`, `putAppSettingRemote` | Forwarded to `@/adapters/settings/settings-client` |
| `apps/data-navigator/src/features/settings/components/panels/moudir-panel.tsx` | `@/platform/settings/settings-client` | `getAppSettingRemote`, `putAppSettingRemote` | Pre-existing dirty file; forwarded via shim |
| `apps/data-navigator/src/app/dashboard/settings/page.tsx` | `@/features/settings/screens/SettingsScreen` | default `SettingsScreen` | App route shell |
| `apps/data-navigator/src/features/desktop/core/app-registry.tsx` | `@/features/settings/screens/SettingsScreen` | lazy `SettingsScreen` | Desktop window registry |
| `apps/data-navigator/src/features/dashboard-shell/components/dashboard-client-shell.tsx` | `@/features/settings/components/settings-effects` | `SettingsEffects` | Host wrapper delegating to `@dn/settings/ui` |

### 2.2 Test & Tooling Consumers

- **Settings unit tests**: `tests/platform/settings/settings-client.test.ts`, `tests/platform/settings/analytics-snapshot-client.test.ts`, `tests/features/settings/lib/{format,notifications,settings-backup,settings-schema,storage-stats}.test.ts`, `tests/features/settings/connection-panel.test.tsx`, `tests/features/settings-migration-compat.test.ts` (new), `tests/core/stores/settings-store.test.ts`, `tests/platform/storage/apply-settings.test.ts`, `tests/composition/plugin-composition.test.ts`.
- **Cross-feature mocks of `@/platform/settings/settings-client`**: `tests/core/stores/{activity,app-context,app-session,folders}-store.test.ts`, `tests/core/queries/{folders,folders.hooks}.test.ts(x)`, `tests/features/data-formulator/{moudir-attachments,moudir-tool-events}.test.ts`, `tests/features/telecom/lib/{analytics-sqlite-snapshot,analytics-snapshot-legacy-migration}.test.ts`.
- **Cross-feature mocks/imports of `@/features/settings/*`**: `tests/features/desktop/core/app-registry.test.tsx` (mocks `SettingsScreen`), `tests/features/collaboration/acoustic-themes.test.tsx` (imports `NotificationsPanel`).
- **Workspace portability tests**: `tooling/tests/source-copy-build.test.mjs` (verifies `@dn/settings` transitive closure is strictly `{"@dn/settings", "@dn/core", "@dn/ui", "@dn/plugin-sdk"}`), `tooling/tests/pack-validation.test.mjs`, `tooling/tests/external-portability.test.mjs`.

## 3. Persisted Reader / Writer Trace (Frozen Invariants)

| Persisted Key / Table | Readers | Writers | Storage Layer & Invariants |
| --- | --- | --- | --- |
| `data-navigator-settings` (`STORAGE_KEYS.settings`) | `useSettingsStore` (`src/core/stores/settings-store.ts`), `buildSettingsBackup` | `useSettingsStore` (Zustand `persist`, `version: 5`), `restoreSettingsFromFile` | Synchronous `localStorage` working copy + SQLite `app_setting` (`namespace: "settings"`) via `createDrizzleStorage`. Warm `localStorage` wins on boot; cold miss backfills from SQLite. |
| `data-navigator-dashboard-access-v1` (`STORAGE_KEYS.legacyDashboardAccess`) | `useSettingsStore` one-time v5 `migrate` | None (legacy read-only) | Preserved key for v5 migration of `role` and `cacheMode`. |
| `data-navigator-settings-backup` (JSON `kind` field) | `restoreSettingsFromFile` (`SettingsExportEnvelopeSchema` + `SettingsBackupSchema`) | `buildSettingsBackup` / `downloadSettingsBackup` | Backup envelope `{ kind: "data-navigator-settings-backup", version: 1, exportedAt, settings }`. Prototype-pollution keys (`__proto__`, `constructor`, `prototype`) rejected before any write. |
| `theme` (`STORAGE_KEYS.theme`) | `ThemeProvider`, `SettingsEffects` (initial-mount reconciliation) | `ThemeProvider.setTheme` (+ best-effort `putAppSettingRemote("settings", "theme", ...)`) | Bidirectional reconciliation on mount ensures login/topbar theme changes are not clobbered by stale store state. |
| Rust `settings.db` → `app_setting`, `audit_log`, `analytics_snapshot_history` (`apps/data-navigator/src-tauri/src/settings.rs`) | `settings_get`, `settings_export`, `analytics_get_audit_logs`, `analytics_snapshots_list`, `analytics_snapshots_get` | `settings_set`, `settings_delete`, `analytics_record_audit`, `analytics_snapshots_save`, `analytics_snapshots_delete` | Exposed on `window.electronSettings` and `window.electronAnalyticsSnapshots` by `tauri-bridge.ts`; consumed via `apps/data-navigator/src/adapters/settings/{settings-client,analytics-snapshot-client}.ts`. |

## 4. Ownership Relocation Summary

### 4.1 Relocated to `apps/data-navigator/src/adapters/settings/`

- `apps/data-navigator/src/adapters/settings/settings-client.ts` (canonical host bridge invoker for `window.electronSettings`)
- `apps/data-navigator/src/adapters/settings/analytics-snapshot-client.ts` (canonical host bridge invoker for `window.electronAnalyticsSnapshots`)
- `apps/data-navigator/src/adapters/settings/index.ts` (barrel export)
- `apps/data-navigator/src/platform/settings/settings-client.ts` → thin forwarding shim (`export * from "@/adapters/settings/settings-client"`)
- `apps/data-navigator/src/platform/settings/analytics-snapshot-client.ts` → thin forwarding shim (`export * from "@/adapters/settings/analytics-snapshot-client"`)

### 4.2 Moved / Consolidated into `packages/settings/src/`

- `packages/settings/src/format.ts` (`formatBytes` re-exported from `@dn/core`)
- `packages/settings/src/storage-stats.ts` (`createStorageStatsService`, `DEFAULT_STORAGE_CACHE_NAMESPACES`, portable types)
- `packages/settings/src/backup.ts` (added `downloadSettingsBackupBlob`, `restoreSettingsFromText`, `SettingsBackupService`)
- `packages/settings/src/components/SettingsEffects.tsx` (`"use client"`, `SettingsEffects`, `ACCENT_OKLCH`, `DENSITY_TOKENS`)
- `packages/settings/src/components/SettingsControls.tsx` (`"use client"`, `Section`, `SettingRow`, `NumberSetting`, `NullDisplayField`)
- `packages/settings/src/components/{SettingsView,StorageSettingsPanel,ThemeSettingsPanel}.tsx` (added `"use client"`)
- `packages/settings/src/ui.ts` (`"use client"`, new `@dn/settings/ui` entrypoint declared in `package.json` and `tsdown.config.ts`)
- Workspace dependency closure preserved (`@dn/core`, `@dn/ui`, `@dn/plugin-sdk`, `zod` only; zero `@/`, `@tauri-apps/*`, or Node builtin imports).

### 4.3 Host Wrappers / Shims in `apps/data-navigator/src/features/settings/`

- `features/settings/lib/format.ts` → pure re-export shim from `@dn/settings`
- `features/settings/lib/settings-schema.ts` → pure re-export shim from `@dn/settings`
- `features/settings/lib/storage-stats.ts` → thin host adapter binding `@/platform/storage` to `createStorageStatsService` from `@dn/settings`
- `features/settings/lib/settings-backup.ts` → thin host adapter binding `useSettingsStore`, `@/platform/settings/settings-client`, and `STORAGE_KEYS.settings` to `@dn/settings`
- `features/settings/lib/notifications.ts` → thin host adapter binding `useSettingsStore` and `sonner` to `createSettingsNotifier` from `@dn/settings`
- `features/settings/components/settings-effects.tsx` → thin host wrapper binding `useSettingsStore`, `useTheme`, `applySettings`, and `STORAGE_KEYS.theme` to `@dn/settings/ui` `SettingsEffects`
- `features/settings/components/controls.tsx` → re-exports `Section`, `SettingRow`, `NumberSetting`, `NullDisplayField` from `@dn/settings/ui`; retains Radix-bound `Toggle`, `SettingSelect`, `SliderSetting`, `QuotaBar` until those Radix primitives move to `@dn/ui`.

## 5. Rollback Baseline & Lead Follow-Ups

- **Rollback**: Revert only the files modified/created in this slice (no storage key, SQLite schema, or Tauri command changes were made; pre- and post-slice workspaces reopen identically with zero down-migration).
- **Lead follow-ups (outside disjoint ownership)**:
  1. Add `"@dn/settings"` to `transpilePackages` in `apps/data-navigator/next.config.ts` if Next.js static export requires transpiling `@dn/settings/ui`.
  2. Add `@source "../../packages/settings/src";` in `apps/data-navigator/src/app/globals.css` so Tailwind v4 scans classes in `packages/settings/src/components/*.tsx`.
  3. Before contracting `apps/data-navigator/src/platform/settings/*` shims in Phase 6, update `vi.mock("@/platform/settings/settings-client", ...)` and `vi.mock("@/platform/settings/analytics-snapshot-client", ...)` in the 11 test files listed in §2.2 to target `@/adapters/settings/*`.

## 6. Contraction Closeout (T053)

- Removed `src/features/settings/**`. `lib/format.ts` and `lib/settings-schema.ts` were pure re-exports; consumers import `@dn/settings` directly.
- Host adapters moved with `git mv` to `src/adapters/settings/`: `notifications.ts` (binds `useSettingsStore` + `sonner`), `settings-backup.ts` (binds store, settings client, storage keys), `storage-stats.ts` (binds `@/platform/storage` primitives), `settings-effects.tsx` (binds store, `useTheme`, `applySettings`, theme key).
- Host composition moved with `git mv` to `src/composition/settings/`: `SettingsScreen.tsx`, `controls.tsx` (re-exports package controls and keeps Radix-bound `Toggle`/`SettingSelect`/`SliderSetting`/`QuotaBar`), `branding-form.tsx`, and all `panels/*` (they read app stores, desktop window state and platform clients, so they stay host-side). The pre-existing dirty `ai-panel`, `moudir-panel` and untracked `hardware-model-fit-card` moved with their content intact (biome formatting only).
- `settings-migration-compat.test.ts` keeps frozen-key, backup-envelope, bridge-parity and single-write checks; the control-component identity assertion now targets `@/composition/settings/controls` versus `@dn/settings/ui`.
- Verification: `pnpm --filter @dn/settings run test` 6 files / 27 tests pass; app `tests/features` pass; backup/restore precedence and single-write count covered by `settings-migration-compat` and `settings-backup` suites (synthetic bridge). Rollback unchanged: no key or schema changed.
