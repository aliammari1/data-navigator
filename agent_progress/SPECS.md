# Specifications for User Experience & Architectural Improvements

## Spec 1: Universal CSV/TSV/Pipe Delimiter Ingestion Engine
- **Target Files:** `electron/duckdb-service.ts`, `src/platform/duckdb/upload-to-duckdb.ts`
- **Status:** Completed & Verified (7 unit tests).
- **Specification:** When an un-delimited file path is ingested, automatically sniff up to 64KB of data, compute the median occurrence of candidates `[",", "\t", "|", ";"]`, filter with a 15% tolerance for ragged rows / null padding, and feed `delim = '<sniffed>'` into DuckDB's `read_csv` alongside `strict_mode = false`, `null_padding = true`, and `max_line_size = 10000000`.

## Spec 2: PowerPoint Presentation Mode (F5 / Full-Screen Slide Show)
- **Target Files:** `src/features/desktop/screens/PowerPointEditingWorkspace.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Add a full-screen presentation mode that non-developers expect from PowerPoint:
  - F5 or "Lancer le diaporama" button enters immersive full-screen slide viewer.
  - Arrow Left / Arrow Right / Spacebar / Backspace / Click advances slides.
  - Escape exits presentation mode.
  - Displays slide indicator (e.g. `Diapositive 3 / 12`).
  - Dark backdrop with clean slide canvas and scaled typography.

## Spec 3: Desktop File Quick-Look (macOS-style Spacebar Preview)
- **Target Files:** `src/features/desktop/components/quick-look.tsx`, `src/features/desktop/components/desktop-icons.tsx`
- **Status:** Completed & Verified (3 unit tests).
- **Specification:** When a file icon on the desktop is selected, pressing Spacebar opens a fast Quick Look modal showing the file preview (PDF page, spreadsheet summary, document text) without launching full app windows. Pressing Spacebar again or Esc closes it.

## Spec 4: Office Starter Templates (Excel, Word, PowerPoint)
- **Target Files:** `src/features/desktop/lib/blank-office-file.ts`, `src/features/desktop/screens/OfficeAppScreen.tsx`
- **Status:** Completed & Verified (6 unit tests).
- **Specification:** Provide non-developers with rich, ready-to-use business templates:
  - Excel: "Budget & Trésorerie 2026" with calculated columns (variance, percentage, SUM/AVERAGE totals) & "Pilotage Performance Télécom" (channels, volume, revenue, success rate).
  - Word: "Rapport d'Activité Exécutif" with KPI target vs actual tables & "Compte-Rendu de Réunion" with agenda and action items.
  - PowerPoint: "Présentation Stratégique Télécom" with executive highlights, 3 KPI metric cards, and roadmap.
  - Directly accessible from the Office app launcher with one-click creation.

## Spec 5: Moudir Local Copilot Context-Aware Dynamic Suggestions
- **Target Files:** `src/features/data-formulator/components/moudir-chat/message-list.tsx`
- **Status:** Completed & Verified (3 unit tests).
- **Specification:** In Moudir's initial empty state, dynamically inspect the active dataset:
  - For telecom datasets (`DailyTransactions`, `TRANSACTION_STATUS`, etc.): display specialized cards ("Audit Statuts & Taux de Succès", "Performance des Canaux Télécom", "Profil Horaire", "Codes d'Erreurs & Anomalies") and question pills.
  - For general datasets: display active dataset badge and dataset-tailored questions.

## Spec 6: LAN Collaboration Cursor Chat Quick Reactions
- **Target Files:** `src/features/collaboration/components/LocalCursorChat.tsx`
- **Status:** Completed & Verified (9 unit tests).
- **Specification:** Provide one-click quick reaction chips (`👍 D'accord`, `👀 En cours`, `🚀 Validé`, `⚠️ Attention`, `❓ Question`) in the cursor chat overlay so collaborators can send instant visual affirmations and updates without typing.

## Spec 7: Window Snap Keyboard Shortcuts
- **Target Files:** `src/features/desktop/components/window-frame.tsx`, `src/features/desktop/core/snap.ts`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Non-developers using multiple office files and Moudir windows can snap windows using standard keyboard shortcuts:
  - `Alt + Left`: Left half of viewport.
  - `Alt + Right`: Right half of viewport.
  - `Alt + Up`: Maximize window.
  - `Alt + Down`: Restore / Minimize window.
  - Safeguard: doesn't intercept word navigation when typing in inputs/textareas unless Mod modifier is also pressed.

## Spec 8: 1M Transaction Query Performance & DuckDB Aggregation Indicator
- **Target Files:** `src/features/telecom/hooks/use-telecom-analytics.ts`, `src/features/telecom/components/telecom-report-runtime.tsx`
- **Status:** Completed & Verified (44 unit tests).
- **Specification:** Provide real-time DuckDB aggregation latency visibility:
  - Record performance timestamp delta across enriched view creation, KPI summarization, hourly matrices, and status breakdown.
  - Present latency in the header (e.g. `⚡ 120 ms` or `⚡ 1.45 s`) directly beside the transaction counter.
  - Expose `executionTimeMs` on `UseTelecomAnalyticsReturn` for analytics consumers and dashboards.

