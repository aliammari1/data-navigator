# Phase 5B Slice Evidence: Data Catalog & Folders (`@dn/data-catalog`)

**Date**: 2026-12-04 | **Branch**: `feat/tauri-migration` | **Rollback Baseline HEAD**: `bfb02840b37b71990aadf6730329b855bacee88b` | **Worktree**: Dirty (pre-existing unrelated changes preserved; no reset, revert, or commit performed)

## 1. Scope and Ownership Boundary

This slice moves portable data catalog and folders logic, hooks, and reusable client UI components (`FoldersScreen`, `FolderTree`, `ExplorerView`, `DetailsPanel`, `BulkActionBar`, `ContextMenu`, `DatasetPreview`, `DateOrganizeModal`, `EmptyState`, `FilterChips`, `FolderModals`) from `apps/data-navigator/src/features/folders/` into `@dn/data-catalog` while keeping `.` and `./model` pure, `./plugin` intact, and exposing React client UI/hooks under `./ui` with `"use client"` preserved. Host-specific dependencies (Zustand stores, Next.js router, DuckDB preview query, AI structured generation, local file deletion, desktop DnD/menu/toast wiring) are injected through explicit ports/props, and moved files in `apps/data-navigator/src/features/folders/` become thin forwarding-only compatibility shims or host adapters.

### Owned Paths Modified / Created

- `packages/data-catalog/**` (expanded pure `./model` and `.` exports, new `src/ports.ts`, new `./ui` client entrypoint with `"use client"` preserved, package unit tests)
- `apps/data-navigator/src/features/folders/**` (thin forwarding shims and host-adapter wrappers binding app stores/navigation/desktop ports to `@dn/data-catalog` and `@dn/data-catalog/ui`)
- `apps/data-navigator/tests/features/data-catalog-migration-compat.test.ts` (new)
- `specs/002-package-ownership-migration/slice-evidence-data-catalog.md` (this file)

### Explicitly Untouched Out-of-Scope Files

- `apps/data-navigator/src/core/stores/folders-store.ts` (retained untouched; wired into `@dn/data-catalog/ui` via app host-adapter shims)
- `apps/data-navigator/next.config.ts` (lead follow-up if `@dn/data-catalog` needs `transpilePackages`)
- `apps/data-navigator/src/app/globals.css` (lead follow-up to add `@source "../../packages/data-catalog/src";` for Tailwind v4 utility scanning)
- `apps/data-navigator/src/composition/*` and `tooling/tests/*`

## 2. Consumer Inventory

### 2.1 `apps/data-navigator/src/features/folders/*` Consumers

| Module | Production Consumers | Test Consumers |
| --- | --- | --- |
| `features/folders/screens/FoldersScreen.tsx` | `src/app/dashboard/folders/page.tsx`, `src/features/desktop/core/app-registry.tsx` | `tests/features/desktop/moudir-cross-linking.test.tsx`, `tests/features/desktop/core/app-registry.test.tsx` (mocked) |
| `features/folders/lib/date-organizer.ts` | `src/features/desktop/components/inspector.tsx` (`extractTemporalInfo`), `src/features/desktop/components/inspector/inspector-identity-card.tsx` (`TemporalExtraction`), `features/folders/components/DateOrganizeModal.tsx` | `tests/features/folders/lib/date-organizer.test.ts` |
| `features/folders/lib/folder-naming.ts` | `src/features/desktop/components/desktop-context-menu.tsx` (`getUniqueFolderName`), `features/folders/hooks/use-auto-organize.ts`, `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/lib/folder-naming.test.ts` |
| `features/folders/lib/catalog-filters.ts` | `features/folders/components/FilterChips.tsx`, `features/folders/screens/FoldersScreen.tsx` (already forwarding to `@dn/data-catalog/model`) | `tests/features/folders/catalog-filters.test.ts`, `tests/features/folders/lib/catalog-filters.test.ts` |
| `features/folders/lib/folder-tree.ts` | `features/folders/hooks/use-folder-index.ts`, `features/folders/screens/FoldersScreen.tsx` (already forwarding to `@dn/data-catalog/model`) | `tests/features/folders/lib/folder-tree.test.ts` |
| `features/folders/lib/format.ts` | `features/folders/components/{DatasetPreview,DetailsPanel,ExplorerView,FolderTree}.tsx`, `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/lib/format.test.ts` |
| `features/folders/lib/open-app.ts` | `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/lib/open-app.test.ts` |
| `features/folders/hooks/use-auto-organize.ts` | `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/hooks/use-auto-organize.test.ts` |
| `features/folders/hooks/use-folder-index.ts` | `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/hooks/use-folder-index.test.ts` |
| `features/folders/hooks/use-folder-nodes.ts` | `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/hooks/use-folder-nodes.test.ts` |
| `features/folders/hooks/use-folder-search.ts` | `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/hooks/use-folder-search.test.ts` |
| `features/folders/hooks/use-preview-rows.ts` | `features/folders/components/DatasetPreview.tsx` | `tests/features/folders/hooks/use-preview-rows.test.ts` |
| `features/folders/components/DatasetPreview.tsx` | `features/folders/screens/FoldersScreen.tsx` | `tests/features/folders/dataset-preview.test.tsx` |
| `features/folders/components/{BulkActionBar,ContextMenu,DateOrganizeModal,DetailsPanel,EmptyState,ExplorerView,FilterChips,FolderModals,FolderTree}.tsx` | `features/folders/screens/FoldersScreen.tsx` | Covered transitively via `FoldersScreen` and new `@dn/data-catalog` tests |
| `features/folders/types.ts` | All `features/folders/*` modules (already forwarding to `@dn/data-catalog`) | `tests/features/folders/**` |

