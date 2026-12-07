# Slice 5E Evidence: Documents (`@dn/documents`) & Host Adapter

Base commit `bfb0284` on `feat/tauri-migration`; the tree is dirty with concurrent workers, nothing was reset, staged or committed.

## 1. Consumer inventory (T057)

| Legacy path (`apps/data-navigator/src/features/desktop/`) | Consumers | Disposition |
|---|---|---|
| `lib/blank-office-file.ts`, `lib/powerpoint-exporter.ts`, `lib/reader-view-state.ts` | `OfficeAppScreen`, `DocumentEditorScreen`, file explorer, Moudir office export, tests | Moved to `@dn/documents`; legacy file is a forwarding shim |
| `screens/{OfficeFileEditor,OfficeReadingView,PlainFileViewer,PowerPointEditingWorkspace,WordEditingWorkspace}.tsx`, `components/ReaderViewControls.tsx` | `app-registry`, `DocumentEditorScreen`, `PdfViewerScreen`, tests | Moved to `@dn/documents/ui`; legacy files forward to the host-bound exports in `@/adapters/documents` |
| `lib/data-exporter.ts`, `lib/date-report-generator.ts`, `lib/editable-export.ts` | telecom report flow, `OfficeAppScreen`, `DocumentEditorScreen` | **Stay in app**: they read `useDataStore`/`useFoldersStore`/telecom config (`@/features/telecom/*`) and `@dn/ai-assistant` export types. Moving them would make `@dn/documents` depend on `@dn/telecom`/app stores. |
| `screens/{DocumentEditorScreen,OfficeAppScreen,PdfViewerScreen}.tsx` | `app-registry` | **Stay in app** (product screens): they compose Moudir bridge (`askMoudir`), `useAI`, folders/data stores, DnD between windows and Electron/Tauri FS. They consume the moved editors through the legacy shims. |

Persistence: documents own no persisted key. Stored files live in `data-navigator-desktop` (`desktopFiles`), written only through the app-bound desktop store.

## 2. Ownership

- `packages/documents/src`: `blank-office-file`, `office-templates`, `executive-themes`, `powerpoint-exporter`, `reader-view-state`, `contracts`, `host.tsx` (`DocumentsHost` port + `DocumentsHostProvider`/`useDocumentsHost`), `components/*` (`OfficeFileEditor`, `OfficeReadingView`, `PlainFileViewer`, `PowerPointEditingWorkspace`, `WordEditingWorkspace`, `ReaderViewControls`, `OfficeTemplateCard`), `plugin/` descriptor. Exports: `@dn/documents`, `@dn/documents/ui` (`"use client"`), `@dn/documents/plugin`.
- Host port (`DocumentsHost`): `readLocalFile`, `writeLocalFile`, `copyText`, `print`, `download`, `useWindowId`, `useIsActiveWindow`, `useStoredFile`, `useFileActions`, `addFile`.
- `apps/data-navigator/src/adapters/documents/documents-host.tsx` binds the port to Electron/Tauri FS (`@/platform/electron/electron-fs`), clipboard, `window.print`, the singleton desktop store and window context, and exports host-bound screens (`bindHost`). Old and new paths share the same bound component objects.
- Primitives come from `@dn/ui` subpaths. No new external dependencies (docx, exceljs, papaparse, pptxgenjs, lucide-react, sonner already used by the app).

## 3. Validation

- `pnpm --filter @dn/documents run build` / `typecheck` / `test`: pass (4 files, 11 tests).
- Mixed-import identity: `apps/data-navigator/tests/features/documents-migration-compat.test.ts` (legacy exports === package/adapter objects; one bound screen per path).
- App vitest `tests/features/desktop`, `tests/features/dashboard-shell`, `tests/composition`, `tests/core`: all document/office/spreadsheet tests pass (49 office tests pass in isolation; a few timed out once under concurrent-worker load and passed on rerun).
- Built external consumer: `node --test --test-name-pattern="built distribution" tooling/tests/external-portability.test.mjs` includes `@dn/documents built distribution` (ESM+CJS execution, `"use client"` on `ui.js`/`ui.cjs`, only declared imports, no app alias, no native runtime): pass.
- `pnpm run check:deps:packages`: no violations in `packages/documents`. `pnpm run check:architecture`: passes (4 advisory warnings, none new for documents).
- App `tsc`: no errors in documents files. One error is in `adapters/documents/documents-host.tsx` and `adapters/chat/install-chat-ui.tsx`: `@/platform/collab/copy-text` re-exports `@dn/collaboration/crdt`, whose built `dist` was not present while the collaboration worker rebuilt it. It resolves once `@dn/collaboration` is built.

## 3b. T058/T059 closing work

- Plugin descriptor: `documentsPluginDescriptor` (`@dn/documents/plugin`) is registered exactly once in the existing `src/composition/plugins.config.ts` `HOST_PLUGINS` (the source of `ACTIVE_PLUGIN_DESCRIPTORS`, consumed by `composition/host-features` → `feature-composition.ts`); no second registration was added. `tests/composition/documents-plugin.test.ts` proves: one registration and one screen/navigation/command after composing the active set; every documents contribution is omitted when the plugin is disabled (and `isFeatureAvailable("documents")` follows the toggle store); an activated documents plugin is rolled back in reverse order (`settings` then `documents`) when a later plugin's activation fails, with the failing plugin never deactivated.
- Consumers migrated and shims removed: `features/desktop/{lib/{reader-view-state,blank-office-file,powerpoint-exporter},components/ReaderViewControls,screens/{OfficeFileEditor,OfficeReadingView,PlainFileViewer,PowerPointEditingWorkspace,WordEditingWorkspace}}` now have zero consumers and were deleted. Screens import host-bound components from `@/adapters/documents`; pure helpers/types import `@dn/documents` or `@dn/documents/ui`. `tests/features/documents-migration-compat.test.ts` asserts the adapter exposes host-bound (not raw package) screens.
- Rollback rehearsal: documents own no persisted key; stored files live in `data-navigator-desktop.desktopFiles` (verified byte-compatible in `packages/desktop/tests/rollback.test.ts` and slice-evidence-desktop.md). Restoring the legacy files needs no conversion; document `dataUrl`/`versionHistory` shapes are unchanged.
- Office/exporter timeouts: root cause and fix in slice-evidence-desktop.md §4 (107 tests green under 16 CPU burners).

## 4. Rollback

No storage key, file format or schema changed. Rollback = revert the files in this slice (packages/documents, `adapters/documents`, the legacy `features/desktop/{lib,screens,components}` shims back to their HEAD content); workspaces written before/after reopen identically (zero conversion).

## 5. Lead actions / risks

- Contraction done (see §3b).
- `next.config.ts` `transpilePackages` and `globals.css` `@source` for `@dn/documents` are lead-owned; verify they list `@dn/documents`.
- Plugin descriptor wiring verified (see §3b).