## Spec 9: Spreadsheet Quick Formula Palette & Formatting Tools
- **Target Files:** `src/features/desktop/screens/OfficeFileEditor.tsx`
- **Status:** Completed & Verified (3 unit tests).
- **Specification:** Provide non-developer spreadsheet users with one-click actions in the Excel clone toolbar:
  - Quick-formula buttons: `∑ Somme` (`=SUM(...)`), `x̄ Moyenne` (`=AVERAGE(...)`), `Max` (`=MAX(...)`), `Min` (`=MIN(...)`), `Nb` (`=COUNT(...)`).
  - Automatic column range detection: if user selects cell `B10`, automatically detects contiguous numeric rows above it (e.g. `B2:B9`) and inserts `=SUM(B2:B9)` while cleanly skipping column text headers.
  - Quick number formatting: one-click Currency (TND, EUR, USD), Percentage (`%`), Integer (`123`), Decimal (`.00`), Date, and Raw text.

## Spec 10: Word Document Reader & Print Preview Mode
- **Target Files:** `src/features/desktop/screens/WordEditingWorkspace.tsx`, `src/app/globals.css`
- **Status:** Completed & Verified (3 unit tests).
- **Specification:** Provide distraction-free reading and print preview for executive documents:
  - Zoom controls: `-` (down to 50%), zoom indicator (`100%`), and `+` (up to 200%) scaling the document smoothly.
  - Print Preview toggle: switches to a clean A4 layout displaying crisp typography instead of editable textareas and hiding editing buttons and sidebars.
  - Document page counter: `Page {page} sur {total}`.
  - Print button and `@media print` CSS: hides window frames, desktop chrome, and sidebars so only document pages are printed or saved to PDF.

## Spec 11: Desktop App Quick-Switcher & Global Command Palette (Ctrl+K / Cmd+K)
- **Target Files:** `src/features/desktop/core/commands.ts`, `src/features/desktop/components/command-result-card.tsx`
- **Status:** Completed & Verified (73 unit tests).
- **Specification:** Fast keyboard navigation for non-developers:
  - Pressing <kbd>Ctrl+K</kbd> or <kbd>Cmd+K</kbd> opens a centered modal with instant fuzzy search across actions, windows, and desktop files.
  - Lists open windows with quick focus/bring-to-front and restore-minimized action (`Basculer`).
  - Lists virtual desktop documents (Word, Excel, PowerPoint, PDF, CSV) with direct launch into corresponding office editor (`Fichier`).

## Spec 12: Real-Time LAN Cursor Sound & Acoustic Feedback
- **Target Files:** `src/features/collaboration/lib/collab-audio.ts`, `src/features/collaboration/components/LocalCursorChat.tsx`
- **Status:** Completed & Verified (13 unit tests).
- **Specification:** Sensory audio feedback for real-time LAN collaboration:
  - Synthesize micro-sounds with browser Web Audio API: no asset loading, zero latency.
  - Distinct pleasant auditory cues for chat delivery (`send`), quick reaction chips (`reaction`), peer arrival (`join`), and mute toggles.
  - Interactive mute/unmute button (`Volume2` / `VolumeX`) with persistent localStorage synchronization.

## Spec 13: PDF Document Multi-Page Thumbnail Strip & Jump-to-Page
- **Target Files:** `src/features/desktop/screens/PdfViewerScreen.tsx`, `src/features/desktop/store/desktop-store.ts`
- **Status:** Completed & Verified (13 unit tests).
- **Specification:** Multi-page executive PDF navigation:
  - Collapsible thumbnail strip sidebar on left with miniature page representations and section titles.
  - Jump-to-Page toolbar controls: Previous (`<`), Next (`>`), and direct numeric page input with Enter validation.
  - Synchronizes `#page=N&zoom=Z` to native PDF viewer for seamless scrolling.

## Spec 14: Moudir Local Copilot Chart & KPI Exporter to Office Documents
- **Target Files:** `src/features/data-formulator/lib/moudir-office-exporter.ts`, `src/features/data-formulator/components/moudir-chat/message-bubble.tsx`
- **Status:** Completed & Verified (6 unit tests).
- **Specification:** One-click office export from Moudir conversational cards:
  - Markdown table parsing: extracts markdown tables into native Excel columns and rows with styling and zebra striping.
  - PowerPoint deck creation: converts key findings, bullets, and KPI summaries into presentation slides.
  - Word executive report generation: converts analyses into formatted `.docx` reports.
  - Saves generated documents directly to `useDesktopStore.desktopFiles` and launches them in the document editor app.

## Spec 15: Desktop Sticky Notes / Quick Canvas Widget for Non-Developers
- **Target Files:** `src/features/desktop/apps/StickyNotesApp.tsx`, `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/core/app-registry.tsx`
- **Status:** Completed & Verified (6 unit tests).
- **Specification:** Fast scratchpad and memo notes on the desktop:
  - 5 vibrant glassmorphic themes (Yellow, Rose, Emerald, Cyan, Violet).
  - Search filter across all notes by title or content.
  - One-click copy, one-click export to desktop `.txt` file, and one-click transfer to Moudir Copilot for analysis.