### 2.2 `@dn/data-catalog` Existing Consumers

- `apps/data-navigator/src/composition/plugins.config.ts` (`catalogPluginDescriptor` from `@dn/data-catalog/plugin`)
- `apps/data-navigator/tests/composition/plugin-composition.test.ts` (`catalogPluginDescriptor` from `@dn/data-catalog/plugin`)
- `tooling/tests/source-copy-build.test.mjs` (verifies exact workspace closure `["@dn/data-catalog", "@dn/core", "@dn/ui", "@dn/plugin-sdk"]`, detached build/typecheck, and `@dn/data-catalog/plugin` consumer import)
- `tooling/tests/external-portability.test.mjs` (verifies `@dn/data-catalog/model` `buildFolderIndex` consumer import and multi-feature closure)
- `tooling/tests/pack-validation.test.mjs` (verifies packed tarball manifest)

## 3. Persisted Reader / Writer Trace (`data-navigator-folders` & `data-navigator-datasets`)

| Store | Storage Key (Frozen) | Version | Backing Storage & Namespace | Authoritative Owner (This Slice) | Readers & Writers |
| --- | --- | --- | --- | --- | --- |
| `useFoldersStore` | `data-navigator-folders` (`STORAGE_KEYS.folders`) | `1` | `createDrizzleStorage({ namespace: "store" })` | `apps/data-navigator/src/core/stores/folders-store.ts` (untouched; injected via host adapters) | `core/queries/folders.ts`, `components/moudir-chat/canvas-file-tree.tsx`, `features/dashboard-shell/command/command-palette.tsx`, `features/desktop/{store/desktop-store,apps/RecycleBinScreen,components/*,lib/date-report-generator,screens/*}`, `features/folders/{hooks/use-folder-nodes,hooks/use-auto-organize,components/DateOrganizeModal,screens/FoldersScreen}` |
| `useDataStore` | `data-navigator-datasets` (`STORAGE_KEYS.datasets`) | `1` | `createDrizzleStorage()` (`namespace: "store"`) | `apps/data-navigator/src/core/stores/data-store.ts` (untouched; injected via host adapters) | `features/folders/{hooks/use-folder-nodes,hooks/use-auto-organize,lib/open-app,components/DateOrganizeModal,screens/FoldersScreen}` plus workspace dataset consumers |

- **Zero duplicate stores or writes**: `@dn/data-catalog` does NOT instantiate any Zustand store or storage adapter. All persistence reads/writes continue flowing through the single `useFoldersStore` (`data-navigator-folders`) and `useDataStore` (`data-navigator-datasets`) instances in `apps/data-navigator/src/core/stores/`, passed into `@dn/data-catalog/ui` via props/ports.
- **Schema and key invariance**: No key name, version number, migration function, or serialization shape is modified.

## 4. Rollback Baseline and Procedure

- **Baseline commit**: `bfb02840b37b71990aadf6730329b855bacee88b` (`feat/tauri-migration`)
- **Rollback procedure** (slice-scoped only; preserves unrelated worktree edits):
  1. Restore the owned files under `packages/data-catalog/` and `apps/data-navigator/src/features/folders/` to their pre-slice versions.
  2. Delete `apps/data-navigator/tests/features/data-catalog-migration-compat.test.ts` and `specs/002-package-ownership-migration/slice-evidence-data-catalog.md`.
  3. Rebuild `@dn/data-catalog` (`pnpm --filter @dn/data-catalog run build`).
  4. No storage down-migration is required because `data-navigator-folders` and `data-navigator-datasets` keys, versions, and serialization formats are completely unchanged.

