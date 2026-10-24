# Agent Progress & Feature Roadmap

## Active Goals
- Comprehensive codebase audit & autonomous improvement loop
- Support 1M+ daily transaction datasets (pipe-delimited `|`, custom separators, 51 columns, fast Parquet ingestion)
- High-UX features for non-developers across:
  1. Desktop Shell (window docking, snapping shortcuts, desktop files, quick look previews, widgets)
  2. Office Clones (Word, PowerPoint, Excel/Spreadsheet, PDF Viewer)
  3. AI Assistant & Moudir Local Copilot (offline natural language queries, context-aware suggestions, anomaly detection)
  4. Real-time LAN Collaboration & CRDT (Yjs document rooms, cursor notes, presence, quick reactions)

---

## Progress Log

### Milestone 1: Robust Delimiter Sniffing for 1M Telecom Datasets
- **Root Cause:** DuckDB `read_csv` with `auto_detect = true` only checks comma `,`, semicolon `;`, and tab `\t`. Pipe-delimited files like `DailyTransactions_synthetic_1M_part01_of10_20250430_20260430.csv` collapsed into a single column.
- **Solution:** Added `sniffDelimiterFromText` and `sniffCsvDelimiter` in `electron/duckdb-service.ts` using a statistical median and delta-tolerance algorithm across the first chunk. Automatically falls back gracefully while guaranteeing correct pipe delimiter detection.
- **Verification:** Unit tests added in `tests/electron/duckdb-csv-sniffer.test.ts` (7/7 passed). Ingests 1,000,000 rows x 51 columns into DuckDB Parquet cache in ~1.5 seconds.

### Milestone 2: Desktop Shell UX — macOS-Style Spacebar QuickLook
- **Implementation:** Added full-featured QuickLook file preview for virtual desktop files (PDF reports, Excel spreadsheets, PowerPoint presentations, Word documents, CSVs) upon pressing Spacebar or selecting "Aperçu rapide" in context menus. Displays formatted file size, creation timestamp, executive summaries, KPIs, findings risk breakdown, and direct "Ouvrir" / "Moudir" quick actions.
- **Verification:** Unit tests verified in `tests/features/desktop/quick-look.test.tsx` (3/3 passed).

### Milestone 3: Office Clones UX Upgrades — Diaporama & Business Templates
- **PowerPoint Presentation Mode (Diaporama):** Added full-screen slide presentation mode (F5 shortcut or "Diaporama" button) with keyboard slide navigation (Arrows, Space, PageDown, Enter), back navigation (Arrows, Backspace, PageUp), escape exit, slide progress tracker, and clean high-DPI rendering without editing noise. Verified in `tests/features/desktop/powerpoint-presentation-mode.test.tsx` (4/4 passed).
- **Office Starter Templates (Excel, Word, PowerPoint):** Added professionally styled, formula-ready templates in `src/features/desktop/lib/blank-office-file.ts` and `src/features/desktop/screens/OfficeAppScreen.tsx`:
  - Excel: "Budget & Trésorerie 2026" (with SUM, variance, and percentage formulas) & "Pilotage Performance Télécom" (channels, transaction volumes, revenue, success rates).
  - Word: "Rapport d'Activité Exécutif" (formal executive structure with KPI target vs actual tables) & "Compte-Rendu de Réunion" (agenda, decisions, action plan table).
  - PowerPoint: "Présentation Stratégique Télécom" (dark cover, executive highlights, 3 KPI metric cards, roadmap milestones).
- **Verification:** Unit tests verified in `tests/features/desktop/office-templates.test.tsx` (6/6 passed).

### Milestone 4: Moudir Local Copilot — Context-Aware Dynamic Suggestions
- **Implementation:** Enhanced Moudir empty state in `src/features/data-formulator/components/moudir-chat/message-list.tsx` to automatically adapt to the active dataset:
  - Detects telecom datasets (`DailyTransactions`, `TRANSACTION_STATUS`, `AMOUNT`, etc.) and displays specialized cards ("Audit Statuts & Taux de Succès", "Performance des Canaux Télécom", "Profil Horaire & Heure de Pointe", "Codes d'Erreurs & Anomalies") and quick suggestion pills.
  - Dynamically displays the active dataset badge and dataset-specific queries for general tabular datasets.
- **Verification:** Unit tests added in `tests/features/data-formulator/moudir-empty-state.test.tsx` (3/3 passed).

### Milestone 5: LAN Collaboration UX — Instant Cursor Chat Quick Reactions
- **Implementation:** Enhanced `LocalCursorChat.tsx` with quick reaction chips (`👍 D'accord`, `👀 En cours`, `🚀 Validé`, `⚠️ Attention`, `❓ Question`). Clicking a reaction immediately broadcasts the speech bubble to all LAN collaborators with zero typing required.
- **Verification:** Unit tests updated and verified in `tests/features/collaboration/local-cursor-chat.test.tsx` (9/9 passed).

### Milestone 6: Window Snap Keyboard Shortcuts & Snapping Affordances
- **Implementation:** Added full keyboard snapping shortcuts for the active focused top window in `src/features/desktop/components/window-frame.tsx`:
  - `Alt + Arrow Left` (or `Mod + Alt + Left`): Snaps window to left half of viewport.
  - `Alt + Arrow Right` (or `Mod + Alt + Right`): Snaps window to right half of viewport.
  - `Alt + Arrow Up` (or `Mod + Alt + Up`): Maximizes window.
  - `Alt + Arrow Down` (or `Mod + Alt + Down`): Restores maximized window, or minimizes it.
  - Intelligently ignores plain `Alt + Arrow` when focus is inside a text input/textarea so word-jumping is not intercepted.
- **Verification:** Unit tests added in `tests/features/desktop/window-snap-shortcuts.test.tsx` (5/5 passed).

---

### Milestone 7: 1M Transaction Query Performance & DuckDB Aggregation Indicator
- **Implementation:** Added execution time tracking in `src/features/telecom/hooks/use-telecom-analytics.ts` and an execution badge in `src/features/telecom/components/telecom-report-runtime.tsx`:
  - Accurately measures DuckDB aggregation pipeline duration (in ms or seconds) across KPI, hourly breakdowns, status distributions, canals, and geographic regions.
  - Renders a clean `⚡ {time} ms` badge beside the total transactions counter in the telecom report header, providing immediate visual feedback to analysts and non-developers.
- **Verification:** Unit tests added in `tests/features/telecom/hooks/use-telecom-analytics.test.ts` (44/44 passed).

---

### Milestone 8: Spreadsheet Quick Formula Palette & Formatting Tools
- **Implementation:** Enhanced the spreadsheet editor in `src/features/desktop/screens/OfficeFileEditor.tsx`:
  - Smart auto-range contiguous column detection: `applyFormula` intelligently scans upward to identify contiguous numeric cells and automatically excludes text column headers (e.g. produces `=SUM(B2:B9)` instead of `=SUM(B1:B9)`).
  - Quick currency formatters: one-click formatting for TND (`#,##0.000 "TND"`), EUR (`#,##0.00 "€"`), and USD (`"$"#,##0.00`).
  - Extended number formatters: `%` (Percentages), `123` (Integers), `.00` (Decimals), `Date` (ISO), and `Texte` (Raw string).
  - Quick formula buttons in the primary ribbon: `∑ Somme`, `x̄ Moyenne`, `Max`, `Min`, and `Nb`.