## Spec 16: Telecom Anomaly Visualizer & Quick Severity Filtering
- **Target Files:** `src/features/telecom/components/anomaly-detector-panel.tsx`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Rapid incident triage and anomaly export for non-developers:
  - Quick filter chips: Toutes, Critiques (z ≥ 4), Élevées (z ≥ 3), and Volume > 100 tx threshold.
  - Real-time channel name search bar.
  - One-click CSV export of filtered anomalies.

## Spec 17: Office Document Version History & Auto-Snapshot Restore
- **Target Files:** `src/features/desktop/screens/OfficeFileEditor.tsx`, `src/features/desktop/store/desktop-store.ts`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Document revision safety and undo history for non-developers:
  - Automatically archives previous revisions upon document save.
  - Interactive "Historique" button and drawer displaying date, time, file size, and revision notes.
  - Manual checkpoint creation with custom labels.
  - One-click restore restoring document state and updating editor reactively.

## Spec 18: DuckDB Parquet Cache Size Monitor & Clear Cache Tool
- **Target Files:** `src/features/dashboard-shell/screens/shell-overview-screen.tsx`, `src/features/desktop/apps/SettingsApp.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Visual disk & cache usage transparency for large telecom datasets:
  - Displays cached tables, estimated disk size in MB, and row counts.
  - Provides a safe "Vider le cache Parquet" button with user confirmation.
  - Frees memory and temporary tables without deleting original user datasets.

## Spec 19: Telecom Hourly Heatmap Color Scales & Peak Hour Marker
- **Target Files:** `src/features/telecom/components/hourly-chart.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Intuitive visual activity matrix for telecom operations:
  - Peak volume hour flame badge showing peak volume hour (e.g. 14h) and transaction count.
  - Peak failure hour alert badge showing peak failure hour and error counts.
  - Interactive click-to-filter toggling the entire telecom dashboard time travel to that exact hour.
  - Selected hour stats breakdown chip and one-click reset to whole day.

## Spec 20: Desktop Window Layout Presets (Split Screen & Quad Grid)
- **Target Files:** `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/core/menu/universal.tsx`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Rapid window tiling presets for non-developers:
  - 50/50 horizontal split (Côte à côte gauche / droite).
  - 50/50 vertical split (Superposées haut / bas).
  - 2x2 quad grid layout.
  - 3-column equal split (Trois colonnes 33/33/33).
  - Cascade layout.
  - Accessible via Desktop menu bar ("Fenêtre" › "Disposer les fenêtres").

## Spec 21: Natural Language Telecom Query Presets in Moudir Copilot
- **Target Files:** `src/features/data-formulator/core/helpers.ts`, `src/features/data-formulator/components/moudir-chat/chat-composer.tsx`
- **Status:** Completed & Verified (7 unit tests).
- **Specification:** Instant one-click query suggestions for telecom dataset analysis in Moudir Copilot:
  - Pre-computed question chips targeting 1M transaction dataset ("Top 5 canaux par revenu", "Heures de pointe d'échecs", etc.).
  - Dedicated "Suggestions" dropdown menu in PromptInputTools.
  - Proactive contextual suggestion chips strip rendered below composer for immediate 1-click continuation.
  - Robust classifier `isTelecomDataset` shared between Moudir empty state and composer.

## Spec 22: Telecom Executive KPI Comparison Card (Period vs Previous Period)
- **Target Files:** `src/features/telecom/lib/period-view-model.ts`, `src/features/telecom/hooks/use-period-kpi-compare.ts`, `src/features/telecom/components/period-compare-panel.tsx`
- **Status:** Completed & Verified (7 unit tests).
- **Specification:** Visual delta badges comparing metrics between current period and previous period:
  - 4 Executive KPI Summary Cards (`period-compare-kpi-summary`): Volume, Revenue, Success Rate, Declined.
  - Direction badges (`up` / `down` / `flat`) with color-coded tone (green for positive growth / reduced failures, red for increased failures / dropped revenue).
  - Quick period presets: "Précédente" (`previousPeriod`), "Mois -1" (`previousMonthPeriod`), "Année -1" (`previousYearPeriod`).

