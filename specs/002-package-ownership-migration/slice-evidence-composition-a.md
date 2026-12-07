# Composition Slice A Evidence: Documents, Data Screens, Telecom Desktop Screen

Scope: `apps/data-navigator/src/composition/desktop/{screens/{PdfViewer,DocumentEditor,OfficeApp,DataExplorer,ChartBuilder,TelecomDesktop}Screen.tsx, lib/*, components/quick-look.tsx, components/widgets/*}`. Relocation was not ownership; each file's reusable implementation now lives in the owning package and reaches stores, native calls, the window manager, DuckDB and the assistant only through narrow ports bound in `apps/data-navigator/src/adapters`.

## Moved implementation

| Former app file (lines) | New owner | Lines | Host seam |
| --- | --- | --- | --- |
| `screens/PdfViewerScreen.tsx` (1300) | `packages/documents/src/screens/PdfViewerScreen.tsx` (export `PdfViewerScreen` from `@dn/documents/ui`) | 1285 | `DocumentsHost` (extended) |
| `screens/DocumentEditorScreen.tsx` (924) | `packages/telecom/src/ui/screens/DocumentEditorScreen.tsx` | 915 | `DocumentsHost` via `useDocumentsHost()` |
| `screens/OfficeAppScreen.tsx` (745) | `packages/telecom/src/ui/screens/OfficeAppScreen.tsx` | 749 | `DocumentsHost` |
| `lib/date-report-generator.ts` (800) | `packages/telecom/src/domain/date-report-generator.ts` | 798 | new `telecomDateReportHost` port |
| `lib/editable-export.ts` (108) | telecom half in `packages/telecom/src/domain/editable-export.ts`; Moudir capture/render in `apps/data-navigator/src/adapters/telecom/moudir-export.ts` | ~75 + 40 | `telecomExportHost.renderMoudirExport` |
| `screens/DataExplorerScreen.tsx` (486) | `packages/data-catalog/src/ui/screens/DataExplorerScreen.tsx` (`@dn/data-catalog/ui`) | 494 | `DataExplorerPorts` prop |
| `screens/ChartBuilderScreen.tsx` (476) | `packages/visualization/src/ui/ChartBuilderScreen.tsx` (`@dn/visualization/ui`) | 509 | `ChartBuilderPorts` prop (incl. `EChart` renderer) |
| `screens/TelecomDesktopScreen.tsx` (307) | `packages/telecom/src/ui/screens/TelecomDesktopScreen.tsx` | 296 | extended `telecomShellHost` |
| `components/quick-look.tsx` (744) | `packages/desktop/src/components/quick-look.tsx` (`@dn/desktop/quick-look`) | 795 | `QuickLookHost` prop |
| `components/widgets/widgets-layer.tsx` (204) | `packages/desktop/src/components/widgets-layer.tsx` (`@dn/desktop/widgets-layer`) | 188 | props (`sizeOf`, `renderBody`, `onMove`, `onConfigure`, `onRemove`) |
| `components/widgets/widget-registry.tsx` (111) | `packages/telecom/src/ui/widgets/widget-registry.tsx` (+ `widgetRemovalLabel`, `widgetConfigChoices` that deduplicate the two copies of the removal label and the KPI metric menu) | 155 | none |
| `components/widgets/clock-widget.tsx` (52), `pinned-chart-widget.tsx` (40) | `packages/telecom/src/ui/widgets/` | 52 / 40 | none |

`composition/desktop/lib/` and `composition/desktop/components/widgets/` no longer exist. `composition/desktop/screens/` now only holds `FileRouteScreen.tsx` (not in this assignment; specifiers retargeted).

## Ownership decisions that deviate from the assignment text

- Report generation (`date-report-generator`), the editable-export snapshots, `DocumentEditorScreen` and `OfficeAppScreen` went to `@dn/telecom`, not `@dn/documents`. They read telecom domain types and exporters (`TelecomPdfExportOptions`, `generateTelecomDeckBrief`, `CANAL_CONFIG`, `computeAIInsights`, …) and assistant deck types; `@dn/documents` depends only on `@dn/ui`, `@dn/core`, `@dn/desktop` and must stay below telecom. `@dn/telecom` now consumes `@dn/documents` (editors, templates, host). It must not depend on `@dn/ai-assistant` (the external-portability gate forbids assistant specifiers in published dists), so the Moudir snapshot is an editor-view structural type and its capture/render (which use `generateExecutivePresentation`) are bound by the app through `telecomExportHost.renderMoudirExport`. No cycle: neither documents nor assistant depends on telecom.
- `PdfViewerScreen` stays in `@dn/documents`; it has no telecom coupling.
- `EChart` (the themed chart surface) still lives in `@dn/telecom/ui/components/echart`, and `@dn/visualization` cannot import telecom, so the chart builder receives it through `ChartBuilderPorts.EChart`. Moving `echart.tsx` into visualization is the follow-up that removes that port (it is imported by many telecom components outside this assignment).
- `TelecomReportRuntimeProvider` (composition/telecom, another worker's file) is injected through `telecomShellHost.ReportRuntimeProvider`; drop that member once the provider moves into `@dn/telecom`. `TelecomLoadingPanel` was a presentational helper defined in that file; the package now owns `ui/components/telecom-loading-panel.tsx` (the runtime file's own copy can re-export it).

## Host bindings (app side, adapters only)