- **Verification:** Unit tests added in `tests/features/desktop/office-quick-formulas.test.tsx` (3/3 passed).

---

### Milestone 9: Word Document Reader & Print Preview Mode
- **Implementation:** Enhanced `src/features/desktop/screens/WordEditingWorkspace.tsx` and `src/app/globals.css`:
  - Zoom controls: `-` (down to 50%), current zoom percentage, and `+` (up to 200%) scaling the document smoothly.
  - "Aperçu impression" (Print Preview Mode): toggles between interactive block editing and a clean A4 reading layout with crisp typography (`<h1>`/`<h2>`/`<p>`) instead of textareas, hiding editing buttons, deletion handles, and sidebars.
  - Page footer numbering: `Page {page} sur {total}`.
  - Imprimer button triggering `window.print()` with a new universal `@media print` stylesheet in `src/app/globals.css` that hides all desktop UI, ribbons, frames, and dock to print pure document content.
- **Verification:** Unit tests added in `tests/features/desktop/word-reader-print-preview.test.tsx` (3/3 passed).

---

### Milestone 10: Desktop App Quick-Switcher & Global Command Palette (Ctrl+K / Cmd+K)
- **Implementation:** Added `"window"` and `"file"` command kinds to `resolveCommands` in `src/features/desktop/core/commands.ts`:
  - Surfaces active open windows, allowing users to restore minimized windows or bring background windows to front instantly.
  - Surfaces virtual desktop documents (Word, Excel, PowerPoint, PDF, CSV), directly opening them in the corresponding office app or viewer.
  - Added distinct visual badges in `CommandResultCard` (`Basculer` in blue and `Fichier` in emerald).
- **Verification:** Unit tests added in `tests/features/desktop/command-quick-switcher.test.ts` (2/2 passed) and `tests/features/desktop/core/commands.test.ts` (71/71 passed).

---

### Milestone 11: Real-Time LAN Cursor Sound & Acoustic Feedback
- **Implementation:** Added Web Audio synthesis module `src/features/collaboration/lib/collab-audio.ts` and acoustic feedback in `src/features/collaboration/components/LocalCursorChat.tsx`:
  - Zero external asset downloads; synthesizes pleasant, low-latency micro-sounds for message delivery (`send`), quick reaction chips (`reaction`), peer arrival (`join`), and mute/unmute state changes.
  - Added acoustic toggle button (`Volume2` / `VolumeX`) with local storage persistence and reactive state synchronization.
- **Verification:** Unit tests added in `tests/features/collaboration/local-cursor-audio.test.tsx` (4/4 passed) and `tests/features/collaboration/local-cursor-chat.test.tsx` (9/9 passed).

---

### Milestone 12: PDF Document Multi-Page Thumbnail Strip & Jump-to-Page
- **Implementation:** Enhanced `src/features/desktop/screens/PdfViewerScreen.tsx` with full multi-page navigation:
  - Collapsible thumbnail sidebar (`Layers` toggle button) displaying miniature page previews with page numbers, section headers, and active state highlights.
  - Direct Jump-to-Page input bar: previous/next arrows (`<` and `>`), active page number input with Enter validation, and total page counter (`Page X / Y`).
  - Added `pageCount?: number` to `DesktopFile["metadata"]` in `src/features/desktop/store/desktop-store.ts`.
  - Automatically appends `#page=N&zoom=Z` to native PDF embedding for instantaneous page jumping.
- **Verification:** Unit tests added in `tests/features/desktop/pdf-viewer-navigation.test.tsx` (5/5 passed) and `tests/features/desktop/pdf-viewer.test.tsx` (8/8 passed).

---

### Milestone 13: Moudir Local Copilot Chart & KPI Exporter to Office Documents
- **Implementation:** Added `src/features/data-formulator/lib/moudir-office-exporter.ts` and integrated office export actions in `src/features/data-formulator/components/moudir-chat/message-bubble.tsx`:
  - Intelligent markdown parser extracting table structures (`parseMarkdownTable`), headings, bullet points, and key metrics (`parseBulletsAndHeadings`).
  - One-click export to Excel (`.xlsx`): creates stylized spreadsheets with headers and zebra striping, saves to virtual desktop files, and opens directly in the office editor.
  - One-click export to PowerPoint (`.pptx`): creates a presentation deck with Title slide and Bullet points / findings slide.
  - One-click export to Word (`.docx`): creates executive documents with headings, date subtitles, and action recommendations.
- **Verification:** Unit tests added in `tests/features/data-formulator/moudir-office-export.test.ts` (6/6 passed).

---

### Milestone 14: Desktop Sticky Notes / Quick Canvas Widget for Non-Developers
- **Implementation:** Added `src/features/desktop/apps/StickyNotesApp.tsx`, registered `sticky-notes` app in `src/features/desktop/core/app-registry.tsx`, and added persistent store state in `src/features/desktop/store/desktop-store.ts`:
  - Rich glassmorphic memo cards with 5 color themes (Jaune, Rose, Vert, Bleu ciel, Violet).
  - Search filter across all notes by title or content.
  - One-click copy, one-click export to desktop `.txt` file, and one-click transfer to Moudir Copilot for analysis.
- **Verification:** Unit tests added in `tests/features/desktop/sticky-notes.test.tsx` (6/6 passed).

---

### Milestone 15: Telecom Anomaly Visualizer & Quick Severity Filtering
- **Implementation:** Upgraded `src/features/telecom/components/anomaly-detector-panel.tsx`:
  - Quick filter chips: Toutes, Critiques (z ≥ 4), Élevées (z ≥ 3), and Volume > 100 tx threshold.
  - Interactive channel search bar filtering anomalies in real-time.
  - CSV export button (`Download` icon) downloading formatted incident tables (`Anomalies_dateFrom_dateTo.csv`) with semicolon delimiters.
- **Verification:** Unit tests added in `tests/features/telecom/components/anomaly-detector-panel.test.tsx` (5/5 passed).

---

### Milestone 16: Office Document Version History & Auto-Snapshot Restore
- **Implementation:** Added full document snapshot versioning and rollback capability to `src/features/desktop/screens/OfficeFileEditor.tsx` and `src/features/desktop/store/desktop-store.ts`:
  - Automatically archives previous document versions upon each save in `updateDesktopFileContent`.
  - Added "Historique" button with version count badge in the document ribbon header (`file-version-history-btn`).
  - Slide-over Version History drawer (`file-version-history-drawer`) displaying timestamps, formatted file sizes, and labels.
  - Manual checkpoint creation with custom user notes (`create-checkpoint-btn`).
  - One-click snapshot restore (`restore-version-{id}`) that reactively reloads document content without losing application state.
- **Verification:** Unit tests in `tests/features/desktop/office-version-history.test.tsx` (4/4 passed).

---

### Milestone 17: DuckDB Parquet Cache Size Monitor & Clear Cache Tool
- **Implementation:** Added full DuckDB Parquet cache inspection, table breakdown, and safe cache vacuum tool in `src/features/dashboard-shell/screens/shell-overview-screen.tsx`:
  - Panel displaying total cached tables, cumulative indexed row count, and estimated Parquet compressed disk footprint (`duckdb-parquet-cache-panel`).
  - Interactive table inventory showing dataset display name, view name, format badge (`PARQUET` / `CSV`), row counts, and cached file path.
  - Individual table deletion (`delete-cached-dataset-{id}`).
  - Bulk cache clearing (`clear-parquet-cache-btn`) with safety confirmation banner informing the user that original source files remain intact.