## Spec 23: Spreadsheet Column Auto-Fit & Column Header Statistics
- **Target Files:** `src/features/desktop/screens/OfficeFileEditor.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Provide non-developer spreadsheet users with fast column sizing and instant column profiling:
  - Column header selection (`th` with `data-testid="column-header-{letter}"`): clicking a column sets it as active.
  - Floating Status Bar Summary Pill (`data-testid="spreadsheet-column-stats-bar"`): computes Count, Sum, Average, Min, Max with French locale formatting.
  - Auto-fit column widths: double clicking a column header or clicking "Ajuster colonnes" (`data-testid="autofit-columns-btn"`) scans cell content lengths and adjusts column widths dynamically between 72px and 360px.

## Spec 24: Desktop Trash & File Recovery Recycle Bin
- **Target Files:** `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/apps/RecycleBinScreen.tsx`
- **Status:** Completed & Verified (11 unit tests).
- **Specification:** Virtual recycle bin for desktop files:
  - Moving files to Trash (`moveToTrash(id)` and `removeDesktopFile(id)`) instead of permanent deletion, storing deleted timestamp and origin.
  - Dedicated Recycle Bin window app with file restore capability (`restoreFromBin(id)`), restore all (`data-testid="restore-all-btn"`), search filter (`data-testid="recycle-bin-search-input"`), category tabs (`recycle-filter-all`, `recycle-filter-file`, `recycle-filter-folder`, `recycle-filter-dataset`), and safe purge confirmation banner (`empty-bin-confirm-dialog`).
  - Formatting file size and file format badges (PDF, DOCX, XLSX, etc.).

## Spec 25: Telecom Channel Revenue Share Drilldown & Dual Mode
- **Target Files:** `src/features/telecom/components/canal-share-chart.tsx`, `src/features/telecom/lib/chart-options.ts`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Interactive breakdown of revenue and volume by channel:
  - Dual Mode Switcher: Volume (Tx) vs Revenue (TND).
  - Dynamic Leader Banner (`leading-canal-badge`) calculating top performer by active metric.
  - Interactive Channel Filter Chips (`canal-filter-chips`) for instant channel isolation and reset.
  - Defensive fallback in `chart-options.ts` ensuring resilient label extraction.

## Spec 26: Office Word Document Table of Contents & Outline Generator
- **Target Files:** `src/features/desktop/screens/WordEditingWorkspace.tsx`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Automatic Table of Contents generator for executive Word documents:
  - Automatically parses H1/H2 blocks to build an interactive TOC outline.
  - Sommaire toggle button in Header Stats Bar (`toggle-toc-btn`) with dynamic section count badge.
  - Executive Table of Contents card (`document-toc-card`) with dot leaders, section numbering, and page indicators.
  - Smooth scroll anchor jumping to target section (`moveTo(index)`).
  - One-click copy formatted TOC to clipboard (`copy-toc-btn`) with visual confirmation.

## Spec 27: Desktop Global File Search & Tagging System
- **Target Files:** `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/screens/FileExplorerScreen.tsx`, `src/features/desktop/components/desktop-icons.tsx`, `src/features/desktop/components/quick-look.tsx`
- **Status:** Completed & Verified (7 unit tests).
- **Specification:** Global metadata tagging and filtering for desktop virtual files:
  - `tags?: string[]` on `DesktopFile`.
  - Store actions: `addFileTag`, `removeFileTag`, `setFileTags`.
  - Tag Filter Bar (`desktop-file-tags-bar`) with counts and tag chips (`tag-filter-{tag}`).
  - Tag badges on grid items, virtual desktop icons, and QuickLook header.
  - Interactive tag editor in table view with inline input and tag removal.

## Spec 28: PowerPoint Slide Duplicate, Reorder & Executive Themes
- **Target Files:** `src/features/desktop/screens/PowerPointEditingWorkspace.tsx`, `src/features/desktop/screens/OfficeFileEditor.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Slide management and corporate theming for PowerPoint presentations:
  - Slide duplicate (`duplicate-slide-{page}`) and slide deletion (`delete-slide-{page}`).
  - Slide reordering up/down with Chevron buttons and undo history.
  - 4 Executive Themes: Classic, Navy, Emerald, Slate.
  - Theming applied across both editing canvas and presentation slideshow mode.

## Spec 29: Office Document Word Count, Character Count & Reading Time Tracker
- **Target Files:** `src/features/desktop/screens/WordEditingWorkspace.tsx`, `src/features/desktop/screens/PdfViewerScreen.tsx`
- **Status:** Completed & Verified (3 unit tests).
- **Specification:** Live document statistics status bar:
  - Header badges for word count, character count, and reading time.
  - Document metrics modal with reading speeds (silent 200 wpm vs speech 130 wpm), space-excluded characters, and pages.
  - PDF reader metrics badge displaying word estimates and read time.

## Spec 30: Desktop Acoustic Themes & Sound Preferences
- **Target Files:** `src/features/collaboration/lib/collab-audio.ts`, `src/features/settings/components/panels/notifications-panel.tsx`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Customizable Web Audio sound synthesis profiles:
  - 4 Acoustic Themes: Bubble, Chime, Glass, and Discreet.
  - Theme selection cards in Settings (`acoustic-theme-card-{id}`).
  - Instant theme preview and individual sound test buttons (Pop, Send, Reaction, LAN Join).
  - Persistence in localStorage and reactive listeners.

