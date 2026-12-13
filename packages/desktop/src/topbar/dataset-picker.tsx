"use client";

import { cn } from "@dn/ui/utils";
import { AlertCircle, Check, ChevronDown, Database, Table2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { useClickOutside } from "../shell/click-outside.js";
import { FORMAT_COLORS, fmtCompact } from "./format-helpers.js";

/** Dataset summary the picker renders. */
export interface DatasetPickerDataset {
  id: string;
  name: string;
  format: string;
  rowCount: number;
  tableName: string;
}

/** Host-owned state and actions for the active-dataset picker. */
export interface DatasetPickerProps {
  datasets: DatasetPickerDataset[];
  activeDatasetId: string | null;
  loadedTableNames: string[];
  /** Activates a dataset; the host also updates app context and activity. */
  onSelect(datasetId: string): void;
  onUpload(): void;
}

/** Active-dataset picker; click-outside is attached only while open. */
export function DatasetPicker({
  datasets,
  activeDatasetId,
  loadedTableNames,
  onSelect,
  onUpload,
}: DatasetPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useClickOutside(ref, () => setOpen(false), open);

  const activeDs = datasets.find((d) => d.id === activeDatasetId) ?? null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-accent hover:bg-accent/80 border border-border rounded-xl text-xs transition-colors max-w-44"
        title="Switch active dataset"
      >
        <Database className="w-3.5 h-3.5 text-blue-400 flex-none" />
        {activeDs ? (
          <>
            <span className="truncate text-foreground font-medium">{activeDs.name}</span>
            {!loadedTableNames.includes(activeDs.tableName) && (
              <AlertCircle
                className="w-3 h-3 text-amber-400 flex-none"
                aria-label="Not in session — re-upload to restore"
              />
            )}
          </>
        ) : (
          <span className="text-muted-foreground">No dataset</span>
        )}
        <ChevronDown className="w-3 h-3 text-muted-foreground flex-none ml-0.5" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 top-full mt-2 w-80 bg-popover border border-border rounded-2xl shadow-2xl z-50 overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
              <span className="text-xs font-semibold text-foreground">Switch Dataset</span>
              <span className="text-[10px] text-muted-foreground">{datasets.length} uploaded</span>
            </div>
            {datasets.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-8 px-4 text-center">
                <Database className="w-8 h-8 text-muted-foreground opacity-30" />
                <p className="text-xs text-muted-foreground">No datasets uploaded yet</p>
                <button
                  type="button"
                  onClick={() => {
                    onUpload();
                    setOpen(false);
                  }}
                  className="text-xs px-3 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
                >
                  Upload a file
                </button>
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto py-1">
                {datasets.map((ds) => {
                  const live = loadedTableNames.includes(ds.tableName);
                  const active = ds.id === activeDatasetId;
                  return (
                    <button
                      key={ds.id}
                      type="button"
                      onClick={() => {
                        onSelect(ds.id);
                        setOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-accent transition-colors",
                        active && "bg-blue-500/10",
                      )}
                    >
                      <div
                        className={cn(
                          "w-7 h-7 rounded-lg flex items-center justify-center flex-none",
                          active ? "bg-blue-500/20" : "bg-accent",
                        )}
                      >
                        <Table2
                          className={cn(
                            "w-3.5 h-3.5",
                            active ? "text-blue-400" : "text-muted-foreground",
                          )}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground truncate">
                            {ds.name}
                          </span>
                          <span
                            className={cn(
                              "text-[9px] px-1 py-0.5 rounded flex-none",
                              FORMAT_COLORS[ds.format] ?? "bg-accent text-muted-foreground",
                            )}
                          >
                            {ds.format}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] mt-0.5">
                          <span className="text-muted-foreground">
                            {fmtCompact(ds.rowCount)} rows
                          </span>
                          <span className={live ? "text-green-400" : "text-amber-400"}>
                            {live ? "● live" : "⊘ stale"}
                          </span>
                        </div>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 text-blue-400 flex-none" />}
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
