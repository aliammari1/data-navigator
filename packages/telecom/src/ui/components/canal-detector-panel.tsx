"use client";

import { Button } from "@dn/ui/button";
import { cn } from "@dn/ui/utils";
import { AlertTriangle, ChevronRight, Loader2, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { fmtAmount, fmtCompact, fmtN, fmtPct } from "../../domain/format";
import { describeChannelCriteria, SPEC_CHANNEL_SECTIONS } from "../../domain/spec-channel-sections";
import type * as Types from "../../domain/types";
import { type UseCanalDetectorOptions, useCanalDetector } from "../hooks/use-canal-detector";

export interface CanalDetectorPanelProps extends UseCanalDetectorOptions {
  /** Opens the channel rules editor pre-filled with an unmatched combination. */
  onCreateRule: (combo: Types.UnclassifiedCanalCombo) => void;
}

function comboLabel(combo: Types.UnclassifiedCanalCombo): string {
  return [
    `Marque ${combo.brandD || "∅"}`,
    combo.accountLayerId && `Couche ${combo.accountLayerId}`,
    combo.accountGroupId && `Groupe ${combo.accountGroupId}`,
    combo.accountMsisdn && `MSISDN ${combo.accountMsisdn}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Shows how the dataset is split across the channels of each spec section
 * (BRAND_D + ACCOUNT_LAYER_ID / ACCOUNT_GROUP_ID / ACCOUNT_MSISDN), and which
 * combinations match no channel at all.
 */
export function CanalDetectorPanel({ onCreateRule, ...options }: CanalDetectorPanelProps) {
  const { spec, counts, unknownCombos, unknownTotal, loading, error, refresh } =
    useCanalDetector(options);
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());
  const total = counts.total;
  const matchedPct = total > 0 ? ((total - unknownTotal) / total) * 100 : 0;

  const sections = SPEC_CHANNEL_SECTIONS.map((section) => {
    const channels = section.read(spec);
    const rows = counts.sections[section.id] ?? [];
    const sectionTotal = rows.reduce((sum, row) => sum + row.total, 0);
    const empty = rows.filter((row) => row.total === 0).length;
    return { section, channels, rows, sectionTotal, empty };
  });
  const emptyChannels = sections.reduce((sum, s) => sum + s.empty, 0);

  const toggle = (id: string) =>
    setOpenIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div className="flex items-baseline gap-1.5">
            <dd className="text-base font-semibold tabular-nums text-foreground">{fmtN(total)}</dd>
            <dt className="text-muted-foreground">transactions</dt>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dd
              className={cn(
                "text-base font-semibold tabular-nums",
                unknownTotal > 0 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
              )}
            >
              {fmtN(unknownTotal)}
            </dd>
            <dt className="text-muted-foreground">sans canal</dt>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dd className="text-base font-semibold tabular-nums text-muted-foreground">
              {emptyChannels}
            </dd>
            <dt className="text-muted-foreground">canaux sans transaction</dt>
          </div>
        </dl>
        <div className="flex min-w-40 flex-1 items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${matchedPct}%` }}
            />
          </div>
          <span className="flex-none text-xs tabular-nums text-muted-foreground">
            {fmtPct(matchedPct)} classé
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refresh}
          disabled={loading}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw className={cn("size-3.5", loading && "animate-spin")} /> Actualiser
        </Button>
      </div>

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Chaque canal est identifié comme dans la spécification :{" "}
        <code className="font-mono text-foreground">BRAND_D</code> puis, selon le canal,{" "}
        <code className="font-mono text-foreground">ACCOUNT_LAYER_ID</code>,{" "}
        <code className="font-mono text-foreground">ACCOUNT_GROUP_ID</code> ou{" "}
        <code className="font-mono text-foreground">ACCOUNT_MSISDN</code>. Une transaction peut
        appartenir à plusieurs sections (ex. génération puis rechargement).
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      )}

      {unknownCombos.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-amber-500/30 bg-amber-500/5">
          <div className="flex items-center gap-2.5 px-4 py-2.5">
            <AlertTriangle className="size-4 flex-none text-amber-600 dark:text-amber-400" />
            <p className="text-sm font-medium text-foreground">Combinaisons sans canal</p>
            <p className="ml-auto text-xs text-muted-foreground">
              Cliquez pour créer le canal dans la spécification
            </p>
          </div>
          <div className="max-h-64 divide-y divide-amber-500/20 overflow-y-auto border-t border-amber-500/20">
            {unknownCombos.map((combo) => (
              <button
                key={`${combo.brandD}|${combo.accountLayerId}|${combo.accountGroupId}|${combo.accountMsisdn}`}
                type="button"
                onClick={() => onCreateRule(combo)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-amber-500/10"
              >
                <code className="min-w-0 break-words font-mono text-xs text-foreground">
                  {comboLabel(combo)}
                </code>
                <span className="flex flex-none items-center gap-2 text-xs text-muted-foreground">
                  <span className="tabular-nums">{fmtN(combo.total)} tx</span>
                  <Plus className="size-3.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {loading && total === 0 ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Analyse des canaux…
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {sections.map(({ section, channels, rows, sectionTotal, empty }) => {
            const open = openIds.has(section.id);
            const max = Math.max(1, ...rows.map((row) => row.total));
            return (
              <div key={section.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggle(section.id)}
                  className="grid w-full grid-cols-[auto_3.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
                >
                  <ChevronRight
                    className={cn(
                      "size-4 text-muted-foreground transition-transform",
                      open && "rotate-90",
                    )}
                  />
                  <span className="font-mono text-xs text-muted-foreground">§{section.number}</span>
                  <span className="min-w-0 truncate text-sm">
                    <span className="text-muted-foreground">{section.chapter} — </span>
                    <span className="font-medium text-foreground">{section.title}</span>
                  </span>
                  <span className="flex items-center gap-3 text-xs tabular-nums">
                    {empty > 0 && (
                      <span className="text-amber-700 dark:text-amber-300">
                        {empty}/{channels.length} vide{empty > 1 ? "s" : ""}
                      </span>
                    )}
                    <span className="font-medium text-foreground">{fmtN(sectionTotal)}</span>
                  </span>
                </button>
                {open && (
                  <div className="space-y-0.5 px-4 pb-3 pl-11">
                    {channels.map((channel, i) => {
                      const row = rows[i];
                      const n = row?.total ?? 0;
                      const successPct = n > 0 ? ((row?.success ?? 0) / n) * 100 : 0;
                      return (
                        <div
                          key={`${section.id}-${channel.name}-${i}`}
                          className={cn(
                            "grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_4.5rem] items-center gap-x-4 gap-y-1 rounded-md px-2 py-1.5 text-xs hover:bg-muted/40 md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,8rem)_4.5rem_4rem_6rem]",
                            n === 0 && "text-muted-foreground",
                          )}
                        >
                          <span
                            className="truncate font-medium text-foreground"
                            title={channel.name}
                          >
                            {channel.name}
                          </span>
                          <span
                            className="truncate font-mono text-muted-foreground"
                            title={describeChannelCriteria(channel)}
                          >
                            {describeChannelCriteria(channel)}
                          </span>
                          <span className="hidden h-1 overflow-hidden rounded-full bg-muted md:block">
                            <span
                              className="block h-full rounded-full bg-primary"
                              style={{ width: `${(n / max) * 100}%` }}
                            />
                          </span>
                          <span
                            className={cn(
                              "text-right tabular-nums",
                              n === 0 ? "text-amber-700 dark:text-amber-300" : "text-foreground",
                            )}
                          >
                            {n === 0 ? "aucune" : fmtCompact(n)}
                          </span>
                          <span className="hidden text-right tabular-nums text-muted-foreground md:block">
                            {n > 0 ? fmtPct(successPct) : "—"}
                          </span>
                          <span className="hidden text-right tabular-nums text-muted-foreground md:block">
                            {n > 0 ? fmtAmount(row?.amount ?? 0) : "—"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