## Spec 31: Desktop Window Always-On-Top Pin & Floating Mini-Mode
- **Target Files:** `src/features/desktop/core/types.ts`, `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/components/window-frame.tsx`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Window manager floating mini-mode and pin controls:
  - `miniMode` and `preMiniRect` properties on `DesktopWindow`.
  - `toggleMiniMode(id)` store action with automatic pin on top and reversible geometry restore.
  - Titlebar Mini-mode button (`window-mini-mode-btn-{win.id}`) beside Pin button.
  - Adjusted Rnd constraints allowing compact 240x140 min dimensions.

## Spec 32: Telecom Anomaly Time Scrubbing & Playback Simulator
- **Target Files:** `src/features/telecom/components/telecom-playback-scrubber.tsx`, `src/features/telecom/components/hourly-chart.tsx`
- **Status:** Completed & Verified (9 unit tests).
- **Specification:** 24-hour timeline scrubber and playback simulator for incident investigation:
  - Visual 24-hour bar track (`playback-scrubber-track`) with health coloring (green/amber/rose).
  - Play/pause toggle, speed controls (1x, 2x, 4x), step backward/forward buttons.
  - Active Hour Metrics Summary Banner (`playback-active-summary`) with volume, success rate, decline count, and diagnostic status badge.
  - Embedded inside `HourlyChart` for immediate interactive scrub and playback.

## Spec 33: Desktop Sticky Notes Color Themes & Interactive Checklist Mode
- **Target Files:** `src/features/desktop/apps/StickyNotesApp.tsx`, `src/features/desktop/store/desktop-store.ts`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Multi-color pastel themes (Jaune, Menthe, Corail, Ciel, Lavande, Pêche) and interactive task checklist mode:
  - Mode switcher button (`sticky-mode-toggle`) toggling text mode vs checklist mode.
  - Interactive markdown checkboxes (`todo-checkbox-{index}`), strike-through styling, and progress counter badge (`todo-progress-badge`).
  - Quick-add todo task input (`new-todo-input`, `add-todo-btn`) and checkbox insert tool (`insert-checkbox-btn`).

## Spec 34: Moudir Copilot Offline Voice-to-Text & Audio Query Simulator
- **Target Files:** `src/features/data-formulator/components/moudir-chat/moudir-voice-query-modal.tsx`, `src/features/data-formulator/components/moudir-chat/chat-composer.tsx`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Audio query simulator button for executive hands-free operation in Moudir Copilot:
  - Microphone trigger button in `PromptInputTools` (`moudir-voice-input-btn`).
  - Offline voice query modal (`moudir-voice-modal`) with real-time waveform animation bars (`voice-waveform-bars`) and recording timer.
  - Quick voice query presets tailored for Telecom (Convergent anomalies, Sfax vs Tunis, error codes impact, PowerPoint generation, Excel export) and General datasets.
  - Live editable transcription preview (`voice-transcription-preview`) with insert into prompt (`voice-insert-btn`) and direct send to Moudir (`voice-send-btn`).

