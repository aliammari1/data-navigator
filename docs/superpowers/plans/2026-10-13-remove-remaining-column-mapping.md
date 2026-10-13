# Remove Remaining Column Mapping Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate manual `ColumnMapping` parameter threading across telecom queries and React components, replacing the manual parameter drilling with automated schema resolution and direct, standard DuckDB column expressions.

**Architecture:** Telecom queries will make `m: ColumnMapping` optional, automatically falling back to standard column names and auto-inferred columns without requiring callers to supply a mapping. React components and pages will stop prop-drilling `m`, and obsolete mapping artifacts (`ColumnMapper` story, collaborative CRDT sync for mapping) will be decommissioned.

**Tech Stack:** TypeScript, Next.js 15, DuckDB WASM, Zustand, Vitest.

**Spec:** System design agreement: remove the over-engineered column mapping layer, eliminate manual configuration, and make query functions and UI components self-sufficient with standard telecom columns.

## Global Constraints

- Preserve full backward compatibility for any existing tests calling queries with `DEFAULT_MAPPING` or custom overrides.
- Maintain 100% test pass rate across all telecom test suites (`tests/features/telecom/*`).
- Do not introduce breaking schema changes to exported reports (Excel, PDF, DOCX, PPTX).

## Review Focus

1. Query functions called without `m` argument must execute valid DuckDB SQL without undefined column errors.
2. Components rendered without `m` prop must correctly display KPIs and data tables.
3. Edge case: files missing optional columns (`CUSTOMER_MSISDN`, `PROCESSING_TIME_MS`) must continue falling back gracefully without query failure.
4. Yjs collaborative session must cleanly omit `sharedMapping` without breaking filter or tab synchronization.
5. All 1,140+ telecom unit and integration tests must pass.

---

### Task 1: Make `m?: ColumnMapping` Optional in Core Query Functions

Make `m` optional in `fetchKPI`, `fetchRawCanalSummaries`, `fetchHourly`, `fetchStatusBreakdown`, `fetchOperators`, and related query builders in `src/features/telecom/lib/queries.ts` so callers can omit `m`.

**Files:**
- Modify: `src/features/telecom/lib/queries.ts`
- Test: `tests/features/telecom/lib/queries.test.ts`
- Test: `tests/features/telecom/store-mapping.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_MAPPING` from `@/features/telecom/store`
- Produces: `fetchKPI(tableName: string, m?: ColumnMapping, sm?: StatusMapping[]): Promise<KPISummary | null>`, `fetchHourly(tableName: string, m?: ColumnMapping, ...)`

- [ ] **Step 1: Write test verifying queries work when `m` is omitted**

In `tests/features/telecom/store-mapping.test.ts`, add:
```typescript
it("allows fetchKPI to be called without mapping argument", async () => {
  // Test that fetchKPI signature accepts optional m
  const fn: (table: string, m?: ColumnMapping) => Promise<unknown> = fetchKPI;
  expect(fn).toBeDefined();
});
```

- [ ] **Step 2: Run test to verify TypeScript/vitest behavior**

Run: `pnpm test tests/features/telecom/store-mapping.test.ts`
Expected: PASS or compile error if optional `m` not yet permitted.

- [ ] **Step 3: Update `queries.ts` function signatures and fallback handling**

In `src/features/telecom/lib/queries.ts`, update:
```typescript
export async function fetchKPI(
  tableName: string,
  m: ColumnMapping = DEFAULT_MAPPING,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): Promise<KPISummary | null>
```
and provide `= DEFAULT_MAPPING` as default for `fetchRawCanalSummaries`, `fetchHourly`, `fetchStatusBreakdown`, `fetchOperators`, `fetchRegions`, `fetchCanalHourlyMatrix`, `fetchDailyTrend`, `fetchCustomerProfile`, and `fetchFiltered`.

- [ ] **Step 4: Run all queries tests**

