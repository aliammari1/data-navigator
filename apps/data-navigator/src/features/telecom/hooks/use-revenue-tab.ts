"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RevenueSankeyDataset } from "@/features/telecom/lib/chart-options";
import {
  detectAvailableColumns,
  fetchSpecChannelStats,
  fetchStatusAmounts,
  type SpecChRow,
} from "@/features/telecom/lib/queries";
import { REVENUE_KPI_SLICES } from "@/features/telecom/lib/report-engine";
import {
  buildRevenueFamilies,
  buildRevenueSankeyDataset,
  buildRevenueSpecCsvLines,
  buildRevenueViewModel,
  buildRevenueWaterfall,
  csvField,
  previousPeriodRange,
  type RevenueChannelRowOutput,
  type RevenueInputRow,
  type RevenueSliceRow,
} from "@/features/telecom/lib/revenue-view-model";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import type { ColumnMapping } from "@/features/telecom/types";

export type RevenueViewMode = "summary" | "ledger";
export type RevenueTypeFilter = "all" | "revenue" | "non-revenue";
export type RevenueSortField = "name" | "count" | "amount";

const DEFAULT_SORT_ASC: Record<RevenueSortField, boolean> = {
  name: true,
  count: false,
  amount: false,
};

/** Data + table state for the Revenu KPI screen (Type Recharge + catégories revenu). */
export function useRevenueTab({
  tableName,
  mapping,
  dateFrom = "",
  dateTo = "",
}: {
  tableName: string;
  mapping?: ColumnMapping;
  dateFrom?: string;
  dateTo?: string;
}) {
  const [rows, setRows] = useState<RevenueInputRow[]>([]);
  const [slices, setSlices] = useState<RevenueSliceRow[]>([]);
  const [loading, setLoading] = useState(Boolean(tableName));
  const [refreshing, setRefreshing] = useState(false);
  const [statusAmounts, setStatusAmounts] = useState<RevenueSankeyDataset["statusAmounts"]>(null);
  const [previousSankey, setPreviousSankey] = useState<RevenueSankeyDataset | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<RevenueViewMode>("summary");
  const [typeFilter, setTypeFilter] = useState<RevenueTypeFilter>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ field: RevenueSortField; asc: boolean }>({
    field: "amount",
    asc: false,
  });
  const loadedOnceRef = useRef(false);
  const requestIdRef = useRef(0);
  // Channel rules use ACCOUNT_LAYER_ID / ACCOUNT_GROUP_ID. Without the detected column set,
  // safeCondition blanks them to NULL and zeroes every layer/group canal (ATB, USSD 170, …).
  // Resolve columns once per table, the same way useCanalTab does.
  const columnCache = useRef<Map<string, Promise<Set<string> | undefined>>>(new Map());
  const resolveColumns = useCallback((table: string): Promise<Set<string> | undefined> => {
    if (!table) return Promise.resolve(undefined);
    const byTable = columnCache.current;
    let pending = byTable.get(table);
    if (!pending) {
      pending = detectAvailableColumns(table).then((cols) => {
        if (cols.length === 0) byTable.delete(table);
        return cols.length > 0 ? new Set(cols.map((c) => c.toUpperCase())) : undefined;
      });
      byTable.set(table, pending);
    }
    return pending;
  }, []);

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    if (!tableName) {
      setRows([]);
      setSlices([]);
      setError(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (loadedOnceRef.current) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const cols = await resolveColumns(tableName);
      if (reqId !== requestIdRef.current) return;
      const result = await fetchSpecChannelStats(
        tableName,
        REVENUE_KPI_SLICES,
        dateFrom,
        dateTo,
        mapping,
        cols,
      );
      if (reqId !== requestIdRef.current) return;
      if (result.error) {
        // Keep the last good rows on screen; the freshness stamp tells the user
        // how old they are while the inline error offers a retry.
        setError(result.error);
        return;
      }
      const aligned = alignRevenueSlices(result.rows);
      setRows(aligned.channels);
      setSlices(aligned.slices);
      setLastLoadedAt(new Date());

      // Chart enrichment is best-effort: load it after the screen is populated so a slow
      // previous-period scan cannot hold KPIs, the ledger and the chart in a loading state.
      void (async () => {
        const enriched = await loadSankeyEnrichment(tableName, dateFrom, dateTo, mapping, cols);
        if (reqId !== requestIdRef.current) return;
        setStatusAmounts(enriched.status);
        setPreviousSankey(enriched.previous);
      })();
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      // Keep the last good rows on screen; the freshness stamp tells the user
      // how old they are while the inline error offers a retry.
      setError(err instanceof Error ? err.message : "Échec du chargement des canaux");
    } finally {
      if (reqId === requestIdRef.current) {
        loadedOnceRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [tableName, dateFrom, dateTo, mapping, resolveColumns]);

  useEffect(() => {
    void load();
    return () => {
      requestIdRef.current += 1;
    };
  }, [load]);

  const viewModel = useMemo(() => buildRevenueViewModel(rows), [rows]);

  const counts = useMemo(() => {
    const revenue = viewModel.channelRows.filter((c) => c.isRevenue).length;
    return {
      all: viewModel.channelRows.length,
      revenue,
      "non-revenue": viewModel.channelRows.length - revenue,
    } satisfies Record<RevenueTypeFilter, number>;
  }, [viewModel.channelRows]);

  const visibleRows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const filtered = viewModel.channelRows.filter((c) => {
      if (typeFilter === "revenue" && !c.isRevenue) return false;
      if (typeFilter === "non-revenue" && c.isRevenue) return false;
      return !needle || c.name.toLowerCase().includes(needle);
    });
    const dir = sort.asc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sort.field === "name") return a.name.localeCompare(b.name, "fr") * dir;
      return (a[sort.field] - b[sort.field]) * dir;
    });
  }, [viewModel.channelRows, typeFilter, search, sort]);

  const toggleSort = useCallback((field: RevenueSortField) => {
    setSort((prev) =>
      prev.field === field ? { field, asc: !prev.asc } : { field, asc: DEFAULT_SORT_ASC[field] },
    );
  }, []);

  const waterfallData = useMemo(
    () => buildRevenueWaterfall(viewModel.kpis, viewModel.channelRows),
    [viewModel.kpis, viewModel.channelRows],
  );

  const familyGroups = useMemo(() => buildRevenueFamilies(slices), [slices]);

  const sankeyDataset = useMemo(
    () => buildRevenueSankeyDataset(viewModel.kpis, familyGroups, waterfallData, statusAmounts),
    [viewModel.kpis, familyGroups, waterfallData, statusAmounts],
  );

  const exportCsv = useCallback(
    (override?: readonly RevenueChannelRowOutput[]) => {
      downloadRevenueCsv(override ?? visibleRows);
    },
    [visibleRows],
  );

  const exportSpecCsv = useCallback(() => {
    downloadCsv(`rapport_revenu_detail_${new Date().toISOString().slice(0, 10)}.csv`, [
      ...buildRevenueSpecCsvLines(familyGroups),
    ]);
  }, [familyGroups]);

  return {
    loading,
    refreshing,
    lastLoadedAt,
    error,
    hasData: viewModel.kpis.totalCount > 0,
    viewModel,
    counts,
    visibleRows,
    viewMode,
    setViewMode,
    waterfallData,
    familyGroups,
    sankeyDataset,
    previousSankey,
    typeFilter,
    setTypeFilter,
    search,
    setSearch,
    sort,
    toggleSort,
    reload: load,
    exportCsv,
    exportSpecCsv,
  };
}