## Spec 35: Spreadsheet Cell Comment & Annotation Threads
- **Target Files:** `src/features/desktop/screens/OfficeFileEditor.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Team cell annotations and sticky comment threads in the spreadsheet editor:
  - Amber/emerald corner triangle indicator (`cell-comment-indicator-{address}`) on cells containing comments with unread/unresolved state indication.
  - Dedicated side drawer (`spreadsheet-comments-drawer`) with filter tabs ("Tous", "Actifs", "Résolus") (`comments-filter-*`).
  - Form to attach notes to the active cell (`new-cell-comment-input`, `submit-cell-comment-btn`).
  - Comment resolution toggle (`toggle-resolve-comment-{id}`) and delete actions with localStorage persistence across sessions.

## Spec 36: Telecom Regional Failure Geo-Map / Treemap Visualization
- **Target Files:** `src/features/telecom/components/region-treemap.tsx`, `src/features/telecom/components/analysis-tab.tsx`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Territorial breakdown across regional governorates (Tunis, Sfax, Sousse, Bizerte, Nabeul, etc.) with proportional cards:
  - Metric switcher: Volume, Failure Rate (%), and Amount (TND) (`treemap-metric-selector`).
  - Health classification: Optimal (<3% failure), Vigilance (3-7%), and Alerte Échec (>7%).
  - Search filter input (`treemap-search-input`) and KPI summary strip (Total national volume, top volume hub, max failure alert).
  - In-depth regional diagnostic drawer (`region-detail-drawer`) with actionable operational network recommendations.

## Spec 37: Office Document Find & Replace Modal (Word & Spreadsheet)
- **Target Files:** `src/features/desktop/screens/OfficeFileEditor.tsx`, `src/features/desktop/screens/WordEditingWorkspace.tsx`
- **Status:** Completed & Verified (4 unit tests).
- **Specification:** Provide non-developers with a standard Find & Replace modal (<kbd>Ctrl+F</kbd> / <kbd>Ctrl+H</kbd> and ribbon button) in Word and Excel editors:
  - Floating modal (`spreadsheet-find-replace-modal`) with find/replace inputs.
  - Search term, replacement term, match case toggle (`match-case-toggle`), entire cell toggle (`entire-cell-toggle`).
  - Next/prev match navigation (`find-next-btn`, `find-prev-btn`) with live counter (`find-matches-counter`).
  - Replace single (`replace-cell-btn`) and replace all (`replace-all-cells-btn`) with feedback banner.

## Spec 38: Telecom Transaction Status Code Knowledge Graph / Dictionary Popover
- **Target Files:** `src/features/telecom/lib/telecom-status-dictionary.ts`, `src/features/telecom/components/status-dictionary-modal.tsx`, `src/features/telecom/components/status-badge.tsx`, `src/features/telecom/components/spec-status-table.tsx`
- **Status:** Completed & Verified (10 unit tests).
- **Specification:** Interactive dictionary modal and knowledge base for error codes and transaction statuses:
  - Definitive encyclopedia of statuses (`PST`, `DCL`, `DCT`, `DCB`, `HLD`, `DBT`, etc.) and error codes (`ERR_TIMEOUT`, `ERR_NETWORK`, `ERR_AUTH_FAILED`, `ERR_INSUFFICIENT_FUNDS`, etc.).
  - Search query filter, category tabs (Tous, Échecs, Erreurs Techniques, Instance, Succès, Remboursements), and severity badges.
  - Plain-language explanation, root causes, technical network protocols, SLA impact, and ordered operational recovery procedures.
  - One-click copy for incident reports (`copy-status-detail-btn`), related code links, and interactive status badges.

## Spec 39: Desktop Multi-Window Auto-Tile & Cascade Layout Actions
- **Target Files:** `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/components/desktop-context-menu.tsx`, `src/features/desktop/components/dock.tsx`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Fast window management shortcuts for users with multiple open documents:
  - `autoTile(parent)`: Computes proportional tiling grid (1 centered, 2 split 50/50, 3 columns, 4 quad 2x2, 5-6 matrix).
  - `minimizeAll()`: Minimizes all visible windows while tracking their IDs in `showDesktopMinimizedIds`.
  - `restoreAll()`: Restores the windows minimized by the Show Desktop action.
  - `toggleShowDesktop()`: One-click toggle between minimizing all open windows and restoring them.
  - Desktop context menu buttons (`context-menu-auto-tile`, `context-menu-cascade`, `context-menu-toggle-show-desktop`).
  - Dock tile button (`dock-show-desktop-btn`) with dynamic tooltip.

## Spec 40: Moudir Copilot Executive PDF / HTML Summary One-Click Exporter
- **Target Files:** `src/features/data-formulator/lib/moudir-office-exporter.ts`, `src/features/data-formulator/components/moudir-chat/message-bubble.tsx`
- **Status:** Completed & Verified (9 unit tests).
- **Specification:** Enable one-click generation of branded, publication-ready executive summary briefs from Moudir chat conversations:
  - `"pdf"` and `"html"` support added to `OfficeExportFormat`.
  - Executive PDF generation via `jsPDF` and `jspdf-autotable` with dark navy branded banner, metadata strip, overview summary, action checklist, and formatted data tables.
  - Responsive standalone HTML executive brief with inline styles and `@media print` support (`generateExecutiveHtmlBrief`).
  - Automatically adds `.pdf` / `.html` to desktop store files and opens document editor.
  - "Exporter Synthèse PDF" action button in `MessageActions`.

## Spec 41: Spreadsheet Conditional Formatting Rules Engine (Highlight Rules, Data Bars & Color Scales)
- **Target Files:** `src/features/desktop/screens/OfficeFileEditor.tsx`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Add conditional formatting rules engine in Excel spreadsheet viewer:
  - Rules: `greaterThan`, `lessThan`, `equalTo`, `textContains`, `colorScale`.
  - Ribbon button in Accueil tab (`open-conditional-formatting-btn`) with active rule count badge (`cf-active-rules-badge`).
  - Modal with quick presets (Positive/Negative, Error Detection, 3-stop Color Scale) and custom rule creator.
  - Interactive rule list with delete buttons and clear all.
  - Dynamically evaluates rules per cell and applies background/text styling and `data-cf-matched` attribute.

## Spec 42: Desktop Global File Tags Manager & Quick Filter Bar in File Explorer
- **Target Files:** `src/features/desktop/screens/FileExplorerScreen.tsx`, `src/features/desktop/store/desktop-store.ts`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Manage and filter desktop files by custom color-coded tags (`#Urgent`, `#Finance`, `#Telecom`, `#Archive`) with one-click filter pills:
  - Global store actions: `renameTagGlobally(oldTag, newTag)`, `deleteTagGlobally(tag)`, `batchSetFileTags(fileIds, rawTags)`.
  - Color badge helper `getTagColorClass(tag)` assigning distinct pastel styles per tag theme.
  - "Gérer les tags" toolbar button (`open-tags-manager-btn`) opening `tags-manager-modal`.
  - Preset tag shortcuts, single file assigner, in-place tag rename with enter key or button, and global deletion.

