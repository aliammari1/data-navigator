"use client";

/**
 * Blocking gate for unknown status codes on import.
 * Row list + per-row category combobox (portaled, fixed position — works above modal).
 */

import { AlertTriangle, Check, ChevronsUpDown, Search } from "lucide-react";
import { motion } from "motion/react";
import { createPortal } from "react-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useSemanticStatusCombobox } from "@/features/telecom/hooks/use-semantic-status-combobox";
import { useUnknownStatusDialog } from "@/features/telecom/hooks/use-unknown-status-dialog";
import {
  SEMANTIC_STATUS_HINTS,
  STATUS_PRESENTATION,
} from "@/features/telecom/lib/telecom-presentation";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export interface UnknownStatusDialogProps {
  pending: Types.StatusMapping[];
  rawStatuses: Types.RawStatusRow[];
  onConfirm: (confirmed: Types.StatusMapping[]) => void;
}

function SemanticCategoryCombobox({
  value,
  onChange,
  open,
  onOpenChange,
  code,
}: {
  value: Types.StatusSemantic | "";
  onChange: (v: Types.StatusSemantic) => void;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  code: string;
}) {
  const isUnassigned = value === "";
  const presentation = isUnassigned ? null : STATUS_PRESENTATION[value];

  const {
    anchorRef,
    panelRef,
    searchRef,
    search,
    setSearch,
    panelStyle,
    openUpward,
    filtered,
    pick,
  } = useSemanticStatusCombobox(open, onOpenChange, onChange);

  const panel =
    open && typeof document !== "undefined"
      ? createPortal(
          <motion.div
            ref={panelRef}
            role="listbox"
            aria-label={`Catégories pour ${code}`}
            initial={{ opacity: 0, y: openUpward ? 6 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            style={panelStyle}
            className="overflow-hidden rounded-xl border border-border/90 bg-popover/98 text-popover-foreground shadow-2xl ring-1 ring-foreground/10 backdrop-blur-md"
          >
            <div className="border-b border-border/80 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  ref={searchRef}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Filtrer une catégorie…"
                  className="h-8 w-full rounded-lg border border-border/70 bg-muted/40 pr-2 pl-8 text-xs outline-none placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
            <ul className="max-h-56 space-y-0.5 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <li className="px-2 py-3 text-center text-xs text-muted-foreground">
                  Aucune catégorie pour « {search} »
                </li>
              ) : (
                filtered.map((opt) => {
                  const selected = value === opt.value;
                  return (
                    <li key={opt.value}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => pick(opt.value)}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                          selected ? "bg-accent text-accent-foreground" : "hover:bg-muted/70",
                        )}
                      >
                        <span
                          className="mt-1 size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: opt.color }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="text-xs font-semibold">{opt.label}</span>
                            {selected ? (
                              <Check className="size-3.5 text-primary" strokeWidth={2.5} />
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                            {SEMANTIC_STATUS_HINTS[opt.value]}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </motion.div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={
          isUnassigned
            ? `Choisir la catégorie pour ${code}`
            : `Catégorie ${presentation?.label} pour ${code}`
        }
        onClick={() => onOpenChange(!open)}
        className={cn(
          "flex h-10 w-full min-w-[220px] items-center justify-between gap-2 rounded-lg border px-3 text-left text-xs font-medium shadow-2xs transition-[border-color,box-shadow,background-color]",
          open && "border-primary/50 ring-2 ring-primary/20",
          isUnassigned
            ? "border-amber-400/70 bg-amber-50/90 text-amber-900 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-100"
            : "border-border bg-background text-foreground hover:bg-muted/30",
        )}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {presentation ? (
            <>
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: presentation.color }}
                aria-hidden
              />
              <Badge
                variant="outline"
                className={cn("truncate text-[11px]", presentation.badgeClass)}
              >
                {presentation.label}
              </Badge>
            </>
          ) : (
            <span className="truncate text-amber-800/90 dark:text-amber-200/90">
              Choisir une catégorie
            </span>
          )}
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground opacity-80" />
      </button>
      {panel}
    </>
  );
}

function StatusRow({
  code,
  count,
  percentage,
  semantic,
  index,
  comboboxOpen,
  onComboboxOpenChange,
  onPick,
}: {
  code: string;
  count: number;
  percentage: number;
  semantic: Types.StatusSemantic | "";
  index: number;
  comboboxOpen: boolean;
  onComboboxOpenChange: (open: boolean) => void;
  onPick: (v: Types.StatusSemantic) => void;
}) {
  const isUnassigned = semantic === "";
  const presentation = semantic ? STATUS_PRESENTATION[semantic] : null;

  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.28), duration: 0.22 }}
      className={cn(
        "grid grid-cols-1 items-center gap-3 rounded-xl border px-4 py-3 sm:grid-cols-[1fr_auto_240px]",
        isUnassigned
          ? "border-amber-400/50 bg-gradient-to-r from-amber-500/[0.06] to-transparent dark:border-amber-500/30 dark:from-amber-500/10"
          : "border-emerald-500/35 bg-card dark:border-emerald-500/25",
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {isUnassigned ? <AlertTriangle className="size-3.5 text-amber-500" aria-hidden /> : null}
          <code className="text-[13px] font-bold tracking-wide">{code}</code>
          {presentation ? (
            <Badge variant="outline" className={cn("text-[10px]", presentation.badgeClass)}>
              {presentation.label}
            </Badge>
          ) : null}
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <Progress value={Math.min(percentage, 100)} className="h-1 w-28" />
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {count.toLocaleString()} ({percentage.toFixed(1)} %)
          </span>
        </div>
      </div>

      <div className="hidden items-center justify-center sm:flex">
        {isUnassigned ? (
          <span className="size-2 rounded-full bg-amber-400" aria-hidden />
        ) : (
          <Check className="size-4 text-emerald-500" strokeWidth={2.5} aria-hidden />
        )}
      </div>

      <SemanticCategoryCombobox
        code={code}
        value={semantic}
        onChange={onPick}
        open={comboboxOpen}
        onOpenChange={onComboboxOpenChange}
      />
    </motion.li>
  );
}