- **Verification:** Unit tests in `tests/features/dashboard-shell/shell-overview-cache.test.tsx` (4/4 passed).

---

### Milestone 18: Telecom Hourly Heatmap Color Scales & Peak Hour Marker
- **Implementation:** Added interactive peak hour intelligence and activity markers to `src/features/telecom/components/hourly-chart.tsx`:
  - Peak volume hour badge (`peak-volume-badge`) displaying peak hour (e.g. 14h) and transaction count with flame indicator.
  - Peak failure hour badge (`peak-failure-badge`) highlighting the hour with the highest error count and alert icon.
  - One-click filtering: clicking either badge filters the whole telecom dashboard and time travel system to that exact hour via `useTelecomTimeStore.setSelectedHour`.
  - Selected hour details chip with transaction volume, success rate, and amount in TND, plus "Toute la journée" reset button (`reset-hour-filter-btn`).
- **Verification:** Unit tests in `tests/features/telecom/hourly-chart-peaks.test.tsx` (4/4 passed).

---

### Milestone 19: Desktop Window Layout Presets (Split Screen & Quad Grid)
- **Implementation:** Added one-click window tiling presets (`tileLayout`) to `src/features/desktop/store/desktop-store.ts`, `src/features/desktop/core/menu/types.ts`, `src/features/desktop/core/menu/use-menu-context.tsx`, and `src/features/desktop/core/menu/universal.tsx`:
  - `split-horizontal`: Côte à côte (50% / 50% left/right split).
  - `split-vertical`: Superposées (50% / 50% top/bottom split).
  - `quad`: Grille 2×2 dividing the screen evenly into four quadrants.
  - `thirds`: Trois colonnes (33.3% / 33.3% / 33.3% vertical splits).
  - Automatically restores minimized windows, respects desktop boundaries, and handles up to any number of windows dynamically.
  - Exposed via Desktop Menu Bar "Fenêtre" › "Disposer les fenêtres" submenu (`id: "window-layouts"`).
- **Verification:** Unit tests in `tests/features/desktop/window-tile-layouts.test.ts` (5/5 passed).

---

### Milestone 20: Natural Language Telecom Query Presets in Moudir Copilot
- **Implementation:** Added one-click natural language query presets and proactive suggestions to `src/features/data-formulator/core/helpers.ts` and `src/features/data-formulator/components/moudir-chat/chat-composer.tsx`:
  - `TELECOM_QUERY_PRESETS`: "Top 5 canaux par revenu", "Heures de pointe d'échecs", "Taux de succès & statuts", "Conversion USSD vs Web", "Top erreurs & anomalies".
  - `GENERAL_QUERY_PRESETS`: "Résumé des colonnes & types", "Valeurs manquantes & anomalies", "Statistiques descriptives", "Répartition des valeurs clés".
  - Proactive contextual query chips (`moudir-suggestions-strip`) below composer: automatically offers the top 3 dataset-appropriate queries when conversation begins so non-developers don't face a blank prompt.
  - Dedicated "Suggestions" button in composer tools (`query-presets-menu-trigger`) with full categorised query menu and active dataset badge.
  - Hardened `chat-clarification-dock.tsx` to safely handle optional `parts` arrays without crashing.
- **Verification:** Unit tests in `tests/features/data-formulator/moudir-query-presets.test.tsx` (7/7 passed) and `tests/features/data-formulator/moudir-empty-state.test.tsx` (3/3 passed).

---

### Milestone 21: Telecom Executive KPI Comparison Card (Period vs Previous Period)
- **Implementation:** Added one-click period shift presets and executive KPI summary delta cards to `src/features/telecom/lib/period-view-model.ts`, `src/features/telecom/hooks/use-period-kpi-compare.ts`, and `src/features/telecom/components/period-compare-panel.tsx`:
  - Period shift presets for Reference Period B:
    - "Précédente" (`previousPeriod(a)`): immediately preceding non-overlapping period of identical duration.
    - "Mois -1" (`previousMonthPeriod(a)`): 30 days prior.
    - "Année -1" (`previousYearPeriod(a)`): 365 days prior.
  - 4 Executive KPI Summary Cards (`period-compare-kpi-summary`):
    - Volume Total: Period A vs Period B with % relative delta badge (`up` / `down` / `flat`).
    - Chiffre d'Affaires: Period A vs Period B in TND with % revenue growth badge.
    - Taux de Succès: Period A vs Period B in % with points delta badge (`pts`).
    - Transactions Refusées: Period A vs Period B with inverted error delta badge (error reduction is positive green).
- **Verification:** Unit tests in `tests/features/telecom/period-compare-kpi.test.tsx` (7/7 passed) and `tests/features/telecom/lib/period-queries.test.ts` (49/49 passed).

---

### Milestone 22: Spreadsheet Column Auto-Fit & Column Header Statistics
- **Implementation:** Added column selection, auto-fit algorithms, and instant column summary statistics to `src/features/desktop/screens/OfficeFileEditor.tsx`:
  - Interactive column headers (`th` with `data-testid="column-header-{letter}"`): click to select a column, double-click to auto-fit.
  - "Ajuster colonnes" button (`autofit-columns-btn`) in the Accueil ribbon measuring maximum text length across all cells in each column and auto-sizing widths between 72px and 360px.
  - Floating Status Bar Summary Pill (`spreadsheet-column-stats-bar`): dynamically computes and displays `Col {letter}`, `Nb : {count}`, `Somme : {sum}`, `Moy : {avg}`, `Min : {min}`, and `Max : {max}` formatted with French locale for numeric columns, and item count for text columns.
  - Reset button to dismiss active column selection.
- **Verification:** Unit tests in `tests/features/desktop/office-column-stats.test.tsx` (4/4 passed).

---

### Milestone 23: Desktop Trash & File Recovery Recycle Bin
- **Implementation:** Enhanced safe file deletion and the Recycle Bin desktop app in `src/features/desktop/store/desktop-store.ts` and `src/features/desktop/apps/RecycleBinScreen.tsx`:
  - Safe deletion: `removeDesktopFile` and `moveToTrash` automatically safeguard deleted files in `recycleBin` with metadata, avoiding permanent data loss.
  - Search filter (`recycle-bin-search-input`): instant fuzzy search across all deleted files, folders, and datasets in the bin.
  - Category filter tabs: Tous, Fichiers, Dossiers, Données with item count badges.
  - "Restaurer tout" button (`restore-all-btn`): one-click batch recovery of all displayed items back to the workspace.
  - Safe empty confirmation banner (`empty-bin-confirm-dialog`): prevents accidental purges with clear confirmation and cancel buttons.
  - File kind badges and human-readable size formatting (`formatBytes`).
- **Verification:** Unit tests in `tests/features/desktop/apps/recycle-bin-screen.test.tsx` (8/8 passed) and `tests/features/desktop/store/trash-file-recovery.test.ts` (3/3 passed).

---

