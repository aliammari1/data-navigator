# Composition Slice B Evidence: Desktop Chrome and Shell Navigation (`@dn/desktop`)

Base commit `bfb0284` on `feat/tauri-migration`; dirty tree preserved, nothing reset, staged or committed. Persisted keys (`data-navigator-desktop`, `data-navigator-shell`, `data-navigator-dashboard-history`, `app-context-v1`, `workspace-activity-v1`) are untouched: no store definition, `partialize`, `version` or storage key was edited, and the singleton `desktopStoreBindings` in `core/stores/desktop-store.ts` is still the only `createDesktopStore` call. Every moved component reads the store through the existing `DesktopChromeHost.desktop` binding (same instance, same hydration order).

## 1. Moved into `@dn/desktop` (implementation, line counts after move)

| Destination (`packages/desktop/src/…`) | Lines | From (`apps/data-navigator/src/composition/…`) | Host port / binding |
| --- | ---: | --- | --- |
| `components/hud.tsx` (`HudLayer`, toast/progress API) | 460 | `desktop/components/hud.tsx` | none (local id generator replaces `@/shared/id`) |
| `components/snapshot-artifact.tsx`, `components/snapshots-layer.tsx` (`SnapshotsLayer`, `captureSnapshot(bindings, …)`) | 253 | `desktop/components/{snapshot-artifact,snapshots-layer}.tsx` | `DesktopChromeHost.desktop`; app `captureSnapshot` in `adapters/desktop/chrome-host.tsx` |
| `components/hover-explain.tsx` (`Explainable`, explanation cache) | 250 | `desktop/components/hover-explain.tsx` | new `DesktopChromeHost.assistant.useAI` |
| `components/select-to-ask.tsx` | 351 | `desktop/components/select-to-ask.tsx` | `DesktopChromeHost.assistant.{useAI,askMoudir}` |
| `command/commands.ts` (resolver, fuzzy match, calculator), `command/command-result-card.tsx`, `command/spotlight.tsx` | 472 + 101 + 185 | `desktop/core/commands.ts`, `desktop/components/{command-result-card,spotlight}.tsx` | `CommandsHost` (launcher apps, online, desktop snapshot, Moudir ask); `DesktopChromeHost.resolveCommands` |
| `menu/universal.tsx` (universal menu groups) | 380 | `desktop/core/menu/universal.tsx` | none (needs only package constants); subpath `@dn/desktop/universal-menu` |
| `apps/sticky-notes-app.tsx` | 614 | `desktop/apps/StickyNotesApp.tsx` | `DesktopFilesHost.copyText` (replaces the `@dn/collaboration/crdt` import) |
| `apps/recycle-bin-screen.tsx` | 370 | `desktop/apps/RecycleBinScreen.tsx` | `DesktopFilesHost.{addFolder,removeCatalogExport,restoreDataset}` |
| `screens/file-explorer-screen.tsx` | 962 | `desktop/screens/FileExplorerScreen.tsx` | `DesktopFilesHost.{useFolders,useCatalogExports,addFolder}` |
| `screens/shell-overview-screen.tsx` | 412 | `shell/screens/shell-overview-screen.tsx` | `ShellOverviewHost` (engine/model/LAN probes, storage quota, Parquet cache ops, store counts) |
| `nav/app-sidebar.tsx` (presentational `AppSidebar`) | 171 | `shell/nav/app-sidebar.tsx` | props from host + `ShellNavProvider` (router `Link`) |
| `topbar/topbar.tsx` (presentational `Topbar`) | 262 | `shell/topbar/topbar.tsx` | props/slots from host + `ShellNavProvider` |
| `files-host.tsx`, `shell/overview-host.tsx` | 66 + 83 | new ports | — |

New package entries/exports: `./sticky-notes`, `./recycle-bin`, `./file-explorer`, `./shell-overview`, `./universal-menu` (tsdown entries + `package.json` exports; screens stay separate lazy entries so `next/dynamic` code splitting is preserved); everything else is exported through `@dn/desktop/ui`. Package dependencies added with versions already in the repo: `@dn/core: workspace:*` (formatBytes) and `sonner: 2.0.7`. **Lead action:** `pnpm install` refresh of the lockfile (an install already ran during validation and resolved both; node_modules links for the two exist).

