"use client";

import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ChevronsUpDown, ChevronUp, Columns3 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { DATA_GRID_ROW_HEIGHT, useDataGrid } from "@/features/telecom/hooks/use-data-grid";
import { useDataGridColumns } from "@/features/telecom/hooks/use-data-grid-columns";
import { useDataGridInfiniteScroll } from "@/features/telecom/hooks/use-data-grid-infinite-scroll";
import { fmtN } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

const SKELETON_KEYS = ["sk0", "sk1", "sk2", "sk3", "sk4", "sk5", "sk6", "sk7"];

export function DataGrid({
  m,
  filters,
  statusMapping,
  onMsisdnClick,
  fetchFiltered,
  fetchFilteredCount,
  fetchFilteredPage,
}: {
  m: Types.ColumnMapping;
  filters: Types.FilterState;
  statusMapping: Types.StatusMapping[];
  onMsisdnClick?: (msisdn: string) => void;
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
  const {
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
  } = useDataGrid({
    m,
    filters,
    statusMapping,
    fetchFiltered,
    fetchFilteredCount,
    fetchFilteredPage,
  });

  const columns = useDataGridColumns({
    displayCols,
    m,
    statusMapping,
    onMsisdnClick,
  });

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    enableMultiSort: false,
  });

  const tableRows = table.getRowModel().rows;
  const allCols = table.getAllLeafColumns();

  const rowVirtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => DATA_GRID_ROW_HEIGHT,
    overscan: 12,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();

  useDataGridInfiniteScroll({ virtualItems, loadedCount, total, loadMore });

  const colCount = table.getVisibleLeafColumns().length || displayCols.length;

  return (
    <div className="space-y-3">
      {/* Controls row */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs text-muted-foreground">
          {fmtN(total)} lignes correspondant aux filtres
          {total > 0 && (
            <>
              {" · "}
              {fmtN(loadedCount)} chargées
            </>
          )}
        </span>

        <div className="flex items-center gap-2">
          {/* Column visibility toggle */}
          <div className="relative" ref={visDropRef}>
            <button
              type="button"
              onClick={() => setVisDropOpen((v) => !v)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1.5 text-xs border rounded-lg transition-colors",
                visDropOpen
                  ? "bg-primary/15 border-primary/30 text-primary"
                  : "bg-muted hover:bg-accent border-border text-muted-foreground",
              )}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Colonnes</span>
            </button>
            <AnimatePresence>
              {visDropOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="absolute right-0 top-full mt-1.5 z-30 bg-background border border-border rounded-xl shadow-xl p-3 min-w-52"
                >
                  <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2 px-1">
                    Visibilité des colonnes
                  </div>
                  <div className="space-y-0.5 max-h-64 overflow-y-auto">
                    {allCols.map((col) => (
                      <label
                        key={col.id}
                        className="flex items-center gap-2.5 px-1 py-1 rounded-lg cursor-pointer hover:bg-muted/60 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={col.getIsVisible()}
                          onChange={col.getToggleVisibilityHandler()}
                          className="w-3.5 h-3.5 rounded accent-[var(--primary)]"
                        />
                        <span className="text-xs text-foreground font-mono truncate">{col.id}</span>
                      </label>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {fetchingMore && (
            <span className="text-[10px] text-muted-foreground animate-pulse">Chargement…</span>
          )}
        </div>
      </div>

      {/* Skeleton loader */}
      {loading ? (
        <div className="space-y-1.5">
          <div className="h-9 rounded-t-xl bg-muted/70 animate-pulse" />
          {SKELETON_KEYS.map((id, i) => (
            <div
              key={id}
              className="h-8 rounded bg-muted animate-pulse"
              style={{ opacity: 1 - i * 0.1 }}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border overflow-hidden">
          {/* Sticky header */}
          <div className="overflow-x-auto">
            <div className="min-w-full">
              <table className="w-full text-xs table-fixed">
                <thead className="sticky top-0 z-10">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id} className="bg-muted/80 backdrop-blur border-b border-border">
                      {hg.headers.map((header) => {
                        const sorted = header.column.getIsSorted();
                        return (
                          <th
                            key={header.id}
                            aria-sort={
                              sorted === "asc"
                                ? "ascending"
                                : sorted === "desc"
                                  ? "descending"
                                  : "none"
                            }
                            className="px-3 py-2.5 text-left text-[10px] uppercase tracking-wide text-muted-foreground font-semibold whitespace-nowrap select-none group"
                          >
                            <button
                              type="button"
                              disabled={!header.column.getCanSort()}
                              onClick={header.column.getToggleSortingHandler()}
                              className="flex items-center gap-1 hover:text-foreground disabled:cursor-default"
                            >
                              {flexRender(header.column.columnDef.header, header.getContext())}
                              {sorted === "asc" ? (
                                <ChevronUp className="w-3 h-3 text-primary" />
                              ) : sorted === "desc" ? (
                                <ChevronDown className="w-3 h-3 text-primary" />
                              ) : (
                                <ChevronsUpDown className="w-3 h-3 opacity-0 group-hover:opacity-40 transition-opacity" />
                              )}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  ))}
                </thead>
              </table>
            </div>
          </div>

          {/* Virtualized body */}
          {rows.length === 0 ? (
            <div className="py-10 text-center text-muted-foreground text-sm">
              Aucun résultat correspondant aux filtres actuels.
            </div>
          ) : (
            <div ref={parentRef} className="overflow-auto h-[62vh]">
              <div
                style={{
                  height: rowVirtualizer.getTotalSize(),
                  position: "relative",
                  width: "100%",
                }}
              >
                {virtualItems.map((vItem) => {
                  const row = tableRows[vItem.index];
                  if (!row) return null;
                  return (
                    <div
                      key={row.id}
                      data-index={vItem.index}
                      ref={rowVirtualizer.measureElement}
                      style={{
                        position: "absolute",
                        top: 0,
                        left: 0,
                        width: "100%",
                        transform: `translateY(${vItem.start}px)`,
                      }}
                      className="flex border-b border-border hover:bg-muted/40 transition-colors"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <div
                          key={cell.id}
                          className="px-3 py-1.5 whitespace-nowrap truncate"
                          style={{ width: `${100 / colCount}%` }}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