## 5. Moved vs. Retained (Actual Result, completion pass)

- **Moved to `@dn/data-catalog`**: `model/*` (adds `moudir-request.ts`: assistant question/attachment builders; routes already carried the open-app route contract); `ui/` (`"use client"`): every previous leaf plus `DatasetPreview`, `EmptyState`, `FolderModals`, `DateOrganizeModal`, `useAutoOrganize`, `usePreviewRows`, and the full `FoldersScreen` (named export `FoldersScreen`, props `{ host, initialFolderId }`). Dialog/Empty/Button come from `@dn/ui/dialog|empty|button`; `motion` was added as a package dependency (same version as `@dn/ui`).
- **Ports** (`CatalogHostPorts`, `src/ports.ts`, exported from `.`): store state + mutations, `runReadOnlyQuery`, `ai` (`generateStructured` with `ZodType<T>`), `openApp`, `navigate`, `askMoudir`/`askMoudirMultiple`, `deleteLocalFile`, `notify`, `windowId`, `subscribeWindowDrop`, `resolveDesktopFile`, `useMenuCommands`.
- **Host adapters** (`apps/data-navigator/src/adapters/catalog/`): `use-catalog-host.ts` (binds the single `useFoldersStore`/`useDataStore`, router, sonner, DuckDB, `useAI`, desktop bus), `open-app.ts` (`desktop:open-app` dispatch + Moudir bridge call), `folders-screen-host.tsx` (wraps the portable screen in `CatalogDragProvider` with the desktop `serializeDrag`).
- **App shims** in `features/folders/`: `screens/FoldersScreen.tsx`, `components/{DatasetPreview,DateOrganizeModal}.tsx`, `hooks/{use-auto-organize,use-preview-rows,use-folder-nodes}.ts` are thin host bindings; `components/{EmptyState,FolderModals}.tsx`, `lib/open-app.ts` and the earlier leaves are forwarding-only. Stores untouched (keys `data-navigator-folders` / `data-navigator-datasets`, versions unchanged; no new store).

## 6. Verification Evidence

- `@dn/data-catalog`: build pass, typecheck pass, test 3 files / 12 tests pass.
- App vitest (`tests/features/folders`, `data-catalog-migration-compat`, `desktop/core/app-registry`, `desktop/moudir-cross-linking`): 16 files, 325 tests pass.
- `pnpm run typecheck:app`: 2 errors, both pre-existing and not mine (`moudir-chat/canvas-file-tree.tsx(164)`, `desktop/store/desktop-store.ts(1287)`); zero in folders/catalog/adapters.
- `check:deps:packages`: no `data-catalog` findings.

## 7. Lead Actions / Risks

- `next.config.ts`: add `@dn/data-catalog` to `transpilePackages` if not present; `globals.css`: add `@source` for `packages/data-catalog/src` (UI Tailwind classes).
- Remove the `@/features/folders` shims once remaining consumers (desktop inspector, desktop-context-menu, command-palette, app-registry, dashboard route) import `@dn/data-catalog` / the adapter directly (T050 contraction); not done here.
- `tsdown` warns `external` is deprecated (pre-existing config key).

## 8. Contraction Closeout (T050)

- Removed `src/features/folders/**`. Forwarding-only files were retargeted to `@dn/data-catalog` (root, `/model`, `/ui`) or the host adapters; `FoldersScreen` consumers use `@/adapters/catalog/folders-screen-host`, `open-app` consumers use `@/adapters/catalog/open-app`.
- Host bindings moved with `git mv` to `src/adapters/catalog/`: `dataset-preview.tsx`, `date-organize-modal.tsx`, `use-auto-organize.ts`, `use-folder-nodes.ts`, `use-preview-rows.ts`. Reason: they bind the app-owned data/folders stores, DuckDB read-only query and platform AI to portable components. Risk to note: they currently have no production consumer (`use-catalog-host.ts` supersedes them) and are retained only because their behavioral tests (`tests/features/folders/**`) exercise them; delete both together if the lead prefers.
- `tests/features/folders/lib/format.test.ts` now imports `@dn/data-catalog/{model,ui}`; `data-catalog-migration-compat.test.ts` keeps the frozen-key and pure-helper parity checks and drops the shim identity assertions.
- Verification: `pnpm --filter @dn/data-catalog run test` 3 files / 12 tests pass; app `tests/features` 214 files / 3504 tests pass (includes folders hooks, preview, store and rehearsal suites). Folder/dataset restore parity: `data-navigator-folders` and `data-navigator-datasets` keys asserted unchanged; synthetic only.
