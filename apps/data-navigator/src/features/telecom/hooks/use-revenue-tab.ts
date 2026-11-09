"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  detectAvailableColumns,
  fetchSpecChannelStats,
  type SpecChRow,
} from "@/features/telecom/lib/queries";
import { REVENUE_KPI_SLICES } from "@/features/telecom/lib/report-engine";
import { revenueGroupRows } from "@/features/telecom/lib/revenue-presentation";
import {
  buildRevenueViewModel,
  buildRevenueWaterfall,
  type RevenueChannelRowOutput,
  type RevenueInputRow,
} from "@/features/telecom/lib/revenue-view-model";
import type { CanalSummary, ColumnMapping } from "@/features/telecom/types";

export type RevenueViewMode = "summary" | "waterfall" | "ledger";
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
  canals = [],
}: {
  tableName: string;
  mapping?: ColumnMapping;
  dateFrom?: string;
  dateTo?: string;
  canals?: CanalSummary[];
}) {
  const [rows, setRows] = useState<RevenueInputRow[]>([]);
  const [families, setFamilies] = useState<RevenueFamilyTotal[]>([]);
  const [loading, setLoading] = useState(Boolean(tableName));
  const [refreshing, setRefreshing] = useState(false);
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
    if (!tableName) {
      setRows([]);
      setFamilies([]);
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
      const result = await fetchSpecChannelStats(
        tableName,
        REVENUE_KPI_SLICES,
        dateFrom,
        dateTo,
        mapping,
        cols,
      );
      if (result.error) {
        // Keep the last good rows on screen; the freshness stamp tells the user
        // how old they are while the inline error offers a retry.
        setError(result.error);
        return;
      }
      const aligned = alignRevenueSlices(result.rows);
      setRows(aligned.channels);
      setFamilies(aligned.families);
      setLastLoadedAt(new Date());
    } catch (err) {
      // Keep the last good rows on screen; the freshness stamp tells the user
      // how old they are while the inline error offers a retry.
      setError(err instanceof Error ? err.message : "Échec du chargement des canaux");
    } finally {
      loadedOnceRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [tableName, dateFrom, dateTo, mapping, resolveColumns]);

  useEffect(() => {
    void load();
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

  const revenueGroupsData = useMemo(() => {
    if (!canals || canals.length === 0) return [];
    return revenueGroupRows(canals);
  }, [canals]);

  const exportCsv = useCallback(
    (override?: readonly RevenueChannelRowOutput[]) => {
      downloadRevenueCsv(override ?? visibleRows);
    },
    [visibleRows],
  );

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
    families,
    revenueGroupsData,
    typeFilter,
    setTypeFilter,
    search,
    setSearch,
    sort,
    toggleSort,
    reload: load,
    exportCsv,
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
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
      .map(csvCell)
      .join(";"),
  );
  // BOM + ";" so French-locale Excel opens the file with correct columns and accents.
  const blob = new Blob([`\uFEFF${[header.join(";"), ...lines].join("\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `rapport_revenu_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface RevenueFamilyTotal {
  label: string;
  revenue: number;
  excluded: number;
}

export function alignRevenueSlices(rows: readonly SpecChRow[]): {
  channels: RevenueInputRow[];
  families: RevenueFamilyTotal[];
} {
  const zipped = rows.length === REVENUE_KPI_SLICES.length;
  const byName = new Map<string, RevenueInputRow>();
  const byFamily = new Map<string, RevenueFamilyTotal>();

  const items = zipped
    ? REVENUE_KPI_SLICES.map((slice, index) => ({
        name: slice.name,
        family: slice.family,
        isRevenue: slice.isRevenue,
        count: rows[index]?.nombre ?? 0,
        amount: rows[index]?.montant ?? 0,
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

    if (!item.family || item.amount <= 0) continue;
    const family = byFamily.get(item.family) ?? { label: item.family, revenue: 0, excluded: 0 };
    if (item.isRevenue) family.revenue += item.amount;
    else family.excluded += item.amount;
    byFamily.set(item.family, family);
  }

  return { channels: [...byName.values()], families: [...byFamily.values()] };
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
      family !== "Bill Payment" && family !== "Credit Transfer" && family !== "Voucher For Payment",
  );
  return recharge && families.length > 0 ? "Recharge" : "Plusieurs lignes";
}