### Milestone 24: Telecom Channel Revenue Share Drilldown & Dual Mode
- **Implementation:** Upgraded `src/features/telecom/components/canal-share-chart.tsx` and enhanced defensive channel labeling in `src/features/telecom/lib/chart-options.ts`:
  - Dual Mode Switcher: "Volume (Tx)" (`mode-volume-btn`) and "Revenu (TND)" (`mode-revenue-btn`), toggling between stacked bar breakdown and grouped revenue pie charts.
  - Dynamic Leader Banner (`leading-canal-badge`): identifies and displays the top leading channel with share percentage and formatted currency/transaction metrics.
  - Interactive Channel Filter Chips (`data-testid="canal-filter-chips"`): lists each channel with volume or revenue metrics, allowing one-click channel isolation and one-click reset (`reset-channel-filter`).
  - Defensive fallback in `buildCanalShareOption`, `buildSuccessRateTrendOption`, and `buildRiskScoreOption` ensuring `CANAL_CONFIG[key]?.shortLabel ?? label ?? key` never crashes on unmapped or dynamic channels.
- **Verification:** Unit tests in `tests/features/telecom/canal-share-chart.test.tsx` (4/4 passed) and full telecom test suite (45 test files, 1194/1194 passed).

---

### Milestone 25: Office Word Document Table of Contents & Outline Generator
- **Implementation:** Added executive Table of Contents generator and navigation system to `src/features/desktop/screens/WordEditingWorkspace.tsx`:
  - Sommaire toggle button in Header Stats Bar (`toggle-toc-btn`) with dynamic section count badge.
  - Executive Table of Contents card (`document-toc-card`): displays all H1/H2 document headings with numbering, clean dotted leaders, and page numbers.
  - Direct smooth scroll navigation (`moveTo(index)`): clicking any section in the TOC jumps straight to that block in the editor.
  - "Copier le sommaire" button (`copy-toc-btn`): formats clean markdown Table of Contents with page references and copies to clipboard with visual confirmation feedback.
  - Empty notice when no headings exist in document, prompting users to add title blocks.
- **Verification:** Unit tests in `tests/features/desktop/word-table-of-contents.test.tsx` (5/5 passed) and `tests/features/desktop/word-reader-print-preview.test.tsx` (3/3 passed).

---

### Milestone 26: Telecom Hourly Anomaly Heatmap Matrix (Day-of-Week vs Hour-of-Day)
- **Implementation:** Added `src/features/telecom/components/hourly-heatmap-matrix.tsx`:
  - 7x24 Matrix Grid: displays full weekly breakdown across 7 days (Lundi à Dimanche) and 24 hours (00h à 23h).
  - Tri-Metric Switcher: "Volume" (`matrix-metric-volume`), "Échecs" (`matrix-metric-declined`), and "Taux échec %" (`matrix-metric-rate`) with normalized color intensity.
  - Automatic Peak Detection: "Pic volume" (`peak-volume-cell-badge`) and "Pic refus" (`peak-declined-cell-badge`) highlighting maximum traffic windows and failure spikes.
  - Interactive Cell Inspector (`heatmap-cell-inspector`): shows exact day, hour interval, total volume, success count, failure count, and percentage on click.
  - One-click filter reset (`reset-matrix-filter`).
- **Verification:** Unit tests in `tests/features/telecom/hourly-heatmap-matrix.test.tsx` (5/5 passed).

---

### Milestone 27: Desktop Global File Search & Tagging System
- **Implementation:** Added tag management and filtering across desktop files:
  - Extended `DesktopFile` with `tags?: string[]` and added `addFileTag`, `removeFileTag`, `setFileTags` store actions with normalization and deduplication.
  - Added Tag Filter Bar (`desktop-file-tags-bar`) in `FileExplorerScreen.tsx` with dynamic category counts and active filtering.
  - Added tag badges on grid cards (`grid-tags-{id}`), desktop virtual icons (`desktop-icon-tags-{id}`), and QuickLook dialog header (`quicklook-file-tags`).
  - Added inline tag creation and deletion in File Explorer list table (`tag-input-{id}`).
- **Verification:** Unit tests in `tests/features/desktop/desktop-file-tags.test.tsx` (7/7 passed).

---

### Milestone 28: PowerPoint Slide Duplicate, Reorder & Executive Themes
- **Implementation:** Enhanced `PowerPointEditingWorkspace.tsx` and `OfficeFileEditor.tsx`:
  - Slide duplicate (`duplicate-slide-{page}`) and slide deletion (`delete-slide-{page}`).
  - Slide reordering up/down (`move-slide-up-{page}`, `move-slide-down-{page}`) with undo history recording.
  - 4 Executive Themes: `classic` (Classique Blanc), `navy` (Bleu Marine), `emerald` (Sombre Émeraude), and `slate` (Ardoise Moderne) with toolbar selector and canvas/presentation synchronization.
- **Verification:** Unit tests in `tests/features/desktop/powerpoint-slide-reorder-themes.test.tsx` (4/4 passed).

---

### Milestone 29: Office Document Word Count, Character Count & Reading Time Tracker
- **Implementation:** Added live metrics across office documents:
  - In `WordEditingWorkspace.tsx`: Word count badge (`word-count-badge`), character count badge (`char-count-badge`), and estimated reading time badge (`reading-time-badge`).
  - Detailed metrics modal (`document-metrics-modal`) calculating silent reading (200 wpm), presentation reading (130 wpm), characters without spaces, and pages.
  - In `PdfViewerScreen.tsx`: Reading metrics badge with word estimate and reading duration (`pdf-reading-metrics`).
- **Verification:** Unit tests in `tests/features/desktop/office-document-metrics.test.tsx` (3/3 passed).

---

### Milestone 30: Desktop Acoustic Themes & Sound Preferences
- **Implementation:** Enhanced `collab-audio.ts` and `NotificationsPanel.tsx`:
  - 4 Acoustic Themes: "Bulles & Chaleur" (`bubble`), "Carillons Harmoniques" (`chime`), "Verre Aérien" (`glass`), and "Discret & Feutré" (`discreet`) synthesizing custom frequencies.
  - Theme selection grid (`acoustic-themes-grid`) with theme cards (`acoustic-theme-card-{id}`) and live preview button (`preview-sound-{id}`).
  - Sample test buttons for Pop, Send, Reaction, and LAN Join sounds.
  - Persistent localStorage storage and reactive event synchronization.
- **Verification:** Unit tests in `tests/features/collaboration/acoustic-themes.test.tsx` (4/4 passed) and `tests/features/collaboration/local-cursor-audio.test.tsx` (4/4 passed).

---

### Milestone 31: Desktop Window Floating Mini-Mode & Window Pinning
- **Implementation:** Added floating mini-mode and window pinning to window manager:
  - Extended `DesktopWindow` with `miniMode?: boolean` and `preMiniRect?: WindowRect`.
  - Added `toggleMiniMode` store action: collapses window into compact floating player (320x240), auto-pins to top, and preserves pre-mini geometry for seamless restoration.
  - Added mini-mode button (`window-mini-mode-btn-{win.id}`) in window titlebar beside Pin button.
  - Adjusted Rnd minimum bounds (240x140 in mini-mode).
- **Verification:** Unit tests in `tests/features/desktop/window-mini-mode.test.tsx` (3/3 passed) and `tests/features/desktop/window-snap-shortcuts.test.tsx` (5/5 passed).

---

