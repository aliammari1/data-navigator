"use client";

import type { SortingState, VisibilityState } from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rawDataGridDisplayCols } from "@/features/telecom/lib/raw-data-view-model";
import type * as Types from "@/features/telecom/types";

export const DATA_GRID_WINDOW_SIZE = 500;
export const DATA_GRID_ROW_HEIGHT = 34;

export function useDataGrid({
  m,
  filters,
  statusMapping,
  fetchFiltered,
  fetchFilteredCount,
  fetchFilteredPage,
}: {
  m: Types.ColumnMapping;
  filters: Types.FilterState;
  statusMapping: Types.StatusMapping[];
  fetchFiltered: (
    m: Types.ColumnMapping,
    f: Types.FilterState,
    sm: Types.StatusMapping[],
    limit: number,
    offset: number,
    sortCol: string,
    sortDir: Types.SortDir,
  ) => Promise<{ rows: Types.RawRow[]; total: number }>;
  fetchFilteredCount?: (
    m: Types.ColumnMapping,
    f: Types.FilterState,
    sm: Types.StatusMapping[],
  ) => Promise<number>;
  fetchFilteredPage?: (
    m: Types.ColumnMapping,
    f: Types.FilterState,
    sm: Types.StatusMapping[],
    limit: number,
    offset: number,
    sortCol: string,
    sortDir: Types.SortDir,
  ) => Promise<Types.RawRow[]>;
}) {
  const [rows, setRows] = useState<Types.RawRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fetchingMore, setFetchingMore] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [visDropOpen, setVisDropOpen] = useState(false);
  const visDropRef = useRef<HTMLDivElement>(null);
  const parentRef = useRef<HTMLDivElement>(null);

  const sortCol = sorting[0]?.id ?? "";
  const sortDir: Types.SortDir = sorting[0]?.desc ? "desc" : "asc";
  const hasSplitFetchers = Boolean(fetchFilteredCount && fetchFilteredPage);

  useEffect(() => {
    if (!hasSplitFetchers || !fetchFilteredCount) return;
    let cancelled = false;
    fetchFilteredCount(m, filters, statusMapping)
      .then((t) => {
        if (!cancelled) setTotal(t);
      })
      .catch((err) => {
        console.error("[DataGrid] count failed:", err);
        if (!cancelled) setTotal(0);
      });
    return () => {
      cancelled = true;
    };
  }, [m, filters, statusMapping, hasSplitFetchers, fetchFilteredCount]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    parentRef.current?.scrollTo({ top: 0 });

    const load = async () => {
      if (hasSplitFetchers && fetchFilteredPage) {
        const r = await fetchFilteredPage(
          m,
          filters,
          statusMapping,
          DATA_GRID_WINDOW_SIZE,
          0,
          sortCol,
          sortDir,
        );
        if (cancelled) return;
        setRows(r);
        setLoadedCount(r.length);
      } else {
        const { rows: r, total: t } = await fetchFiltered(
          m,
          filters,
          statusMapping,
          DATA_GRID_WINDOW_SIZE,
          0,
          sortCol,
          sortDir,
        );
        if (cancelled) return;
        setRows(r);
        setTotal(t);
        setLoadedCount(r.length);
      }
    };

    load()
      .catch((err) => {
        console.error("[DataGrid] Failed to fetch data:", err);
        if (!cancelled) {
          setRows([]);
          setTotal(0);
          setLoadedCount(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    m,
    filters,
    statusMapping,
    sortCol,
    sortDir,
    hasSplitFetchers,
    fetchFiltered,
    fetchFilteredPage,
  ]);

  const loadMore = useCallback(async () => {
    if (fetchingMore) return;
    if (rows.length >= total && total > 0) return;
    if (rows.length === 0) return;
    setFetchingMore(true);
    try {
      const offset = rows.length;
      let next: Types.RawRow[];
      if (hasSplitFetchers && fetchFilteredPage) {
        next = await fetchFilteredPage(
          m,
          filters,
          statusMapping,
          DATA_GRID_WINDOW_SIZE,
          offset,
          sortCol,
          sortDir,
        );
      } else {
        const res = await fetchFiltered(
          m,
          filters,
          statusMapping,
          DATA_GRID_WINDOW_SIZE,
          offset,
          sortCol,
          sortDir,
        );
        next = res.rows;
      }
      if (next.length > 0) {
        setRows((prev) => {
          const merged = [...prev, ...next];
          setLoadedCount(merged.length);
          return merged;
        });
      }
    } catch (err) {
      console.error("[DataGrid] loadMore failed:", err);
    } finally {
      setFetchingMore(false);
    }
  }, [
    fetchingMore,
    rows.length,
    total,
    hasSplitFetchers,
    fetchFilteredPage,
    fetchFiltered,
    m,
    filters,
    statusMapping,
    sortCol,
    sortDir,
  ]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (visDropRef.current && !visDropRef.current.contains(e.target as Node)) {
        setVisDropOpen(false);
      }
    }
    if (visDropOpen) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [visDropOpen]);

  const displayCols = useMemo(() => rawDataGridDisplayCols(m, rows), [rows, m]);

  return {
    rows,
    total,
    loadedCount,
    loading,
    fetchingMore,
    sorting,
    setSorting,
    columnVisibility,
    setColumnVisibility,
    visDropOpen,
    setVisDropOpen,
    visDropRef,
    parentRef,
    displayCols,
    loadMore,
  };
}