- `adapters/documents/documents-host.tsx`: `DocumentsHost` extended (`hasLocalFileAccess`, `runReadOnlyQuery`, `openApp`, `askMoudir`, `useGenerateText`, `useDesktopFiles`, `useActiveDataset`, `useCatalogExport(s)`, `updateCatalogExport`; `addFile` now returns the id and accepts an optional id). `bindHost` exported; `pdf-viewer-screen.tsx`, `document-editor-screen.tsx`, `office-app-screen.tsx` bind the provider per screen so lazy loading stays per screen.
- `adapters/desktop/ask-moudir.ts` (adds `openApp` from the singleton desktop store to the bridge), `widgets-layer.tsx`, `quick-look.tsx`.
- `adapters/catalog/data-explorer-screen.tsx`, `adapters/viz/chart-builder-screen.tsx`.
- `adapters/telecom/date-report-host.ts` (imported by `bind-host.ts`), `shell-host.tsx` (adds `ReportRuntimeProvider`, `openApp`, `askMoudir`, `setActiveDataset`).
- Consumer specifiers rewritten: `app-registry.tsx`, `desktop.tsx`, `desktop-context-menu.tsx`, `FileRouteScreen.tsx`, `moudir-canvas.tsx`, `app/dashboard/{document,pdf}/[exportId]/page.tsx`, `adapters/telecom/export-host.ts`, and tests (`vi.mock` paths now `@dn/telecom/ui/screens/DocumentEditorScreen`, `@dn/telecom/domain/editable-export`, `@dn/telecom/ui/widgets/widget-registry`). `date-report-generator.test.ts` binds the query host and imports the date-report host binding.

## Retained app-local files (reason)

- `adapters/telecom/use-widget-telecom-data.ts`: binds app stores (data, desktop, telecom session) to the package hook `@dn/telecom/ui/widgets/use-widget-telecom-data`.
- `adapters/desktop/widgets-layer.tsx`, `quick-look.tsx`, `adapters/documents/{pdf-viewer,document-editor,office-app}-screen.tsx`, `adapters/catalog/data-explorer-screen.tsx`, `adapters/viz/chart-builder-screen.tsx`, `adapters/telecom/date-report-host.ts`: exist solely to bind app stores/native calls to package ports.
- `composition/desktop/screens/FileRouteScreen.tsx`: route/layout glue choosing viewer vs editor by file kind; outside this assignment.

## Dependency declarations to install (lead runs `pnpm install`)

No new external versions; all reuse existing pins. To make local builds resolve before install, equivalent `node_modules` symlinks were created inside the affected packages (pnpm will recreate them identically).

| Package | Added |
| --- | --- |
| `@dn/documents` | `@dn/core`, `@dn/desktop` (workspace); tsdown `external` generalised to `/^@dn\//` |
| `@dn/telecom` | `@dn/core`, `@dn/data-engine`, `@dn/desktop`, `@dn/documents` (workspace); `papaparse` 5.5.4, devDependency `@types/papaparse` 5.5.2; tsdown external `papaparse` |
| `@dn/visualization` | `sonner` 2.0.7; tsdown external `sonner` |
| `@dn/desktop` | new exports `./widgets-layer`, `./quick-look` (+ tsdown entries); `package.json` re-serialised by script, formatted by Biome |

`@dn/data-catalog` needed no manifest change (`./ui` export already existed).

## Verification (this working tree)

| Check | Result |
| --- | --- |
| `build` of `@dn/desktop`, `@dn/documents`, `@dn/visualization`, `@dn/data-catalog`, `@dn/telecom` | pass |
| `tsc --noEmit` in each of those packages | pass |
| `pnpm --filter @dn/documents run test` | 4 files / 11 tests pass |
| `pnpm --filter @dn/telecom run test` | 20 files / 352 tests pass |
| `pnpm run typecheck:app` | pass (0 errors) after fixing the widget layer generic and registry loader |
| `pnpm run check:architecture` | pass; 25 advisory warnings, two new ones are adapters importing composition (`adapters/desktop/ask-moudir.ts` → `moudir-bridge`, same pattern as `adapters/catalog/open-app.ts`; `adapters/telecom/shell-host.tsx` → `telecom-report-runtime`) |
| `pnpm run check:deps:packages` | pass (0 errors, 2 pre-existing orphan warnings) |
| `pnpm run check:workspaces` | pass |
| `vitest run` on pdf-viewer*, office-*, document-editor-related, moudir-cross-linking, date-report-generator, editable-export, quick-look, desktop-file-tags, desktop-context-menu, chat-chart-artifact | all pass; `core/app-registry.test.tsx` fails 2 tests because its `desktop-apps` mock lacks `FileExplorerScreen` (another worker's in-flight `adapters/desktop/desktop-apps`, unrelated to this slice) |
| `node --test tooling/tests/external-portability.test.mjs` | 61 pass / 3 fail, none from this slice's code: `@dn/desktop` export path `dist/apps/sticky-notes-app` and `@/` alias in `collaboration/.../LiveCursors.tsx` (other workers); `@dn/telecom` dist `ui/widgets/amount-widget` imports its own package name `@dn/telecom/domain/format` (self-specifier in pre-existing widget files; new files here use relative imports). The earlier assistant-specifier failure from this slice was fixed |
| Biome on changed files | clean for files in this slice |

## Remaining gaps

- `pnpm-lock.yaml` not updated (needs the lead's `pnpm install` for the manifest changes above).
- `echart.tsx` still telecom-owned (see decisions); `FileRouteScreen` and `composition/telecom/telecom-report-runtime` belong to other assignments.
- Editors/viewers are covered by existing app-level tests through the host bindings; no package-level host-fake tests were added for the moved screens.