/** Best-effort chart reads, run off the main load path so they cannot delay the screen. */
async function loadSankeyEnrichment(
  tableName: string,
  dateFrom: string,
  dateTo: string,
  mapping: ColumnMapping | undefined,
  cols: Set<string> | undefined,
): Promise<{
  status: RevenueSankeyDataset["statusAmounts"];
  previous: RevenueSankeyDataset | null;
}> {
  const previousRange = previousPeriodRange(dateFrom, dateTo);
  try {
    const [status, previous] = await Promise.all([
      readStatusAmounts(tableName, dateFrom, dateTo, mapping),
      previousRange ? loadPreviousSankey(tableName, previousRange, mapping, cols) : null,
    ]);
    return { status, previous };
  } catch {
    return { status: null, previous: null };
  }
}

async function readStatusAmounts(
  tableName: string,
  dateFrom: string,
  dateTo: string,
  mapping?: ColumnMapping,
): Promise<RevenueSankeyDataset["statusAmounts"]> {
  try {
    return (await fetchStatusAmounts(tableName, dateFrom, dateTo, mapping)) ?? null;
  } catch {
    return null;
  }
}

/** The flow-chart dataset of the period before the selected one, or null when it can't be read. */
async function loadPreviousSankey(
  tableName: string,
  range: { dateFrom: string; dateTo: string },
  mapping: ColumnMapping | undefined,
  cols: Set<string> | undefined,
): Promise<RevenueSankeyDataset | null> {
  try {
    const [stats, status] = await Promise.all([
      fetchSpecChannelStats(
        tableName,
        REVENUE_KPI_SLICES,
        range.dateFrom,
        range.dateTo,
        mapping,
        cols,
      ),
      readStatusAmounts(tableName, range.dateFrom, range.dateTo, mapping),
    ]);
    if (stats.error) return null;
    const aligned = alignRevenueSlices(stats.rows);
    const previous = buildRevenueViewModel(aligned.channels);
    return buildRevenueSankeyDataset(
      previous.kpis,
      buildRevenueFamilies(aligned.slices),
      buildRevenueWaterfall(previous.kpis, previous.channelRows),
      status,
    );
  } catch {
    return null;
  }
}

