# Frontend consistency audit

Date: 2026-10-19. Scope: Next.js routes under `src/app`, dashboard shell, desktop windows, feature screens, and shared components. Functional and semantic consistency takes priority over styling. This report records confirmed findings and the fixes made in this audit.

## Route and pattern inventory

| Surface | Route(s) | Pattern owners and usages |
| --- | --- | --- |
| Entry and access | `/`, `/login`, `/signup`, `/guest/waiting` | `src/components/auth/os-login.tsx`, `src/app/guest/waiting/page.tsx`, dashboard guest guard, `src/features/dashboard-shell/nav/nav-config.ts` |
| Shell and desktop | `/dashboard`, `/dashboard/dashboard-shell` | `src/features/dashboard-shell/shell/dashboard-layout.tsx`, `nav/app-sidebar.tsx`, `nav/nav-breadcrumbs.ts`, `command/command-palette.tsx`, `topbar/topbar.tsx`, desktop app registry and widget registry |
| Import and catalogue | `/dashboard/upload`, `/dashboard/folders`, `/dashboard/file/[fileId]` | `DataImportScreen`, `FoldersScreen`, `ExplorerView`, `FolderModals`, `DatasetPreview`, `EmptyState`, `BulkActionBar`, file route screen |
| Telecom report | `/dashboard/telecom-report`, `/overview`, `/canals`, `/analysis`, `/grid`, `/period`, `/history`, `/config` | shared runtime, report tab strip, period filter, scorecard, data grid, status dictionary, report panels, analytics hooks |
| Collaboration | `/dashboard/collaborative`, `/guest/waiting` | collaboration screen and hosted screen, presence bar, invite/join dialogs, comments, approval, audit, LAN status |
| AI and settings | `/dashboard/moudir`, `/dashboard/settings` | Moudir screen, settings tabs/panels, shell model pill, platform model status hook, branding profile and exporters |
| Output viewers | `/dashboard/pdf/[exportId]`, `/dashboard/document/[exportId]` | PDF viewer and document editor routes, desktop file readers, export actions |

Shared primitives live in `src/components/ui`: `breadcrumb`, `button`, `tabs`, `dialog`, `sheet`, `table`, `badge`, `alert`, and `empty`. Feature screens also use native buttons, selects, and context menus where their interaction needs differ. The route inventory above covers every `page.tsx` under `src/app`; the feature and shared-component references identify the owners of the audited patterns. The companion [source index](frontend-pattern-inventory.json) records file and line references from the initial scan of all 766 TypeScript/TSX source files across the ten pattern groups. It is a syntactic index; line numbers in subsequently edited files may have shifted. Each confirmed finding below was checked in context.

## Confirmed inconsistencies and changes

