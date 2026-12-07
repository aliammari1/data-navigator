# Slice 5F Evidence: Desktop Shell (`@dn/desktop`) & Host Adapter

Base commit `bfb0284` on `feat/tauri-migration`; dirty tree preserved, nothing reset, staged or committed.

## 1. Consumer inventory & persistence (T060)

Persisted keys (frozen, unchanged): `data-navigator-desktop`, `data-navigator-shell`, `data-navigator-dashboard-history`, `theme`; `app-context-v1` and `workspace-activity-v1` remain in their own core stores, untouched.

| Legacy path | Disposition |
|---|---|
| `features/desktop/store/desktop-store.ts` | Forwards to `@/core/stores/desktop-store` (the single app-bound instance). Store logic lives in `@dn/desktop` (`createDesktopStore`). |
| `features/dashboard-shell/shell/shell-store.ts` | Forwards to `@/core/stores/shell-store` (single bound instance of `createShellStore`). |
| `features/desktop/core/{layout,dnd,types}.ts`, `core/menu/{types,window-context}`, `features/dashboard-shell/shell/first-import-journey.ts` | Moved to `@dn/desktop` (`/dnd`, `/menu`, root); legacy files forward. |
| `components/{app-menubar,snap-overlay,snap-layouts-menu,window-tabs,window-frame,dock,dock-window-preview,launcher,workspaces-menu}`, `components/inspector/*`, `dashboard-shell/components/{page-header,screen-state}` | Moved to `@dn/desktop/ui`; chrome components are bound to the app host in `adapters/desktop/chrome-host.tsx`; legacy files forward. |
| `dock-extras.tsx` | `DockProgressRing`/`useDockMagnify` moved; `DockJumpList` (recent documents) stays app-owned and is injected as a host slot. |
| `nav/{nav-button,nav-group}`, `nav` model (`NavItem`, badge tones, `isNavItemActive`/`isNavGroupActive`), `topbar/{notifications-bell,dataset-picker,format-helpers}`, `shell/use-click-outside`, `companion/{moudir-mascot-menu,moudir-mascot-voice}`, `command/command-palette` (`CommandPalette`, `createNavSearch`) | **Moved** to `@dn/desktop` (`/ui`; the nav model is the server-safe `@dn/desktop/nav` entry). Host services cross narrow ports: `ShellNavHost` (router `Link`, collaboration trigger, collaboration availability) bound once in `adapters/desktop/shell-chrome.tsx` and provided by `AppSidebar`; `NotificationsBell` takes already-filtered items + `onClear`; `DatasetPicker` takes datasets/active id/loaded tables + `onSelect`/`onUpload`; `CommandPalette<Item extends NavItem>` takes `searchPages(query)` (ranking via the package's `createNavSearch`, role/guest/availability filtering supplied by the host), datasets, folders, `canBrowseCatalog` and `onNavigate`/`onSelectDataset`/`onOpenFolder`/`onCycleTheme`, bound in `adapters/desktop/command-palette.tsx` (router, stores, theme, dashboard access, plugin-aware collaboration availability). `cmdk` 1.1.1 and `fuse.js` 7.4.2 are declared in `packages/desktop`; `features/dashboard-shell/command/command-palette.tsx` was deleted and `dashboard-layout.tsx` imports the adapter. The product policies stay app-side in the adapter (activity type → category/icon/tone, app-context + activity write on dataset select). |
| Everything in §1b | **Stay in app** with a recorded reason. |

### 1a. Relocation out of `src/features/`

Everything that remained under `apps/data-navigator/src/features/desktop` and `src/features/dashboard-shell` is classified in §1b as product composition and was moved (directory move, no copy; unstaged per the no-staging rule) to `src/composition/desktop` and `src/composition/shell`. Paths in §1/§1b/§3b that read `features/desktop/...` or `features/dashboard-shell/...` describe the pre-relocation locations; the same relative sub-paths now live under `composition/desktop/` and `composition/shell/`. Every importer in `src`, `tests`, `evals`, `scripts` and the mutation/stryker/semgrep path lists was rewritten by exact specifier (`features/desktop` → `composition/desktop`, `features/dashboard-shell` → `composition/shell`); test directories keep their names (`tests/features/{desktop,dashboard-shell}`). Persisted keys, the single `@/core/stores/{desktop,shell}-store` instances, routes and plugin registration are untouched. Reusability re-check: the only module with no host import is `shell/shell/shortcuts.ts` (a product shortcut table consumed by settings) and `use-shell-shortcuts.ts` needs `tinykeys` (a new dependency for the package), so nothing further moved to `@dn/desktop`.

`.dependency-cruiser.js` rules `core-stays-independent`, `platform-stays-independent`, `shared-stays-light` and `ui-primitives-stay-pure` (and the matching `scripts/check-architecture.mjs` core/platform checks) now also name `src/composition/`, so they stay honest after the move.

### 1b. App-local modules and classification against `ownership-map.md` ("reusable behavior/UI → `@dn/desktop`; app registry wiring, routes/layouts, product composition stay")

| Module | Class | Reason it stays |
|---|---|---|
| `core/app-registry.tsx`, `core/menu/apps/*`, `core/menu/{app-commands,menu-composer,universal,use-menu-context}`, `core/commands.ts`, `core/moudir-bridge.ts`, `core/context-bus.ts`, `core/data-context-menus.ts` | Product composition | App registry/plugin wiring and per-app menu content naming product screens, commands and Moudir; the map assigns "app registry wiring" to the app. |
| `components/desktop.tsx`, `desktop-icons`, `desktop-context-menu`, `icon-context-menu`, `hud`, `hover-explain`, `quick-look`, `select-to-ask`, `snapshot-artifact`, `snapshots-layer`, `notifications-center`, `menubar`, `spotlight`, `command-result-card`, `widgets/*` | Product composition | Compose desktop canvas with product data (datasets, folders, telecom KPIs, Moudir, auth/collab). Their generic parts (window frame, dock, launcher, snap, tabs, workspaces, app menubar, inspector shell) are already in the package. |
| `components/inspector.tsx`, `inspector/{identity-card,overview-panel,profiling-panel,types}` | Product composition | Panels render `Dataset`/folder date-organizer/context-bus domain types; the generic inspector shell (header, tabs, data/tools panels, empty state, prompt pill) is in `@dn/desktop/ui`. |
| `screens/{DocumentEditorScreen,OfficeAppScreen,PdfViewerScreen,FileExplorerScreen,DataExplorerScreen,ChartBuilderScreen,TelecomDesktopScreen,FileRouteScreen}`, `apps/{RecycleBinScreen,StickyNotesApp}` | Product screens | Screen wiring over app stores, Moudir bridge, AI and native FS. |
| `lib/{data-exporter,date-report-generator,editable-export}` | Product logic | Read app stores/telecom config and `@dn/ai-assistant` export types (see slice-evidence-documents.md). |
| `nav/app-sidebar.tsx`, `topbar/topbar.tsx`, `topbar/topbar-presence.tsx`, `nav/sidebar-collab-tracker.tsx`, `components/collab-shell-bar`, `live-cursors`, `lan-access-gate`, `lan-control-center`, `workspace-reveal-controller`, `dashboard-client-shell`, `shell/dashboard-layout`, `shell/dashboard-boot`, `nav/guest-route-guard.ts` | Product composition | Layouts, guest route guard, LAN access gate, auth/role filtering, LAN peers and collaboration presence: the map keeps routes/layouts/gates in the app (T061). The reusable leaves they render (`NavButton`, `NavGroup`, `NotificationsBell`, `DatasetPicker`) now come from `@dn/desktop/ui`. |
| `nav/{nav-config,nav-breadcrumbs}.ts` | Product data | Route IA, French copy, guest permission filtering; typed against the package `NavItem` model (`NavItem extends ShellNavItem`). |
| `topbar/model-status-pill.tsx`, `shell/use-model-status.ts`, `use-lan-status`, `use-engine-info`, `use-internet-status` | Product composition | Compose `@dn/ai-assistant` model selector UI and native model/LAN/engine probes; a `@dn/desktop → @dn/ai-assistant` dependency would invert the map. |
| `companion/moudir-mascot.tsx`, `-awareness`, `-context`, `-drop`, `-glance` | Product composition (assistant-coupled) | Mascot orchestration is the Moudir chat/voice/import entry point: it reads `ChatMessage` parts, the data store, telecom time store and the import pipeline. Its pure leaves (quick menu, dictation) moved; message-part presentation belongs with the assistant slice. |

## 2. Ownership

- `packages/desktop/src`: `contracts`, `model` (canvas/snap/icon-layout), `core/{layout,dnd}`, `menu/types`, `window-context`, `store/{desktop-store,shell-store}` (factories taking `storageKey`, `storage`, `getApp`), `shell/first-import-journey`, `chrome-host.tsx` (`DesktopChromeHost` port: store bindings, `getApp`, pinned/launcher apps, `useOnline`, `captureSnapshot`, jump-list slot, animated icons), `components/*`.
- `getApp` is supplied by the app's plugin-aware registry, so a disabled plugin's app is omitted (`openApp` of an unregistered app returns `undefined`; tested), and enablement/order/activation cleanup stay in composition.
- `apps/data-navigator/src/core/stores/desktop-store.ts` is the only `createDesktopStore` call (key `STORAGE_KEYS.desktop`, drizzle write-through storage) and also exports `desktopStoreBindings` for the chrome host. The `onDocumentSaved` mirroring side effect stays in the app. The earlier type error at `desktop-store.ts:1287` is gone; `canvas-file-tree.tsx:164` is not in my ownership.
- `react-rnd` (already an app dependency, same version) and `motion`, `lucide-react`, `@dn/ui` are declared by `packages/desktop`; `zustand` is a peer. No new external dependency versions.

## 3. Validation

- `pnpm --filter @dn/desktop run build` / `typecheck` / `test`: pass (3 tests).
- Mixed-import identity & persisted keys: `apps/data-navigator/tests/features/desktop-migration-compat.test.ts` (old/new store paths are the same objects; persist names are the frozen keys; layout/journey/window provider/SnapOverlay forward to package objects; unregistered apps omitted).
- App vitest `tests/features/{desktop,dashboard-shell}`, `tests/composition`, `tests/core`: pass except items in §4.
- Built external consumer: `@dn/desktop built distribution` in `tooling/tests/external-portability.test.mjs` (ESM+CJS stores from injected storage, disabled/missing app returns undefined, `"use client"` on `ui.js`/`ui.cjs`, declared imports only, no app alias/native): pass.
- App `tsc`: no errors in desktop/dashboard-shell/adapters-desktop files. `check:architecture` passes (advisory: `core/stores/desktop-store.ts` imports `features/desktop/core/app-registry`, pre-existing direction until the registry moves to composition).
- Failed-activation rollback and reverse-order cleanup are exercised by the existing `tests/composition/plugin-composition.test.ts`, which this slice does not change.

## 3b. T061/T062 closing work

- Mixed-import identity: after consumer migration there is a single bound store module per store. `tests/features/desktop-migration-compat.test.ts` now proves the chrome host and app consumers share the same `useDesktopStore`/`useDesktopActions` instance and the frozen keys.
- Contracted shims (consumer count zero, deleted): `features/desktop/{store/desktop-store,core/{dnd,layout,types},core/menu/{window-context,types},components/{dock,dock-window-preview,launcher,snap-overlay,snap-layouts-menu,window-frame,window-tabs,workspaces-menu,app-menubar,inspector/{data-panel,empty-state,header,prompt-pill,tab-button,tools-panel}}}` and `features/dashboard-shell/{shell/{shell-store,first-import-journey,feature-composition,use-click-outside},components/{page-header,screen-state},nav/{nav-button,nav-group},topbar/{dataset-picker,notifications-bell,format-helpers}}`. ~125 app/test files were retargeted to `@/core/stores/{desktop,shell}-store`, `@dn/desktop{,/ui,/dnd,/menu}`, `@/adapters/desktop`, `@/composition/host-features`. The `core/layout` mocks in two tests now spread `importOriginal` of `@dn/desktop`.
- Hydration precedence and persisted keys unchanged (`partialize`, `version`, key names identical to baseline); `app-context-v1` and `workspace-activity-v1` untouched.
- Disabled-plugin omission and failed-activation rollback: see slice-evidence-documents.md §3b (same composition, `tests/composition/documents-plugin.test.ts`) and the existing `plugin-composition.test.ts`; desktop app omission via `getApp` is covered in `plugin-config.test.ts` and `@dn/desktop` stores tests.
- New tests: `tests/features/dashboard-shell/command-palette.test.tsx` (search ranking, host callbacks, catalog hidden when not browsable), `tests/features/dashboard-shell/shell-chrome.test.tsx` (nav/bell/picker through the host ports), `packages/desktop/tests/rollback.test.ts`, nav-model case in `tooling/tests/external-portability.test.mjs`.

### Rollback rehearsal (SC-003)

1. Persisted envelopes are byte-compatible with the baseline `bfb0284` stores: `packages/desktop/tests/rollback.test.ts` asserts the exact key + `version` + persisted field set for `data-navigator-desktop` (v2, 15 fields) and `data-navigator-shell` (v1, 2 fields) written by the package stores, and that a baseline-shaped payload hydrates and is read back unchanged.
2. Reverting = restore the files in §5; the baseline stores read the very same keys/versions, so no data conversion or migration step exists in either direction. `data-navigator-dashboard-history`, `app-context-v1`, `workspace-activity-v1` are not written by any moved code.

## 4. Investigated flakiness (resolved)

- `moudir-mascot.test.tsx` `cursor-pointer`: the assertion is correct (the mascot passes `cursor-pointer` on its `CommandItem`s and `@dn/ui` `cn` merges it). The failure came from the app `components/ui/command.tsx` working copy being an uncommitted shadcn regeneration that imported `cn` from the stray `cn` package (see slice-evidence-ui.md) and did not merge `className` like the `@dn/ui` primitive. It now forwards to `@dn/ui/command`; the test passes unchanged and the assertion was not weakened.
- Office/exporter timeouts: under 16 busy-loop CPU contention the workbook editors failed `findByRole("region", {name})` after 1000ms (testing-library default `asyncUtilTimeout`) because parsing a workbook with exceljs and mounting the grid takes ~1-2s even unloaded, and the exporter suites touch the 5s default test timeout on cold exceljs/pptxgenjs init. Fix at the root, assertions unchanged: `configure({ asyncUtilTimeout: 5000 })` in `tests/setup.ts` and `testTimeout: 20_000` in `vitest.config.ts` (shared files, minimal lines). Verified: 21 office/powerpoint/word/spreadsheet/lib files, 107 tests pass with 16 concurrent busy loops. Earlier "Failed to resolve @dn/*" failures in the same runs were other workers rebuilding `dist/` mid-run, not load.

## 5. Rollback & lead actions

- Rollback: revert the files of this slice (packages/desktop, `adapters/desktop/{chrome-host,shell-chrome}.*`, `core/stores/{desktop,shell}-store.ts`, `features/{desktop,dashboard-shell}` deletions/retargets). No key/format change; stored workspaces reopen identically.
- Shared-file lines (desktop/documents only): `apps/data-navigator/tests/setup.ts` (asyncUtilTimeout), `apps/data-navigator/vitest.config.ts` (testTimeout). `next.config.ts` already lists `@dn/desktop`/`@dn/documents` in `transpilePackages` and `globals.css` has both `@source` lines. No edits to `composition/*`.
- Lead-owned: `pnpm-lock.yaml` (refreshed for `cmdk`/`fuse.js`). `@dn/desktop` is not yet a `dist` build prerequisite in turbo for app tests (app resolves built dist).
- Remaining advisory (now a named rule): `core/stores/desktop-store.ts` → `composition/desktop/core/app-registry` (the store binds the plugin-aware registry, and core's `dashboard-history-store` consumes the store, so relocating the binding is not a cheap change; it stays the single instance).