export function UnknownStatusDialog({ pending, rawStatuses, onConfirm }: UnknownStatusDialogProps) {
  const {
    assignments,
    setAssignments,
    openComboboxFor,
    setOpenComboboxFor,
    statusView,
    handleConfirm,
  } = useUnknownStatusDialog(pending, rawStatuses, onConfirm);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unknown-status-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 30 }}
        className="flex w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        style={{ maxHeight: "min(680px, 90vh)" }}
      >
        <header className="shrink-0 border-b border-border bg-gradient-to-b from-amber-500/[0.07] to-transparent px-6 py-5 dark:from-amber-500/10">
          <div className="flex items-start gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-500/20">
              <AlertTriangle className="size-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h2 id="unknown-status-title" className="text-[17px] font-semibold">
                Nouveaux statuts détectés
              </h2>
              <p className="mt-1 text-[13px] text-muted-foreground">
                Ce fichier contient <strong className="text-foreground">{pending.length}</strong>{" "}
                code{pending.length > 1 ? "s" : ""} inconnu{pending.length > 1 ? "s" : ""}. Ouvrez
                le menu de chaque ligne pour choisir la catégorie.
              </p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Progress value={statusView.progress} className="h-2 flex-1" />
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
              {statusView.doneCount} / {statusView.rows.length}
            </span>
          </div>
        </header>

        <ul className="flex flex-1 flex-col gap-2 overflow-y-auto px-6 py-4">
          {statusView.rows.map(({ mapping: p, count, percentage }, index) => {
            return (
              <StatusRow
                key={p.rawCode}
                code={p.rawCode}
                count={count}
                percentage={percentage}
                semantic={assignments[p.rawCode] ?? ""}
                index={index}
                comboboxOpen={openComboboxFor === p.rawCode}
                onComboboxOpenChange={(open) => setOpenComboboxFor(open ? p.rawCode : null)}
                onPick={(v) => setAssignments((prev) => ({ ...prev, [p.rawCode]: v }))}
              />
            );
          })}
        </ul>

        <footer className="shrink-0 border-t border-border bg-muted/15 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-[12px]">
              {statusView.unassigned > 0 ? (
                <span className="font-medium text-amber-700 dark:text-amber-300">
                  {statusView.unassigned} code{statusView.unassigned > 1 ? "s" : ""} restant
                  {statusView.unassigned > 1 ? "s" : ""} à classifier
                </span>
              ) : (
                <span className="font-medium text-emerald-700 dark:text-emerald-300">
                  Tous les codes sont classifiés
                </span>
              )}
            </p>
            <Button
              type="button"
              disabled={!statusView.canConfirm}
              onClick={handleConfirm}
              className="h-10 gap-2 px-5 font-semibold"
            >
              {statusView.canConfirm && <Check className="size-4" strokeWidth={2.5} />}
              Confirmer et continuer
            </Button>
          </div>
        </footer>
      </motion.div>
    </motion.div>
  );
}