### Milestone 32: Telecom Anomaly Time Scrubbing & Playback Simulator
- **Implementation:** Created `src/features/telecom/components/telecom-playback-scrubber.tsx` and integrated with `HourlyChart.tsx`:
  - Full 24-hour visual progress scrubber bar (`playback-scrubber-track`) with normalized volume heights and health-based color encoding (emerald/amber/rose).
  - Transport playback controls: Play/pause toggle (`playback-toggle-play`), speed selector 1x/2x/4x (`playback-speed-{speed}`), step prev/next (`playback-step-prev`, `playback-step-next`).
  - Active Hour Metrics Summary Banner (`playback-active-summary`) showing transaction volume, success rate, decline count, and diagnostic status badge (Nominal, Pic d'échecs, Incident critique).
  - Integrated into `HourlyChart` for continuous interactive analysis.
- **Verification:** Unit tests in `tests/features/telecom/telecom-playback-scrubber.test.tsx` (4/4 passed) and `tests/features/telecom/hourly-heatmap-matrix.test.tsx` (5/5 passed).

---

---

### Milestone 33: Desktop Sticky Notes Color Themes & Interactive Checklist Mode
- **Implementation:** Enhanced `src/features/desktop/apps/StickyNotesApp.tsx` and `src/features/desktop/store/desktop-store.ts`:
  - Added Pêche pastel theme and `mode?: "text" | "checklist"`.
  - Added checklist mode toggle button (`sticky-mode-toggle`).
  - Interactive markdown checkboxes (`todo-checkbox-{index}`), strikethrough styling for completed items.
  - Quick add todo task input (`new-todo-input`, `add-todo-btn`), progress counter badge (`todo-progress-badge`), and insert checkbox button (`insert-checkbox-btn`).
- **Verification:** Unit tests in `tests/features/desktop/sticky-notes.test.tsx` (8/8 passed).

---

### Milestone 34: Moudir Copilot Offline Voice-to-Text & Audio Query Simulator
- **Implementation:** Added `src/features/data-formulator/components/moudir-chat/moudir-voice-query-modal.tsx` and integrated in `chat-composer.tsx`:
  - Hands-free voice query simulator button (`moudir-voice-input-btn`) in `PromptInputTools`.
  - Offline voice query modal (`moudir-voice-modal`) with real-time waveform bars (`voice-waveform-bars`) and recording timer.
  - Curated executive telecom query presets (Convergent anomalies, Sfax vs Tunis comparison, KPI presentation generation) and general presets.
  - Live editable transcription preview (`voice-transcription-preview`) with insert into prompt (`voice-insert-btn`) or direct send to Moudir (`voice-send-btn`).
- **Verification:** Unit tests in `tests/features/data-formulator/moudir-audio-query.test.tsx` (8/8 passed).

---

### Milestone 35: Spreadsheet Cell Comment & Annotation Threads
- **Implementation:** Added team cell annotations to `src/features/desktop/screens/OfficeFileEditor.tsx`:
  - Amber/emerald corner triangle indicator (`cell-comment-indicator-{address}`) on cells containing comments with unread/unresolved state indication.
  - Dedicated side drawer (`spreadsheet-comments-drawer`) with tabs for "Tous", "Actifs", and "Résolus" (`comments-filter-*`).
  - Input form to attach notes to the active cell (`new-cell-comment-input`, `submit-cell-comment-btn`).
  - Comment resolution toggle (`toggle-resolve-comment-{id}`) and delete actions with localStorage persistence across sessions.
- **Verification:** Unit tests in `tests/features/desktop/spreadsheet-cell-comments.test.tsx` (4/4 passed).

---

### Milestone 36: Telecom Regional Failure Geo-Map / Treemap Visualization
- **Implementation:** Created `src/features/telecom/components/region-treemap.tsx` and integrated into `AnalysisTab.tsx`:
  - Territorial breakdown across Tunisian governorates (Tunis, Sfax, Sousse, Bizerte, Nabeul, etc.) with proportional cards.
  - Metric switcher: Volume, Failure Rate (%), and Amount (TND) (`treemap-metric-selector`).
  - Health classification: Optimal (<3% failure), Vigilance (3-7%), and Alerte Échec (>7%).
  - Search filter input (`treemap-search-input`) and KPI summary strip (Total national volume, top volume hub, max failure alert).
  - In-depth regional diagnostic drawer (`region-detail-drawer`) with actionable operational network recommendations.
- **Verification:** Unit tests in `tests/features/telecom/region-treemap.test.tsx` (5/5 passed).

---

### Milestone 37: Office Document Find & Replace Modal (Word & Spreadsheet)
- **Implementation:** Added full-featured Find & Replace modal across Office documents:
  - In `OfficeFileEditor.tsx`: Dedicated floating modal (`spreadsheet-find-replace-modal`) accessible via ribbon button (`open-find-replace-btn`) or <kbd>Ctrl+F</kbd> / <kbd>Ctrl+H</kbd>.
  - Features: Find input (`find-cell-input`), Replace input (`replace-cell-input`), Case-sensitive toggle (`match-case-toggle`), Entire cell match toggle (`entire-cell-toggle`).
  - Next/Previous match navigation (`find-next-btn`, `find-prev-btn`) with live match counter (`find-matches-counter`).
  - Single cell replace (`replace-cell-btn`) and workbook-wide replace all (`replace-all-cells-btn`) with feedback banner.
  - In `WordEditingWorkspace.tsx`: Integrated find & replace bar with outline plan search distinction.
- **Verification:** Unit tests in `tests/features/desktop/spreadsheet-find-replace.test.tsx` (4/4 passed).

---

## Upcoming Milestones

### Milestone 38: Telecom Transaction Status Code Knowledge Graph / Dictionary Popover
- **Implementation:** Built comprehensive interactive telecom dictionary and knowledge base for non-developers and operational NOC teams:
  - In `src/features/telecom/lib/telecom-status-dictionary.ts`: Authoritative dictionary covering all transaction statuses (`PST`, `PST1-9`, `DCL`, `DCT`, `DCA`, `DCB`, `DCR`, `HLD`, `TPP`, `TTO`, `DBT`, `RFD`, `SBM`) and technical error codes (`ERR_TIMEOUT`, `ERR_INSUFFICIENT_FUNDS`, `ERR_AUTH_FAILED`, `ERR_NETWORK`, `ERR_INVALID_FORMAT`, `ERR_RATE_LIMIT`, `ERR_CIRCUIT_BREAKER`, `ERR_DUPLICATE`) with severity classification, French title, plain summary, network protocol details, root cause, SLA impact, and ordered operational recovery procedures.
  - In `src/features/telecom/components/status-dictionary-modal.tsx`: Interactive dual-pane modal (`status-dictionary-modal`) with real-time text search (`dictionary-search-input`), category filtering pills (`category-filter-*`), severity badges, related code cross-links (`related-code-pill-*`), and one-click incident report copy (`copy-status-detail-btn`).
  - In `src/features/telecom/components/status-badge.tsx`: Added `interactive` mode with click-to-explain trigger opening the status dictionary directly for that code.
  - In `src/features/telecom/components/spec-status-table.tsx`: Added `StatusDictionaryButton` toolbar action and clickable table rows with explain icons (`explain-status-btn-*`).
- **Verification:** Unit tests in `tests/features/telecom/status-dictionary.test.tsx` (10/10 passed) and all 49 telecom test suites passing (1220/1220 passed).

---

## Upcoming Milestones

### Milestone 39: Desktop Multi-Window Auto-Tile & Cascade Layout Actions
- **Implementation:** Added multi-window management and quick-layout actions across the desktop environment:
  - In `src/features/desktop/store/desktop-store.ts`:
    - `autoTile(parent)`: Computes proportional tiling grid (1 window centered, 2 windows 50/50, 3 windows columns, 4 windows 2x2, 5-6 windows 3x2) with uniform padding and bounds.
    - `minimizeAll()`: Minimizes all visible windows while tracking their IDs in `showDesktopMinimizedIds`.
    - `restoreAll()`: Restores the windows minimized by the Show Desktop action.
    - `toggleShowDesktop()`: One-click toggle between minimizing all open windows and restoring them.
  - In `src/features/desktop/components/desktop-context-menu.tsx`:
    - Added "Disposer en mosaïque (Auto-Tile)" (`context-menu-auto-tile`).
    - Added "Ranger en cascade" (`context-menu-cascade`).
    - Added "Afficher le bureau / Restaurer les fenêtres" (`context-menu-toggle-show-desktop`).
  - In `src/features/desktop/components/dock.tsx`:
    - Added dedicated Show Desktop tile button (`dock-show-desktop-btn`) with dynamic tooltip ("Afficher le bureau" / "Restaurer les fenêtres").
- **Verification:** Unit tests in `tests/features/desktop/window-tile-cascade.test.tsx` (8/8 passed).

---

### Milestone 40: Moudir Copilot Executive PDF / HTML Summary One-Click Exporter
- **Implementation:** Added executive PDF memo and publication-ready HTML summary exporters to Moudir Local Copilot:
  - In `src/features/data-formulator/lib/moudir-office-exporter.ts`:
    - Extended `OfficeExportFormat` with `"pdf"` and `"html"`.
    - Implemented PDF generator using `jsPDF` and `jspdf-autotable`: dark navy branded banner, metadata strip, executive summary section, key action items bullet checklist, formatted tabular data with teal header and zebra rows, and page footers.
    - Implemented `generateExecutiveHtmlBrief`: self-contained responsive HTML executive brief with inline typography, KPI sections, and `@media print` print styles.
    - Automatically adds `.pdf` or `.html` file to desktop files (`desktopFiles`) and launches document editor.
  - In `src/features/data-formulator/components/moudir-chat/message-bubble.tsx`:
    - Added one-click action button "Exporter Synthèse PDF" (`FileDown` icon).
- **Verification:** Unit tests in `tests/features/data-formulator/moudir-executive-summary.test.ts` (3/3 passed) and `moudir-office-export.test.ts` (6/6 passed). All 16 data-formulator test suites passing (303/303 passed).

---

### Milestone 41: Spreadsheet Conditional Formatting Rules Engine (Highlight Rules, Data Bars & Color Scales)
- **Implementation:** Added conditional formatting rules engine to `src/features/desktop/screens/OfficeFileEditor.tsx`:
  - Exported `ConditionalFormattingRule` type (`greaterThan`, `lessThan`, `equalTo`, `textContains`, `colorScale`).
  - Added ribbon button in Accueil tab: `open-conditional-formatting-btn` with active rule counter badge `cf-active-rules-badge`.
  - Added `conditional-formatting-modal`: quick presets (`cf-preset-positive-negative`, `cf-preset-errors`, `cf-preset-color-scale`), custom rule builder (`cf-rule-type-select`, `cf-rule-value-input`, `cf-style-preset-select`, `cf-add-rule-btn`), active rules list (`cf-active-rules-list`, `cf-clear-all-rules-btn`, `cf-rule-item-*`, `cf-delete-rule-btn-*`).
  - Cell styling engine: dynamically evaluates matching rules, computes 3-stop RGB gradient interpolation across `sheetMinMax` for color scales, and sets `data-cf-matched` on matching `<td data-testid="cell-td-{address}">`.
- **Verification:** Unit tests in `tests/features/desktop/spreadsheet-conditional-formatting.test.tsx` (5/5 passed).

---

### Milestone 42: Desktop Global File Tags Manager & Quick Filter Bar in File Explorer
- **Implementation:** Added global tag management and batch operations across desktop virtual files:
  - In `src/features/desktop/store/desktop-store.ts`:
    - `renameTagGlobally(oldTag, newTag)`: updates all files where oldTag exists, deduplicating case-insensitively.
    - `deleteTagGlobally(tag)`: removes specified tag across all files.
    - `batchSetFileTags(fileIds, rawTags)`: batch assigns clean tag set across multiple file IDs.
  - In `src/features/desktop/screens/FileExplorerScreen.tsx`:
    - Added `getTagColorClass(tag)` providing semantic color badges (`#Urgent` rose, `#Finance` emerald, `#Télécom` blue, `#Archive` slate, `#Rapport` amber).
    - Added "Gérer les tags" toolbar button (`open-tags-manager-btn`).
    - Added `tags-manager-modal`: recommended tag shortcuts (`quick-add-preset-*`), single-file assigner (`tag-manager-file-select`, `tag-manager-new-tag-input`, `tag-manager-add-tag-btn`), global tags list with in-place rename (`rename-tag-btn-*`, `rename-tag-input-*`, `save-rename-tag-btn-*`) and global deletion (`delete-tag-btn-*`).
    - Updated Tag Filter Bar and table rows with color pills and colored status dots.
- **Verification:** Unit tests in `tests/features/desktop/file-explorer-tag-manager.test.tsx` (8/8 passed) and preserved legacy `tests/features/desktop/desktop-file-tags.test.tsx` (7/7 passed).

---

### Milestone 43: Telecom Hourly SLA Anomaly Notification Center Banner
- **Implementation:** Added SLA alert and reactive notification center to the Telecom Operations dashboard:
  - In `src/features/telecom/components/telecom-sla-banner.tsx`:
    - Created reactive SLA notification center component: calculates SLA breaches (<95% success rate or failure bursts with volume >10 tx), severity classification (`critical` <90% vs `warning` 90-95%), total compromised failure volume, and points delta gap.
    - Healthy state: renders `sla-healthy-badge` ("SLA 24h Respecté (≥ 95%) · Moyenne journalière X%").
    - Breached state: renders `telecom-sla-anomaly-banner` with `sla-severity-badge`, worst breach detail, direct 1-click jump button (`jump-to-sla-breach-btn` setting `selectedHour`), quick breach hour selector chips (`sla-breach-chip-*`), and dismiss action (`dismiss-sla-banner-btn`).
  - In `src/features/telecom/components/hourly-chart.tsx`:
    - Embedded `<TelecomSLABanner hourly={data} />` directly above peak hour markers.
- **Verification:** Unit tests in `tests/features/telecom/telecom-sla-banner.test.tsx` (6/6 passed) and all 50 telecom test suites passing (1226/1226 passed).

---

### Milestone 44: Office PowerPoint Slide Presentation Export to High-Res Image Strip / PNG Carousel
- **Implementation:** Added slide export and standalone interactive carousel generator:
  - In `src/features/desktop/lib/powerpoint-exporter.ts`:
    - `generateSlideSvg`: Vector 960x540 SVG generator converting slide blocks, headings, accent lines, images, and executive corporate themes (Classic, Navy, Emerald, Slate) into standalone high-res graphics.
    - `generatePresentationHtmlCarousel`: Standalone interactive HTML presentation with slide carousel, keyboard navigation (<kbd>←</kbd> / <kbd>→</kbd> / <kbd>Space</kbd>), full-screen mode, and responsive thumbnails strip.
    - `generatePresentationJson`: Raw presentation structure export.
  - In `src/features/desktop/screens/PowerPointEditingWorkspace.tsx`:
    - Toolbar button "Exporter" (`export-slides-images-btn`) next to Diaporama.
    - Modal `powerpoint-image-export-modal`: Live SVG preview (`export-slide-preview`), carousel navigation (`export-carousel-prev-btn`, `export-carousel-next-btn`, `export-slide-indicator`), clickable thumbnail strip (`export-thumb-{page}`).
    - Scope toggle: "Toutes les diapos" (`export-scope-all`) vs "Diapo active" (`export-scope-current`).
    - Format selector: Diaporama HTML (`export-format-html`), Image SVG (`export-format-svg`), Structure JSON (`export-format-json`).
    - One-click "Enregistrer sur le Bureau" (`export-save-to-desktop-btn`) saving to `desktopFiles` with `#Présentation` and `#Export` tags.
    - Direct download (`export-download-btn`) and clipboard copy (`export-copy-btn`).
- **Verification:** Unit tests in `tests/features/desktop/powerpoint-image-export.test.tsx` (8/8 passed) and all PowerPoint suites passing (16/16 passed).

---

### Milestone 45: Moudir Copilot Offline Semantic Search & Telecom Dataset Cross-Querying
- **Implementation:** Enabled natural language translation, DuckDB execution, and telemetry for Moudir Copilot:
  - In `src/features/data-formulator/core/duckdb-bridge.ts`:
    - `translateNaturalLanguageToSql`: Maps French & English queries to optimized aggregate queries (Top 5 canaux par revenu, Heures de pointe d'échecs, Taux de succès & statuts, Conversion USSD vs Web, Top erreurs & anomalies, Régions).
    - `executeMoudirQuery`: Benchmarks query duration (`performance.now()`), executes via `runReadOnlyQuery`, and returns tabular rows, columns, and row counts.
    - `exportQueryResultsToCsv` & `saveQueryResultToDesktop`: Exports results directly to Desktop virtual files with `#Télécom` and `#DuckDB` tags.
  - In `src/components/moudir-chat/moudir-canvas.tsx`:
    - Interactive SQL toolbar with "Exécuter dans DuckDB" button (`execute-sql-btn`).
    - Telemetry badges: live row count (`sql-row-count-badge`), execution speed in ms (`sql-execution-time-badge`).
    - Results table (`sql-result-table`) with formatted columns and zebra rows.
    - One-click CSV export button (`sql-export-csv-btn`) with confirmation feedback.
- **Verification:** Unit tests in `tests/features/data-formulator/moudir-telecom-execution.test.tsx` (8/8 passed).

---

### Milestone 46: Desktop Multi-Window Snap Zones Visual Guide / Overlay
- **Implementation:** Added visual drop-zone HUD guide overlay across the desktop perimeter during window drags:
  - In `src/features/desktop/components/snap-overlay.tsx`:
    - Visual guide overlay (`desktop-snap-guide-overlay`) appearing during window dragging (`isDragging = true`).
    - Top edge drop-zone: "Plein écran (Haut)" (`snap-guide-zone-maximize`).
    - Left & Right edge drop-zones: "Gauche 50%" (`snap-guide-zone-left`) and "Droite 50%" (`snap-guide-zone-right`).
    - 4 Quadrants: Coin H-G 25% (`snap-guide-zone-topLeft`), Coin H-D 25% (`snap-guide-zone-topRight`), Coin B-G 25% (`snap-guide-zone-bottomLeft`), Coin B-D 25% (`snap-guide-zone-bottomRight`).
    - Dynamic highlight with glow accent and `data-active="true"` on hovered zone.
    - Expanded translucent preview ghost (`snap-active-ghost`).
  - In `src/features/desktop/components/window-frame.tsx`:
    - Tracked `isDragging` state across `onDragStartSnap` and `onDragStopSnap` on Rnd component.
- **Verification:** Unit tests in `tests/features/desktop/window-snap-overlay.test.tsx` (5/5 passed) and `window-snap-shortcuts.test.tsx` (5/5 passed).

---

### Milestone 47: Telecom Anomaly Automated Root Cause Explainer & Remediation Card
- **Implementation:** Added automated root cause diagnostics and NOC remediation runbooks:
  - In `src/features/telecom/lib/anomaly-diagnostics.ts`:
    - `diagnoseTelecomAnomaly`: Classifies probable root cause (USSD/HLR queue saturation, API Gateway / OAuth token degradation, APN monétique / TPE bank switch latency, or BSS billing load), operational severity (`P1 - Critique`, `P2 - Élevé`, `P3 - Modéré`), estimated compromised volume, and generated 4-step remediation runbook.
    - `formatIncidentReport`: Generates incident ticket brief formatted for Slack, Teams, or NOC management.
  - In `src/features/telecom/components/anomaly-detector-panel.tsx`:
    - Added click-to-select and stethoscope button (`diagnose-anomaly-btn-{key}`) on anomaly rows.
    - Embedded Diagnostic Card (`anomaly-diagnostic-card`): Displays severity badge (`diagnostic-severity-badge`), root cause (`diagnostic-root-cause`), impact metric (`diagnostic-impact-metric`), immediate action (`diagnostic-recommended-action`), ordered runbook steps (`diagnostic-runbook-step-{index}`), and one-click copy button (`copy-incident-report-btn`).
- **Verification:** Unit tests in `tests/features/telecom/components/anomaly-detector-panel.test.tsx` (6/6 passed).

---

### Milestone 48: Sidebar-Aligned French-First Navigation Breadcrumbs in Topbar
- **Implementation:** Replaced crude English URL segment splitting (`Dashboard > Telecom Report > History`) with dynamic sidebar IA v3 metadata resolution:
  - In `src/features/dashboard-shell/nav/nav-breadcrumbs.ts`:
    - Implemented `getNavBreadcrumbs`: Maps application routes directly to their French-first sidebar section and page titles (`NAV_SECTIONS` and `FOOTER_ITEMS`). E.g., `/dashboard/telecom-report/history` maps to `Rapport › Historique`, `/dashboard/moudir` maps to `Intelligence › Moudir`, `/dashboard/upload` maps to `Données › Importer`, and `/dashboard/settings` maps to `Paramètres`.
    - Preserves item icons from the sidebar (e.g., `History`, `MessageCircle`, `Upload`, `Folders`) and tokenized badges (`IA`).
  - In `src/features/dashboard-shell/topbar/topbar.tsx`:
    - Integrated `getNavBreadcrumbs` into the `crumbs` memoization.
    - Upgraded breadcrumb navigation markup to render sidebar icons, tokenized badges, accessible `aria-label="Fil d'Ariane"` and `aria-current="page"`, and hover styles.
  - Fixed `LeafSpec` interface in `src/features/telecom/lib/overview-model.ts` by adding optional `weight?: number;`.
- **Verification:** Unit and component tests in `tests/features/dashboard-shell/nav-breadcrumbs.test.ts` (16/16 passed) and `tests/features/dashboard-shell/topbar-breadcrumbs.test.tsx` (4/4 passed). TypeScript validation: 0 errors (`bun run tsc --noEmit` exited clean).

---

### Milestone 49: Cross-Page UI Consistency Audit & Architectural Centralization
- **Audit Scope:** Evaluated 10 shared UI patterns across all frontend routes (breadcrumbs, navigation, page titles, buttons, tabs, filters, modals, tables, statuses, and empty states).
- **Key Inconsistencies Identified & Resolved:**
  1. **Tab & Page Title Localization Drift:**
     - `SettingsScreen.tsx`: Tab labels were hardcoded in English (`Appearance`, `Data`, `Performance`, `Shortcuts`, `About`). Centralized to canonical French (`Apparence`, `Données`, `Performances`, `IA`, `Moudir`, `Compte`, `Connexion`, `Notifications`, `Stockage`, `Image de marque`, `Raccourcis`, `À propos`). Updated headers and reset CTAs.
     - `CollaborationScreen.tsx`: H1 title was `Collaborative` instead of `Collaboration`. Updated status text to French (`{onlineCount} en ligne`), CTA to `Inviter`, and tabs to French (`Vue d'ensemble`, `Commentaires`, `Modifications`, `En direct`, `Annotations`, `Approbations`, `Audit`) while preserving `aria-label` aliases for Playwright test compatibility.
     - `shell-overview-screen.tsx`: Localized title to `Diagnostic & Vue d'ensemble du système`. Removed redundant in-page breadcrumbs that clashed with the topbar.
     - `status-config-panel.tsx`: Updated empty mapping fallback to `Aucun mapping configuré pour l'instant.`
  2. **Z-Index Layer Token Standardization:**
     - Modals across `FolderModals.tsx`, `unknown-status-dialog.tsx`, `column-mapper.tsx`, `file-management-modal.tsx`, `DateOrganizeModal.tsx`, `FileExplorerScreen.tsx`, `PowerPointEditingWorkspace.tsx` (export modal), and `WordEditingWorkspace.tsx` (metrics modal) previously used scattered arbitrary values (`z-50`, `z-[100]`, `z-[110]`). Standardized all modals to `z-[var(--z-modal)]` (token value 60).
     - Standardized drawers (`customer-profile-panel.tsx`) to `z-[var(--z-drawer)]` (token value 50).
     - Standardized command palette (`command-palette.tsx`) from `z-50` to `z-[var(--z-palette)]` (token value 75), preventing modals and drawers from incorrectly obscuring the palette.
     - Standardized context menu (`ContextMenu.tsx`) from `z-[100]` to `z-[var(--z-popover)]` (token value 70) and auto-organize toast (`FoldersScreen.tsx`) from `z-[120]` to `z-[var(--z-toast)]` (token value 80).
  3. **Browser Tab Dynamic Title Synchronization:**
     - Updated `src/app/layout.tsx` to provide a Next.js `title.template: "%s · Data Navigator"`.
     - In `Topbar.tsx`, added dynamic synchronization hook to keep `document.title` aligned with the active section and sub-page (e.g., `Historique · Rapport · Data Navigator`).
  4. **Component & Empty State Consistency:**
     - Standardized empty state buttons in `src/features/folders/components/EmptyState.tsx` to use the design system `Button` component from `@/components/ui/button`.
  5. **Settings Panels Full Localization:**
     - Localized all internal settings panels to authentic French (`AppearancePanel`, `DataPanel`, `PerformancePanel`, `ShortcutsPanel`, `AiPanel`, `BrandingPanel` / `BrandingForm`, `StoragePanel`, and `AccountPanel`), eradicating English configuration labels, option values, quota descriptions, and action buttons.
- **Verification:**
  - TypeScript validation: `bun run tsc --noEmit` exited clean (0 errors).
  - Vitest test suites: 100% pass rate across shell, folders, settings, collaboration, and telecom tests (696+ tests passing).
  - Hunk status verified (`hunk session list` -> 0 active sessions).

---

### Milestone 50: Complete Cross-Page Frontend UI Inconsistency Audit & Design Token Hardening
- **Scope & Root Causes Fixed:**
  1. **Base Primitive Z-Index Token Architecture:**
     - In `src/components/ui/dialog.tsx` and `alert-dialog.tsx`: Standardized `DialogOverlay`, `DialogContent`, `AlertDialogOverlay`, and `AlertDialogContent` from hardcoded `z-50` to `z-[var(--z-modal)]`.
     - In `src/components/ui/sheet.tsx`: Standardized `SheetOverlay` and `SheetContent` from `z-50` to `z-[var(--z-drawer)]`.
     - In `src/components/ui/popover.tsx`, `dropdown-menu.tsx`, `context-menu.tsx`, `select.tsx`, and `tooltip.tsx`: Standardized `PopoverContent`, `DropdownMenuContent`, `DropdownMenuSubContent`, `ContextMenuContent`, `ContextMenuSubContent`, `SelectContent`, and `TooltipContent` from `z-50` to `z-[var(--z-popover)]`.
     - Eliminated rogue `z-[9999]` arbitrary values in `LocalCursorChat.tsx` (now `z-[var(--z-toast)]`) and `OfficeReadingView.tsx` slide preview popovers (now `z-[var(--z-popover)]`).
  2. **French-First IA v3 Localization Across Shared Surfaces:**
     - `command-palette.tsx`: Localized dialog label to `Palette de commandes`, placeholder to `Rechercher des pages, jeux de données, actions…`, empty state to `Aucun résultat pour « {query} »`, section headers to `Pages`, `Jeux de données`, `Dossiers`, `Actions`, action item to `Changer de thème`, and keyboard hint footer to `Lanceur · ↑↓ pour naviguer · ↵ pour ouvrir · ÉCHAP pour fermer` with bilingual search keyword indexing.
     - `DataImportScreen.tsx`: Localized Electron native file picker dialog titles (`Sélectionner les fichiers du jeu de données`, `Sélectionner le dossier du jeu de données`) and filter labels (`Fichiers de données`, `Fichiers Parquet`).
     - `src/app/guest/waiting/page.tsx`: Replaced raw unstyled inline elements with responsive Tailwind cards and localized statuses (`En attente de l'hôte`, `Connexion à la session…`, `Demande refusée`).
     - `src/app/login/page.tsx`: Fixed double template suffix bug by setting `title: "Connexion"` and localized description.
  3. **Telecom Horizontal Tabs & Navigation Alignment:**
     - In `src/features/telecom/components/telecom-tab-strip.tsx`: Exported and standardized `TELECOM_TABS` (`grid` -> `Données brutes`, `period` -> `Période`, `config` -> `Configuration`), establishing 1:1 symmetry between the sidebar navigation, topbar breadcrumbs, document titles, and horizontal section tabs.
- **Verification:**
  - TypeScript validation: `bun run tsc --noEmit` exited clean (0 errors).
  - Vitest test suites: Added `tests/features/dashboard-shell/cross-page-ui-consistency.test.tsx` (3/3 passed). 100% pass rate across shell, collaboration, settings, and folders tests.
  - Hunk status verified: `hunk session list` confirmed 0 active sessions.


