# @dn/data-navigator

## 1.6.1

### Patch Changes

- Repair the release pipeline so tagging, the Windows and Linux builds, checksum verification and publishing complete. Application code is unchanged from 1.6.0, whose tag was left unpublished.

## 1.6.0

### Minor Changes

- b7db3f9: Redesign the Telecom Revenue screen as an editorial financial statement with a live Sankey money-flow, centralize telecom category labels in the YAML spec, harden Electron auth/storage/DuckDB guards, and remove Storybook and stale repository artifacts.
- 13b98d2: Enrich the Telecom Revenue money-flow chart with the full volume-to-status reconciliation, per-family top channels, on-chart amounts and shares, click-to-filter, an expand control, and previous-period comparison in tooltips.

### Patch Changes

- f511ef9: Update node-llama-cpp, @axe-core/playwright, and @tailwindcss/postcss to their latest compatible releases.
- afdf628: Update papaparse, bonjour-service, and @zxcvbn-ts/core to their latest compatible releases.
- f8d0852: Update better-auth, drizzle, ai, dexie, p-queue, jspdf-autotable, and react-virtual to their latest patch releases.
- f6ffccd: Fix the Revenue screen crashing when the money-flow chart updates, show every flow label, and apply the selected replay date to the Revenue queries.
- 4fb70f5: Fix the Revenue money-flow chart throwing an error when hovering a node or link.
- bcf765c: Show which period the Revenue screen is computed on, and cover the selected-day queries with a test.
- 0a73a3e: Upgrade Next.js to 16.4.6 to resolve moderate security advisories.

## 1.5.0

### Minor Changes

- 7093e22: Add unified Telecom Revenue hub: Revenue vs Non-Revenue views with waterfall and audit ledger, Sabba revenue classification, and review fixes (detected columns for revenue queries, 3-mode Synthèse/Cascade/Grand Livre switcher, revenue groups rendering, inactive-channel classification, error surfacing, CSV and keyboard accessibility).

## 1.4.1

### Patch Changes

- Align telecom canal queries, column detection, and voucher length criteria with rapport journalier channel rules

## 1.4.0

### Minor Changes

- a289002: Migrate Data Navigator to modular platform monorepo with portable capability packages and hardened LAN collaboration security.

### Patch Changes

- Updated dependencies [a289002]
  - @dn/data-engine@0.1.0
  - @dn/desktop@0.1.0
  - @dn/collaboration@0.1.0
  - @dn/settings@0.1.0
  - @dn/visualization@0.1.0
  - @dn/ai-engine@0.1.0
  - @dn/ai-assistant@0.1.0
  - @dn/data-catalog@0.1.0
  - @dn/data-import@0.1.0
  - @dn/electron-bridge@0.0.1
