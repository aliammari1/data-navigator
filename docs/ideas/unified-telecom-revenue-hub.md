# Unified Telecom Revenue Hub

## Problem Statement
How Might We transform the isolated, heterogeneous "Revenu" tab into a unified Telecom Financial Hub that marries the current channel classification spec (Monetized Revenue vs Excluded Streams) with the broader Business Lines (Revenue Groups), while respecting the shared design tokens, container hierarchy, and runtime architecture of the platform?

## Recommended Direction
1. **Layout & Shell Harmonization**:
   - Integrate seamlessly into the report shell using standard `space-y-6` spacing, removing redundant standalone headers, duplicated CSV export, and ad-hoc container paddings.
   - Use standard typography (`text-lg font-semibold tracking-tight text-foreground`, subtitle `mt-1 text-sm leading-relaxed text-muted-foreground`).
2. **Tri-Modal View Switcher**:
   - **Vue Synthèse & Groupes** (Scorecard View): High-level financial KPIs (Net Monetized Revenue, Excluded Flow / Value Leakage, Monetization Rate, Average Ticket) paired with Revenue Group cards (`REVENUE_GROUPS`: Bill Payment, Recharge, Voucher For Payment, Credit Transfer, Voucher Convergent Management).
   - **Vue Cascade Monétaire** (Waterfall View): Dynamic breakdown charting Gross Ingested Volume down to Net Monetized Revenue by peeling back Internal/Maintenance flows (USSD 170), Customer Service compensations (Callcenter), and promotional/Data bonuses.
   - **Vue Grand Livre & Audit** (Master-Detail View): High-density, sortable, filterable channel table with an interactive inspection drawer detailing DuckDB SQL criteria and channel classification justifications.

## Key Assumptions to Validate
- [x] DuckDB `fetchSpecChannelStats` returns all Sabba channels with volume and amount.
- [x] Global runtime `canals` data is available to populate `REVENUE_GROUPS`.
- [x] Component performance remains smooth with client-side reactive filtering and view transitions.

## MVP Scope
- Standardized `RevenueTab` component matching `OverviewTab` and `CanalTab` conventions.
- Perspective switch: `Scorecard`, `Waterfall`, and `Ledger`.
- Financial KPI cards using standard Card and Badge components.
- Interactive Waterfall / Breakdown component.
- Master-detail drawer showing SQL condition and justification for each channel.
- Conformance with existing Vitest test suites.

## Not Doing (and Why)
- Editing or modifying DuckDB classification rules live in the UI (rules are strictly codified per the channel classification spec).
- Adding heavyweight external chart dependencies (rely on Tailwind, existing ECharts, and native SVG/CSS bars).
- Modifying orthogonal report tabs (scope is strictly the Revenue experience).

## Open Questions
- In future iterations, integrate multi-period comparison into the waterfall view to analyze margin shift across dates.