Run: `pnpm test tests/features/telecom/lib/queries.test.ts`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add src/features/telecom/lib/queries.ts tests/features/telecom/store-mapping.test.ts
git commit -m "refactor(telecom): make ColumnMapping parameter optional in queries"
```

---

### Task 2: Make `m?: ColumnMapping` Optional in Period & Replay Queries

Make `m` optional with `= DEFAULT_MAPPING` default in `src/features/telecom/lib/period-queries.ts` and `src/features/telecom/lib/replay-day.ts`.

**Files:**
- Modify: `src/features/telecom/lib/period-queries.ts`
- Modify: `src/features/telecom/lib/replay-day.ts`
- Test: `tests/features/telecom/lib/period-queries.test.ts`
- Test: `tests/features/telecom/lib/replay-day.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_MAPPING` from `@/features/telecom/store`
- Produces: `fetchPeriodKPI(table: string, m?: ColumnMapping, dateFrom?: string)`, `fetchReplayDay(table: string, m?: ColumnMapping, ...)`

- [ ] **Step 1: Write test verifying period queries accept omitted mapping**

In `tests/features/telecom/lib/period-queries.test.ts`, add test verifying default mapping fallback when `m` is omitted.

- [ ] **Step 2: Update signatures in `period-queries.ts` and `replay-day.ts`**

Change signatures to accept `m: ColumnMapping = DEFAULT_MAPPING`.

- [ ] **Step 3: Run period and replay query tests**

Run: `pnpm test tests/features/telecom/lib/period-queries.test.ts tests/features/telecom/lib/replay-day.test.ts`
Expected: PASS

- [ ] **Step 4: Commit changes**

```bash
git add src/features/telecom/lib/period-queries.ts src/features/telecom/lib/replay-day.ts
git commit -m "refactor(telecom): make ColumnMapping parameter optional in period queries"
```

---

### Task 3: Remove `m` Prop-Drilling from Dashboard Pages & Overview Components

Make `m` optional in `OverviewTab`, `OverviewScorecard`, and `OverviewFlow`, and remove redundant prop passing in `src/app/dashboard/telecom-report/overview/page.tsx` and desktop screens.

**Files:**
- Modify: `src/features/telecom/components/overview-tab.tsx`
- Modify: `src/features/telecom/components/overview-scorecard.tsx`
- Modify: `src/features/telecom/components/overview-flow.tsx`
- Modify: `src/app/dashboard/telecom-report/overview/page.tsx`
- Test: `tests/features/telecom/overview-wiring.test.ts`

**Interfaces:**
- Consumes: `useTelecomReportRuntime`
- Produces: Simplified `OverviewTab` props where `m?: ColumnMapping` is optional.

- [ ] **Step 1: Update `OverviewTabProps` in `overview-tab.tsx`**

Make `m?: Types.ColumnMapping` optional in `OverviewTabProps`, defaulting to `DEFAULT_MAPPING` internally if needed.

- [ ] **Step 2: Make `m?: Types.ColumnMapping` optional in `OverviewScorecard` and `OverviewFlow`**

Default `m = DEFAULT_MAPPING` in both components.

- [ ] **Step 3: Simplify `src/app/dashboard/telecom-report/overview/page.tsx`**

Remove `m={report.mapping}` from `<OverviewTab ... />` and clean up `fetchDailyTrend` call:
```tsx
export default function OverviewPage() {
  const report = useTelecomReportRuntime();

  return (
    <OverviewTab
      kpi={report.overviewKpi}
      canals={report.overviewCanals}
      hourly={report.overviewHourly}
      statusData={report.overviewStatusData}
      selectedKpis={report.selectedKpis}
      toggleKpi={report.toggleKpi}
      selectedOverviewSections={report.selectedOverviewSections}
      toggleOverviewSection={report.toggleOverviewSection}
      fetchDailyTrend={
        report.sharedOverviewMode ? async () => [] : () => report.fetchDailyTrend()
      }
    />
  );
}
```

- [ ] **Step 4: Run overview wiring test**

Run: `pnpm test tests/features/telecom/overview-wiring.test.ts`
Expected: PASS

- [ ] **Step 5: Commit changes**

```bash
git add src/features/telecom/components/overview-tab.tsx src/features/telecom/components/overview-scorecard.tsx src/features/telecom/components/overview-flow.tsx src/app/dashboard/telecom-report/overview/page.tsx
git commit -m "refactor(telecom): remove m prop drilling from Overview tab and pages"
```

---

### Task 4: Remove `m` Prop-Drilling from Analysis, Canal, Raw Data & Studio Tabs

Make `m` optional in `AnalysisTab`, `CanalTab`, `RawDataTab`, and `PeriodStudioTab`, removing prop drilling from their respective dashboard pages.

**Files:**
- Modify: `src/features/telecom/components/analysis-tab.tsx`
- Modify: `src/features/telecom/components/canal-tab.tsx`
- Modify: `src/features/telecom/components/raw-data-tab.tsx`
- Modify: `src/features/telecom/components/period-studio-tab.tsx`
- Modify: `src/app/dashboard/telecom-report/analysis/page.tsx`
- Modify: `src/app/dashboard/telecom-report/canal/page.tsx`
- Modify: `src/app/dashboard/telecom-report/raw/page.tsx`
- Modify: `src/app/dashboard/telecom-report/period/page.tsx`
- Test: `tests/features/telecom/analysis-tab.test.tsx`

**Interfaces:**
- Consumes: `useTelecomReportRuntime`
- Produces: Cleaner tabs without required `m` props.

- [ ] **Step 1: Make `m?: ColumnMapping` optional in tab components**

Update `AnalysisTab`, `CanalTab`, `RawDataTab`, `PeriodStudioTab` prop definitions to have optional `m?: ColumnMapping = DEFAULT_MAPPING`.

- [ ] **Step 2: Update tab pages under `src/app/dashboard/telecom-report/*/page.tsx`**

Remove unnecessary `m={report.mapping}` props when passing callbacks or rendering tabs.

- [ ] **Step 3: Run analysis tab test**

Run: `pnpm test tests/features/telecom/analysis-tab.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit changes**

```bash
git add src/features/telecom/components/ src/app/dashboard/telecom-report/
git commit -m "refactor(telecom): make mapping optional across remaining telecom tabs"
```

---

### Task 5: Clean Up Yjs Collaborative CRDT Sync for Mapping & Decommission Obsolete Mapper

Remove `yMapping` CRDT observer from `useTelecomUI` (mappings are derived from datasets, not collaboratively typed cursor states) and remove obsolete `column-mapper.stories.tsx`.

**Files:**
- Modify: `src/features/telecom/hooks/use-telecom-ui.ts`
- Modify: `src/platform/collab/collab.ts`
- Delete or clean: `src/stories/features/telecom/components/column-mapper.stories.tsx`
- Test: `tests/features/telecom/hooks/use-telecom-ui.test.ts`
- Test: `tests/features/telecom/hooks/use-telecom-ui.hooks.test.tsx`

**Interfaces:**
- Consumes: `useTelecomUI`
- Produces: Lean UI hook without unneeded Yjs mapping sync.

- [ ] **Step 1: Remove `yMapping` synchronization effect from `use-telecom-ui.ts`**

Keep filter synchronization in `useTelecomUI`, but remove `yMapping.observe` and `yMapping.unobserve` block.

- [ ] **Step 2: Remove or deprecate `column-mapper.stories.tsx`**

Delete or stub `column-mapper.stories.tsx` so storybook doesn't reference obsolete mapper.

- [ ] **Step 3: Run UI hook tests**

Run: `pnpm test tests/features/telecom/hooks/use-telecom-ui.test.ts tests/features/telecom/hooks/use-telecom-ui.hooks.test.tsx`
Expected: PASS

- [ ] **Step 4: Commit changes**

```bash
git add src/features/telecom/hooks/use-telecom-ui.ts src/platform/collab/collab.ts src/stories/features/telecom/components/
git commit -m "refactor(telecom): clean up collaborative CRDT sync for mapping"
```

---

### Task 6: Full Verification & Integration Test Suite

Run the full test suite across the whole repository to verify that all 1,140+ telecom tests and application-wide tests pass with zero regressions.

**Files:**
- Test: `tests/features/telecom/`
- Test: `tests/core/`

- [ ] **Step 1: Run complete telecom test suite**

Run: `pnpm test tests/features/telecom`
Expected: All 40+ test files pass.

- [ ] **Step 2: Run type check**

Run: `pnpm run check:types` (or `tsc --noEmit`)
Expected: Zero type errors.

- [ ] **Step 3: Final commit and summary**

```bash
git commit -m "chore(telecom): complete removal of remaining column mapping layer"
```