## Spec 43: Telecom Hourly SLA Anomaly Notification Center Banner
- **Target Files:** `src/features/telecom/components/telecom-sla-banner.tsx`, `src/features/telecom/components/hourly-chart.tsx`
- **Status:** Completed & Verified (6 unit tests).
- **Specification:** Real-time SLA notification center banner for NOC and operations teams:
  - Calculates SLA health (<95% success rate or failure bursts with volume >10 tx) across 24h hourly data.
  - Categorizes severity (`critical` <90% vs `warning` 90-95%) and identifies worst breach hour.
  - Healthy state: displays `sla-healthy-badge` with journalier average.
  - Breached state: renders `telecom-sla-anomaly-banner` with worst breach delta, jump button (`jump-to-sla-breach-btn`), quick breach hour chips (`sla-breach-chip-*`), and dismiss action (`dismiss-sla-banner-btn`).

## Spec 44: Office PowerPoint Slide Presentation Export to High-Res Image Strip / PNG Carousel
- **Target Files:** `src/features/desktop/screens/PowerPointEditingWorkspace.tsx`, `src/features/desktop/screens/OfficeFileEditor.tsx`, `src/features/desktop/lib/powerpoint-exporter.ts`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Export presentation slides as a high-resolution PNG image strip or visual carousel directly to the user's desktop files for easy sharing in emails and reports:
  - Add "Exporter en images" button (`export-slides-images-btn`) in PowerPoint workspace toolbar.
  - Modal (`powerpoint-image-export-modal`) displaying visual carousel preview of rendered slides with navigation (<kbd>←</kbd> / <kbd>→</kbd> or buttons).
  - Scope selection: "Toutes les diapos" (`export-scope-all`) vs "Diapositive actuelle" (`export-scope-current`).
  - Rendering engine converting slide HTML/SVG to stand-alone visual snapshot or exportable HTML/PNG bundle.
  - Action to save directly into desktop store (`desktopFiles`) as `#Présentation` tagged file or trigger browser download.

## Spec 45: Moudir Copilot Offline Semantic Search & Telecom Dataset Cross-Querying
- **Target Files:** `src/features/data-formulator/core/duckdb-bridge.ts`, `src/components/moudir-chat/moudir-canvas.tsx`
- **Status:** Completed & Verified (8 unit tests).
- **Specification:** Enable one-click execution of natural language queries on DuckDB when querying the synthetic telecom dataset:
  - `translateNaturalLanguageToSql` mapping natural language questions to aggregate SQL queries for channels, peaks, errors, and status codes.
  - Benchmarking execution duration with live execution speed badges (`sql-execution-time-badge`) and returned row count (`sql-row-count-badge`).
  - Formatted query results table (`sql-result-table`) with one-click export to Desktop CSV (`sql-export-csv-btn`).

## Spec 46: Desktop Multi-Window Snap Zones Visual Guide / Overlay
- **Target Files:** `src/features/desktop/components/window-frame.tsx`, `src/features/desktop/components/snap-overlay.tsx`
- **Status:** Completed & Verified (5 unit tests).
- **Specification:** Render snap target drop-zones (Left 50%, Right 50%, Top Maximize, 4 Quadrants) when dragging a window towards screen edges:
  - Visual perimeter guide HUD (`desktop-snap-guide-overlay`) appearing during window dragging.
  - Visual drop-zone pills with French hints: "Plein écran (Haut)", "Gauche 50%", "Droite 50%", and 4 corner quadrant badges.
  - Dynamic zone hover detection (`data-active="true"`) and translucent snap ghost preview.

## Spec 47: Telecom Anomaly Automated Root Cause Explainer & Remediation Card
- **Target Files:** `src/features/telecom/components/anomaly-detector-panel.tsx`, `src/features/telecom/lib/anomaly-diagnostics.ts`
- **Status:** Completed & Verified (6 unit tests).
- **Specification:** Automated root-cause diagnostics and remediation runbook recommendations for detected operational telecom anomalies:
  - Automated diagnosis classifying probable root cause across USSD/HLR saturation, API Gateway/OAuth token degradation, and APN monétique network drops.
  - Diagnostic Card (`anomaly-diagnostic-card`) with severity badge (`diagnostic-severity-badge`), root cause (`diagnostic-root-cause`), impact metric (`diagnostic-impact-metric`), immediate action (`diagnostic-recommended-action`), and ordered 4-step remediation runbook checklist (`diagnostic-runbook-step-{index}`).
  - One-click copy formatted incident report (`copy-incident-report-btn`).

## Spec 48: Sidebar-Aligned French-First Navigation Breadcrumbs in Topbar
- **Target Files:** `src/features/dashboard-shell/nav/nav-breadcrumbs.ts`, `src/features/dashboard-shell/topbar/topbar.tsx`
- **Status:** Completed & Verified (20 unit/component tests).
- **Specification:** Replaced crude raw URL segment splitting (`Dashboard > Telecom Report > History`) with dynamic sidebar IA v3 metadata resolution:
  - `getNavBreadcrumbs`: Maps active route directly to sidebar section (`Rapport`, `Intelligence`, `Données`, `Sorties`) and page titles (`Historique`, `Vue d'ensemble`, `Canaux`, `Moudir`, etc.).
  - Inherits the exact Lucide icon from the sidebar item (e.g. `History` for Historique) and tokenized badge (`IA` for Moudir).
  - Clean topbar markup with `aria-label="Fil d'Ariane"` and `aria-current="page"`.