| Severity | Affected route(s) and source | Expected behavior | Actual behavior found | Fix |
| --- | --- | --- | --- | --- |
| High | `/dashboard/settings` branding; `src/core/branding/use-branding.ts` | Latest edited profile persists and export uses it after save | Effect cleanup flushed an older profile on each edit and hydration; failures were silent | Flush only a pending latest edit on unmount, serialize writes, show save/error/retry status in branding panel |
| High | `/dashboard` widgets vs telecom report; `src/features/desktop/components/widgets/use-widget-telecom-data.ts` | Same dataset and mapping produce the same KPIs | Table name lagged a render; widgets used default columns while report used inferred/stored mapping | Derive active table during render, use report mapping when it matches, infer otherwise, key queries by table/mapping/statuses |
| High | `/dashboard/telecom-report/*`; `src/features/telecom/hooks/use-telecom-analytics.ts` | SQL failure is distinct from a valid empty report | Failures returned empty analytics and could be cached as success | Propagate query error, show retry banner, hide misleading perpetual loading content |
| High | `/dashboard/folders`; `FolderModals.tsx`, `FoldersScreen.tsx` | Delete confirmation accurately describes filesystem effects | “Retirer du catalogue” deleted local document and editable source; bulk removal had no confirmation | Explicit document deletion copy and separate bulk confirmation for documents vs catalogue datasets |
| Medium | `/dashboard/telecom-report/period`; `period-filter-bar.tsx` | Presets select the named inclusive dates | J-1 included today; N-day presets included N+1 days; “loaded days” used calendar offsets | Correct inclusive boundaries and choose actual loaded dates |
| Medium | `/dashboard/telecom-report/canals`; `status-dictionary-modal.tsx`, `spec-status-table.tsx` | Clicking successive codes opens the requested code with keyboard/focus support | Modal retained the first code and custom overlay lacked full dialog behavior | Reset selected code on open and use shared Radix Dialog; status row keyboard action added |
| Medium | `/dashboard/telecom-report/overview`, `/grid`; `overview-scorecard.tsx`, `data-grid.tsx` | Sort and channel selection work by keyboard and announce sort order | Bare clickable header/row lacked keyboard action and `aria-sort` | Button controls in sortable headers, `aria-sort`, keyboard channel selection |
| Medium | `/dashboard/folders`; `DatasetPreview.tsx`, `FolderModals.tsx` | Modal traps focus, closes with Escape, restores focus | Custom overlays omitted parts of dialog semantics | Use shared Dialog primitives |
| Medium | Telecom, collaboration, Moudir, and desktop copy controls; dictionary, anomaly/flow canvas, Sticky Notes/inspector, PDF/Word/PowerPoint viewers, tab link, Moudir canvas/message | “Copied” means clipboard write succeeded | Several callers showed success before awaiting clipboard or silently swallowed rejection | Await write through the shared clipboard helper before success; show failure where the surface supports it |
| Medium | `/dashboard/settings` Moudir; `moudir-panel.tsx` | Navigating away preserves draft, status reflects durable write | Pending debounce was cancelled on unmount; saved state could appear early | Flush pending draft, serialize writes, display retry on failure |
| Medium | Settings, topbar, composer; `src/platform/ai/models/use-model-status.ts` | A download updates all mounted model status surfaces | Each hook instance held isolated state and probed once | Share download progress/cancellation and refresh mounted presence subscribers |
| Medium | `/dashboard/telecom-report/period`; period hooks/panels and `period-queries.ts` | SQL failure yields error/retry, valid zero rows yields empty state | Failures returned `null`/`[]` and could leave “Calcul…” indefinitely | Propagate query failure and add error/retry states; reset stale results on new queries |
| Medium | `/dashboard` widgets; widget registry and charts | Loading, error, and no data have consistent meanings | Mini report could load forever; channels said empty; hourly invented a peak | Shared data status/message, separate whole-dataset daily trend state, no fabricated peak |
| Medium | `/dashboard/settings`; `SettingsScreen.tsx`, `src/core/stores/settings-store.ts` | “Reset settings” restores every persisted setting | File size/count/default folder survived reset; menu metadata duplicated tabs | Restore all defaults; derive menu pages from tabs |
| Medium | `/dashboard/folders`; `FoldersScreen.tsx`, `EmptyState.tsx` | Empty filtered view says no results | Favorites/documents filter could say the folder or whole catalogue is empty | Account for active filter and all catalogue node types |
| Medium | `/guest/waiting`; `page.tsx` | Approved guest can recover from one acceptance failure | Polling stopped and screen claimed redirect forever | Show connection error with explicit retry |
| Low | Guest shell and palette; `nav-config.ts`, `command-palette.tsx`, topbar | Shortcuts match granted capabilities | AI-only guest could not find Moudir; settings shortcuts could lead to denial; folder search opened root | Align capability filtering; route selected folder ID |
| Low | `/dashboard/settings`, `/dashboard/dashboard-shell`; settings tabs and breadcrumbs | URL, title, and selected tab agree | Tab clicks left stale `?tab=`; diagnostics breadcrumb said “Dashboard Shell” | Synchronize tab URL and use diagnostics label |
| Low | Report and shared chrome; telecom page headings, `ui/dialog.tsx`, `ui/sheet.tsx`, shell model status | Structural headings and French action/status labels | Some report tabs lacked headings; shared close/model labels were English | Add semantic headings and French labels |

## Intentional differences

- SLA thresholds (95/80) and general performance thresholds (90/70) have distinct documented purposes in `status-presentation.ts`; they were preserved.
- Desktop telecom tabs use window-local state while standalone report tabs use routes; both navigation modes are intentional.
- Period Studio requires Apply for its primary period, while comparison recalculates after edits. This is a workflow choice, not by itself a defect.
- The daily trend widget covers the whole dataset even when a single date is selected; that contract is documented and remains separate from date-filtered KPIs.
- `/signup` redirects to `/login`, and PDF/document file routes use different readers by format. Neither difference established a consistency bug.
- Native selects and shared Select primitives coexist; rendering difference alone was not treated as a defect.

## Regression cases to keep

1. Edit branding once, wait for save, reload, and export; hydrate an existing profile without overwriting it; reject storage and retry.
2. Switch between two imported datasets with different columns/totals; compare desktop widget and report KPIs, including date and status mapping changes.
3. Reject DuckDB queries in analytics and period panels, verify error/retry, then resolve them; valid empty results must remain empty states.
4. Select J-1 and seven sparse loaded dates; assert inclusive boundaries.
5. Open two different status codes in sequence; Tab, Shift+Tab, Escape, and focus restoration in status, preview, and folder dialogs.
6. Keyboard-sort overview/grid headers and select a channel row; assert announced sort order.
7. Reject clipboard writes and assert no success state.
8. Grant a guest only `useAI`, then only restricted capabilities; assert sidebar, palette, and topbar agree with route access.
9. Follow two folder search results; each should open its own folder. Change a settings deep link, refresh, and use back/forward.
10. Confirm single/bulk document deletion copy against actual file and sidecar deletion; empty Favorites in a populated catalogue says no results.
11. Fail guest acceptance once, then retry successfully without reloading.

## Verification and limits

- `pnpm run typecheck` passed after the final clipboard changes (`tsc --noEmit`, exit 0).
- Electron CDP on port `9222` confirmed the rendered settings tab URL update, J-1 date equality, overview/grid sortable buttons with `aria-sort`, and grid sort state change. Route surveys covered report, import, catalogue, collaboration, settings, and diagnostics while the session was active.
- The Electron session later redirected to `/login?reason=expired` at its midnight boundary. Subsequent authenticated UI checks require a fresh login. Guest grants, multi-dataset mapping, query failures, clipboard rejection, and destructive confirmations were source reviewed, not exercised against a live account or filesystem.
- No Git commands, commits, Biome, or test suite runs were used during this audit.