## 2. App bindings (genuinely app-local)

| File | Why it stays |
| --- | --- |
| `adapters/desktop/chrome-host.tsx` (extended: `assistant`, `resolveCommands`, bound `Spotlight`/`SnapshotsLayer`/`SelectToAsk`/`Explainable`, `captureSnapshot`) | Binds app store, registry, AI hook, Moudir bridge. |
| `adapters/desktop/files-host.tsx`, `adapters/desktop/desktop-apps.tsx` | Bind folders/data stores and clipboard helper to the file-surface port; bound screens consumed by `app-registry`. |
| `composition/desktop/core/commands.ts` (now 27 lines) | Binds launcher registry, runtime mode, desktop store snapshot and `moudir-bridge` to the package resolver; keeps the module path tests mock. |
| `composition/shell/screens/shell-overview-screen.tsx` (now 38 lines) | Binds duckdb-fs, storage, status hooks and app stores to `ShellOverviewHost`. |
| `composition/shell/nav/app-sidebar.tsx`, `composition/shell/topbar/topbar.tsx` | Compute role/guest/plugin-filtered nav sections, breadcrumbs, page title, theme, lock/sign-out and wire product slots (`ModelStatusPill`, `TopbarPresence`, dataset picker, bell) around the package chrome. |
| `composition/desktop/core/app-registry.tsx` (import specifiers only) | App registry wiring; allowed to stay. |
| `composition/shell/nav/{nav-config,nav-breadcrumbs,guest-route-guard}.ts`, `shell/dashboard-layout.tsx`, `shell/dashboard-boot.tsx`, `shell/use-*` probes, `shell/shortcuts.ts`, `components/{dashboard-client-shell,workspace-reveal-controller}.tsx` | Route IA/French copy/guest permission filtering, layout and route glue over auth/settings/shell stores and native probes. |
| `desktop/core/menu/{menu-composer,use-menu-context}`, `menu/apps/*`, `core/moudir-bridge.ts` | Per-product menu content and the Moudir store bridge; registry/plugin wiring. |

## 3. Not moved (remaining gaps, honest)

Still app-local implementation in assigned scope, each needing a larger port than this pass could land: `components/desktop-icons.tsx` (956; data/folders stores, data-exporter, Moudir bridge), `components/desktop-context-menu.tsx` (454; folders/shell stores, widget registry owned by assignment widgets), `components/desktop.tsx` (440; composes the above), `components/inspector.tsx` + `inspector/*` (≈1,010; data store, DuckDB queries, AI, CRDT), `components/menubar.tsx` (234; widget telecom data, theme), `components/dock-extras.tsx` jump list (product recent documents), `core/menu/universal`-adjacent `menu/apps/*` (≈1,000, product content), `shell/nav/sidebar-collab-tracker.tsx`, `topbar/{topbar-presence,model-status-pill}.tsx` (LAN/AI-assistant coupled), `shell/dashboard-layout.tsx` (route/auth glue). `ShellOverview`, sidebar and topbar are presentation-only in the package; nav-config remains product data.

## 4. Validation (this working tree)