## Spec 49: Cross-Page UI Consistency, Token Harmonization & Dynamic Document Titles
- **Target Files:** `src/app/layout.tsx`, `src/features/dashboard-shell/topbar/topbar.tsx`, `src/features/dashboard-shell/command/command-palette.tsx`, `src/features/settings/screens/SettingsScreen.tsx`, `src/features/collaboration/screens/CollaborationScreen.tsx`, `src/features/folders/components/EmptyState.tsx`, `src/features/folders/components/DateOrganizeModal.tsx`, `src/features/folders/components/ContextMenu.tsx`, `src/features/folders/screens/FoldersScreen.tsx`, `src/features/telecom/components/customer-profile-panel.tsx`, `src/features/desktop/screens/PowerPointEditingWorkspace.tsx`, `src/features/desktop/screens/WordEditingWorkspace.tsx`
- **Status:** Completed & Verified (100% test pass rate, 0 TypeScript errors).
- **Specification:** Harmonize 10 core shared patterns across all routes:
  1. **Dynamic Document Title:** Synchronize `document.title` on every route change via Topbar crumbs to ensure tabs dynamically display `[Page] · [Section] · Data Navigator` with Next.js `title.template: "%s · Data Navigator"`.
  2. **Z-Index Layer Tokens:** Standardize modals to `z-[var(--z-modal)]` (60), drawers to `z-[var(--z-drawer)]` (50), command palette to `z-[var(--z-palette)]` (75), popovers to `z-[var(--z-popover)]` (70), and toasts to `z-[var(--z-toast)]` (80), eliminating arbitrary `z-50`, `z-[100]`, and `z-[120]` collisions.
  3. **French-First Localization:** Eliminate remaining English hardcoding in settings tabs (`Appearance`, `Data`, `About` -> `Apparence`, `Données`, `À propos`), collaboration headers & tabs (`Collaborative` -> `Collaboration`), and telecom empty mapping fallbacks.
  4. **Component Standardization:** Replace raw button elements in empty states (`EmptyState.tsx`) with the central `@/components/ui/button` design primitive.

## Spec 50: Complete Cross-Page Frontend UI Inconsistency Audit & Design Token Hardening
- **Target Files:** `src/components/ui/dialog.tsx`, `src/components/ui/alert-dialog.tsx`, `src/components/ui/sheet.tsx`, `src/components/ui/popover.tsx`, `src/components/ui/dropdown-menu.tsx`, `src/components/ui/context-menu.tsx`, `src/components/ui/select.tsx`, `src/components/ui/tooltip.tsx`, `src/features/collaboration/components/LocalCursorChat.tsx`, `src/features/desktop/screens/OfficeReadingView.tsx`, `src/features/dashboard-shell/command/command-palette.tsx`, `src/features/data-import/screens/DataImportScreen.tsx`, `src/app/guest/waiting/page.tsx`, `src/app/login/page.tsx`, `src/features/telecom/components/telecom-tab-strip.tsx`, `tests/features/dashboard-shell/cross-page-ui-consistency.test.tsx`
- **Status:** Completed & Verified (100% test pass rate, 0 TypeScript errors).
- **Specification:**
  1. **Base Primitive Z-Index Token Architecture:** Replace hardcoded `z-50` in core design system primitives with canonical tokens:
     - `Dialog` & `AlertDialog`: `z-[var(--z-modal)]` (60)
     - `Sheet`: `z-[var(--z-drawer)]` (50)
     - `Popover`, `Select`, `DropdownMenu`, `ContextMenu`, `Tooltip`: `z-[var(--z-popover)]` (70)
     - Slide preview hover popover in `OfficeReadingView.tsx`: replace `z-[9999]` with `z-[var(--z-popover)]` (70)
     - Floating live cursor chat in `LocalCursorChat.tsx`: replace `z-[9999]` with `z-[var(--z-toast)]` (80)
  2. **French-First IA v3 Localization Across Shared Surfaces:**
     - `CommandPalette`: Localize dialog label, placeholder, empty state, category headings (`Jeux de données`, `Dossiers`), and keyboard shortcuts footer with bilingual keyword coverage.
     - `DataImportScreen`: Localize native file picker titles and filter names.
     - `GuestWaitingPage`: Modernize to Tailwind design tokens and localize statuses.
     - `LoginPage`: Synchronize page metadata title with template (`Connexion`).
  3. **Telecom Navigation Tab Strip 1:1 Parity:**
     - Export `TELECOM_TABS` and align segment labels directly to the sidebar and breadcrumb navigation (`grid` -> `Données brutes`, `period` -> `Période`, `config` -> `Configuration`).
  4. **Regression Hardening:**
     - Implement `cross-page-ui-consistency.test.tsx` validating 1:1 segment matching and canonical French naming across all routes.


