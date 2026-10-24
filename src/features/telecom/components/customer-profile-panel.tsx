"use client";

import { ChevronDown, Clock, Loader2, Users, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EChart } from "@/features/telecom/components/echart";
import { useCustomerProfile } from "@/features/telecom/hooks/use-customer-profile";
import { fmtN } from "@/features/telecom/lib/format";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

export function CustomerProfilePanel({
  msisdn,
  m,
  onClose,
  fetchCustomerProfile,
}: {
  msisdn: string;
  m: Types.ColumnMapping;
  onClose: () => void;
  fetchCustomerProfile: (
    m: Types.ColumnMapping,
    msisdn: string,
  ) => Promise<Types.CustomerProfileData | null>;
}) {
  const {
    profile,
    loading,
    txPage,
    setTxPage,
    txPageSize,
    txTotal,
    pageTx,
    cards,
    statusSegments,
    hourlyOption,
  } = useCustomerProfile(msisdn, m, fetchCustomerProfile);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[var(--z-drawer)] bg-black/60 backdrop-blur-sm flex items-start justify-end"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="w-full max-w-xl h-full bg-card border-l border-border overflow-y-auto flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border/60 sticky top-0 bg-card/95 backdrop-blur-sm z-10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/20 flex items-center justify-center flex-none">
                <Users className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
              </div>
              <div>
                <div className="text-sm font-bold text-foreground font-mono">{msisdn}</div>
                <div className="text-[10px] text-muted-foreground">Profil client</div>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fermer le profil client"
              onClick={onClose}
              className="size-7 rounded-lg"
            >
              <X className="size-4 text-muted-foreground" />
            </Button>
          </div>

          <div className="flex-1 p-5 space-y-5">
            {loading && (
              <div className="flex items-center gap-2 py-10 justify-center text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Chargement du profil…
              </div>
            )}

            {!loading && !profile && (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Aucune donnée trouvée pour ce numéro.
              </div>
            )}

            {!loading && profile && (
              <>
                {/* KPI chips */}
                <div className="grid grid-cols-2 gap-2">
                  {cards?.map((k) => (
                    <div key={k.label} className={cn("rounded-xl border p-3", k.bg)}>
                      <div className={cn("text-lg font-bold tabular-nums truncate", k.color)}>
                        {k.value}
                      </div>
                      <div className="text-[10px] text-muted-foreground">{k.label}</div>
                    </div>
                  ))}
                </div>

                {/* Identity + canal info */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-1">
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">
                      Canal favori
                    </div>
                    <div className="font-semibold text-foreground truncate">
                      {profile.favoriteCanal}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-1">
                    <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">
                      Heure de pointe
                    </div>
                    <div className="font-semibold text-foreground">
                      {profile.peakHour.toString().padStart(2, "0")}:00
                    </div>
                  </div>
                  {profile.topError && (
                    <div className="col-span-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                      <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                        Code d&apos;erreur fréquent
                      </div>
                      <span className="font-mono text-amber-700 dark:text-amber-300 text-xs">
                        {profile.topError}
                      </span>
                    </div>
                  )}
                </div>

                {/* Status breakdown mini */}
                <div className="rounded-xl border border-border/50 bg-muted/10 p-3 space-y-2">
                  <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                    Répartition des statuts
                  </div>
                  {statusSegments.map((s) => (
                    <div key={s.label} className="flex items-center gap-2 text-xs">
                      <span className="w-16 text-muted-foreground">{s.label}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-muted/60 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${s.percentage}%`,
                            backgroundColor: s.color,
                            opacity: 0.85,
                          }}
                        />
                      </div>
                      <span className="w-10 text-right tabular-nums text-foreground font-semibold">
                        {fmtN(s.value)}
                      </span>
                      <span className="w-10 text-right tabular-nums text-muted-foreground">
                        {s.percentageLabel}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Hourly activity */}
                {profile && (
                  <div className="rounded-xl border border-border/50 bg-muted/10 overflow-hidden">
                    <div className="px-3 pt-2.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> Activité horaire
                    </div>
                    {hourlyOption ? <EChart option={hourlyOption} height={100} /> : null}
                  </div>
                )}

                {/* Recent transactions */}
                <div className="space-y-2">
                  <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                    <span>Transactions récentes ({txTotal})</span>
                    {txTotal > txPageSize && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Page précédente des transactions"
                          disabled={txPage === 0}
                          onClick={() => setTxPage((p) => p - 1)}
                          className="size-6 p-0"
                        >
                          <ChevronDown className="size-3 rotate-90" />
                        </Button>
                        <span className="text-[9px]">
                          {txPage + 1}/{Math.ceil(txTotal / txPageSize)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Page suivante des transactions"
                          disabled={(txPage + 1) * txPageSize >= txTotal}
                          onClick={() => setTxPage((p) => p + 1)}
                          className="size-6 p-0"
                        >
                          <ChevronDown className="size-3 -rotate-90" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-border/50 overflow-hidden">
                    <Table className="text-[11px]">
                      <TableHeader>
                        <TableRow className="bg-muted/40 border-b border-border/50">
                          {["Date", "Statut", "Montant", "Canal"].map((h) => (
                            <TableHead
                              key={h}
                              className="px-2.5 py-2 text-left text-[9px] uppercase tracking-wide text-muted-foreground font-semibold"
                            >
                              {h}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pageTx.map((row) => {
                          return (
                            <TableRow
                              key={row.key}
                              className="border-b border-border/30 last:border-0 hover:bg-muted/20"
                            >
                              <TableCell className="px-2.5 py-1.5 text-muted-foreground font-mono text-[10px]">
                                {row.date}
                              </TableCell>
                              <TableCell className="px-2.5 py-1.5">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "px-1.5 py-0.5 text-[9px] font-semibold",
                                    row.semantic === "success"
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                                      : row.semantic === "declined"
                                        ? "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300"
                                        : "bg-muted/60 text-muted-foreground",
                                  )}
                                >
                                  {row.status}
                                </Badge>
                              </TableCell>
                              <TableCell className="px-2.5 py-1.5 tabular-nums text-right text-emerald-600 dark:text-emerald-400 font-medium">
                                {row.amount}
                              </TableCell>
                              <TableCell className="px-2.5 py-1.5 text-muted-foreground text-[10px] truncate max-w-28">
                                {row.canal}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