function downloadRevenueCsv(rows: readonly RevenueChannelRowOutput[]) {
  const header = [
    "Canal",
    "Type",
    "Transactions",
    "Montant (TND)",
    "Part du revenu (%)",
    "Part du total (%)",
  ];
  const lines = rows.map((r) =>
    [
      r.name,
      r.typeLabel,
      r.count,
      r.amount.toFixed(3),
      r.isRevenue ? r.shareOfRevenue.toFixed(2) : "",
      r.shareOfTotal.toFixed(2),
    ]
      .map(csvField)
      .join(";"),
  );
  downloadCsv(`rapport_revenu_${new Date().toISOString().slice(0, 10)}.csv`, [
    header.join(";"),
    ...lines,
  ]);
}

function downloadCsv(fileName: string, lines: readonly string[]) {
  // BOM + ";" so French-locale Excel opens the file with correct columns and accents.
  const blob = new Blob([`\uFEFF${lines.join("\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function alignRevenueSlices(rows: readonly SpecChRow[]): {
  channels: RevenueInputRow[];
  /** Per-slice rows in spec order; empty when the engine returned a partial result. */
  slices: RevenueSliceRow[];
} {
  const zipped = rows.length === REVENUE_KPI_SLICES.length;
  const byName = new Map<string, RevenueInputRow>();

  const items = zipped
    ? REVENUE_KPI_SLICES.map((slice, index) => ({
        name: slice.name,
        family: slice.family,
        isRevenue: slice.isRevenue,
        count: rows[index]?.nombre ?? 0,
        amount: rows[index]?.montant ?? 0,
        condition: slice.condition,
      }))
    : rows.map((row) => {
        const matches = REVENUE_KPI_SLICES.filter((slice) => slice.name === row.canal);
        const families = [...new Set(matches.map((slice) => slice.family))];
        return {
          name: row.canal,
          family: families.length === 1 ? families[0] : null,
          isRevenue: matches[0]?.isRevenue ?? true,
          count: row.nombre,
          amount: row.montant,
          condition: undefined,
        };
      });

  for (const item of items) {
    const current = byName.get(item.name) ?? {
      name: item.name,
      count: 0,
      amount: 0,
      revenueAmount: 0,
      nonRevenueAmount: 0,
      revenueCount: 0,
      nonRevenueCount: 0,
    };
    current.count += item.count;
    current.amount += item.amount;
    if (item.isRevenue) {
      current.revenueAmount = (current.revenueAmount ?? 0) + item.amount;
      current.revenueCount = (current.revenueCount ?? 0) + item.count;
    } else {
      current.nonRevenueAmount = (current.nonRevenueAmount ?? 0) + item.amount;
      current.nonRevenueCount = (current.nonRevenueCount ?? 0) + item.count;
    }
    byName.set(item.name, current);
  }

  const sliceRows: RevenueSliceRow[] = zipped
    ? items.flatMap((item) =>
        item.family
          ? [
              {
                family: item.family,
                name: item.name,
                isRevenue: item.isRevenue,
                count: item.count,
                amount: item.amount,
                condition: item.condition,
              },
            ]
          : [],
      )
    : [];

  return { channels: [...byName.values()], slices: sliceRows };
}

export function ledgerFamily(name: string): string {
  const families = [
    ...new Set(
      REVENUE_KPI_SLICES.filter((slice) => slice.name === name).map((slice) => slice.family),
    ),
  ];
  if (families.length === 1) return families[0];
  const recharge = families.every(
    (family) =>
      family !== SPEC_CATEGORY_LABELS.billPayment &&
      family !== SPEC_CATEGORY_LABELS.creditTransfer &&
      family !== SPEC_CATEGORY_LABELS.voucherForPayment,
  );
  return recharge && families.length > 0 ? SPEC_CATEGORY_LABELS.recharge : "Plusieurs lignes";
}