- `packages/desktop`: `tsc --noEmit` clean; `tsdown` build passes; package vitest 2 files / 6 tests pass; `node --test --test-name-pattern="desktop built distribution" tooling/tests/external-portability.test.mjs`: 3/3 pass (declared imports only, no app alias/native, `"use client"` on UI entry).
- `pnpm run typecheck:app`: no errors in my files; remaining errors are other workers' in-flight imports (`DocumentEditorScreen`, `PdfViewerScreen`, `OfficeAppScreen`, `adapters/desktop/widgets-layer`).
- `pnpm run check:architecture`: pass (25 advisory warnings, all pre-existing direction; one new advisory `chrome-host.tsx → composition/desktop/core/moudir-bridge`, same class as existing ones). `pnpm run check:deps:packages`: 0 errors (2 unrelated orphan warnings).
- Targeted app vitest `tests/features/{desktop,dashboard-shell}`, `tests/features/desktop-migration-compat.test.ts`, `tests/composition` (after other workers' dists settled): 94 files / 1,157 tests pass. Earlier runs showed transient unresolved `@dn/telecom|documents|collaboration` dist imports from concurrent rebuilds, which cleared on retry.
- Test edits (specifier rewrites only, plus intentional fixture swap): `desktop-file-tags`, `file-explorer-tag-manager`, `recycle-bin-screen`, `sticky-notes` now import the bound screens from `@/adapters/desktop/desktop-apps` (`getTagColorClass` from `@dn/desktop/file-explorer`); `app-registry`/`use-menu-context` mocks retargeted; `hover-explain` imports `@dn/desktop/ui`; `universal.test.ts` drops the store mock and asserts the package's real wallpaper/palette ids.
- `biome check --write` applied to changed files (warnings only).

## 5. Follow-up pass: remaining Assignment B scope

Moved (line counts after move): `@dn/desktop` `components/desktop-icons.tsx` (≈960), `components/desktop-context-menu.tsx` (≈455), `components/desktop.tsx` (≈445, canvas root), `components/inspector.tsx` + `components/inspector/*` (≈1,010), `components/menubar.tsx` (≈230); `@dn/collaboration/ui` `SidebarCollabTracker` (≈190) and `TopbarPresence` (≈190), using the existing collaboration `host/` ports (LAN, pathname, router) plus `visible`/`Link` props; `@dn/ai-assistant/ai-elements/model-status-pill` (≈330, props: status, `isOnline`, `OnlineModeGate`, `SettingsLink`).

New ports: `DesktopFilesHost` grew dataset/folder/catalog operations, `useTablePreview`, exports and clipboard (types from `@dn/data-catalog/model`); `DesktopChromeHost` gained `setDesktopMode`, `widgetSize`, `useTheme`, `useHeadlineMetric`, `useMenuGroups`, and `QuickLook`/`WidgetsLayer` slots; `assistant.askMoudir` accepts `datasetId`/`file`/`autoSend`. New app bindings: `adapters/desktop/{bind-surface,desktop-surfaces}.tsx`; `composition/shell/topbar/model-status-pill.tsx` is now a 25-line binding; app `sidebar-collab-tracker.tsx` and `topbar-presence.tsx` were deleted (consumers import `@dn/collaboration/ui`). Package manifest note for the lead: `@dn/desktop` now declares `@dn/data-catalog: workspace:*` (types and `getUniqueFolderName`/`extractTemporalInfo`); lockfile/install is the lead's.

Retained with reasons: `shell/dashboard-layout.tsx` — route/auth/session wiring (lock, session-expiry subscriptions, guest route guard, first-import redirect, iframe detection) over app stores; `shell/nav/{nav-config,nav-breadcrumbs,guest-route-guard}`, `app-sidebar.tsx`, `topbar.tsx` — product IA and role/guest filtering around the package chrome; `core/menu/{menu-composer,use-menu-context}`, `menu/apps/*`, `moudir-bridge.ts`, `app-registry.tsx` — product menu content and registry wiring; `dock-extras.tsx` jump list — product recent documents. Moved files that need provider wrapping are bound in `adapters/desktop/desktop-surfaces.tsx`.

Validation: package `tsc` clean for desktop and collaboration; desktop build, package tests (6) and the `@dn/desktop` built-distribution portability test pass; `pnpm run typecheck:app` clean; app tests `tests/features/{desktop,dashboard-shell}`, `desktop-migration-compat`, `tests/composition`: 94 files / 1,157 tests pass; `check:architecture` passes (26 advisory). `check:deps:packages` reports 11 errors none in my files (ai-assistant → `@dn/visualization` unresolved while that dist rebuilt; telecom export circulars). Test edits: context-menu test mock retargeted to `desktopStoreBindings`; sidebar/topbar presence tests render the package components with `Link`/`visible` props after importing `@/adapters/collab` (host configuration); inspector test imports the bound inspector. `ai-assistant` `tsc` showed transient unresolved `@dn/ui/*` while `@dn/ui` rebuilt.
