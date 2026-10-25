"use client";

import { Activity, AlertCircle, Clock, Signal, TrendingUp, Zap } from "lucide-react";
import { motion } from "motion/react";
import { memo } from "react";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAnalysisAccountRanking } from "@/features/telecom/hooks/use-analysis-account-ranking";
import { useAnalysisTab } from "@/features/telecom/hooks/use-analysis-tab";
import { fmtAmount, fmtDuration, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { AnimCounter } from "./anim-counter";
import { HourlyChart } from "./hourly-chart";
import { KPICard } from "./kpi-card";
import { RegionTreemap } from "./region-treemap";
import { Section } from "./section";

// ─── AnalysisTab ──────────────────────────────────────────────────────────────

export const AnalysisTab = memo(function AnalysisTab({
  hourly,
  kpi,
  m,
  regions,
  fetchOperatorsForGroup,
  fetchDestinationsForGroup,
}: {
  operators: Types.OperatorRow[];
  regions: Types.RegionRow[];
  hourly: Types.HourlyRow[];
  kpi: Types.KPISummary;
  m: Types.ColumnMapping;
  fetchOperators: (m: Types.ColumnMapping) => Promise<Types.OperatorRow[]>;
  fetchRegions: (m: Types.ColumnMapping) => Promise<Types.RegionRow[]>;
  fetchOperatorsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
    subchannels?: ChannelDef[],
  ) => Promise<Types.OperatorRow[]>;
  fetchDestinationsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
    subchannels?: ChannelDef[],
  ) => Promise<Types.OperatorRow[]>;
  fetchRegionsForGroup: (
    m: Types.ColumnMapping,
    groupKeys: Types.CanalKey[],
  ) => Promise<Types.RegionRow[]>;
  fetchCanalHourlyMatrix: (m: Types.ColumnMapping) => Promise<Types.CanalHourCell[]>;
}) {
  const {
    revenueGroups,
    groupNames,
    top50View,
    setTop50View,
    selectedGroup,
    setSelectedGroup,
    selectedL3,
    setSelectedL3,
    selectedL4,
    setSelectedL4,
    selectedL5,
    setSelectedL5,
    selectedDetail,
    setSelectedDetail,
    topLimit,
    setTopLimit,
    hourlyStats,
    group,
    l3Children,
    l4Children,
    l5Children,
    nodeL3,
    nodeL4,
    nodeL5,
    activeNode,
    detailChannels,
    subchannels,
  } = useAnalysisTab(hourly, kpi);

  const { top50Rows, top50Loading, sortBy, sortDir, onSort, sortedTop50 } =
    useAnalysisAccountRanking(
      m,
      group,
      subchannels,
      top50View,
      fetchOperatorsForGroup,
      fetchDestinationsForGroup,
      topLimit,
    );

  return (
    <div className="space-y-6">
      {/* Hourly analysis */}
      <Section title="Profils de Trafic Horaire" icon={<Clock className="w-4 h-4" />}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
          {hourlyStats.map((item, i) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                type: "spring",
                stiffness: 320,
                damping: 24,
                delay: i * 0.08,
              }}
              className={cn("rounded-xl border p-4", item.color)}
            >
              <div className="mb-1 text-xs text-slate-700 dark:text-slate-200">{item.label}</div>
              <div className="text-2xl font-bold">{item.val}</div>
              <div className="mt-1 text-xs text-slate-700 dark:text-slate-200">{item.sub}</div>
            </motion.div>
          ))}
        </div>
        <HourlyChart data={hourly} />
      </Section>

      {/* Account ranking */}
      <div>
        <Section
          title={`Top ${topLimit} — Analyse Approfondie`}
          icon={<Signal className="w-4 h-4" />}
          badge={top50Loading ? "chargement…" : `${top50Rows.length} entrées`}
        >
          <div className="mb-4 divide-y divide-border rounded-xl border border-border bg-muted/20">
            <div
              role="group"
              aria-label="Niveau 1 — Comptes"
              className="flex flex-wrap items-center gap-3 p-3"
            >
              <span className="w-48 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Comptes
              </span>
              <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 gap-0.5">
                {(
                  [
                    { key: "source", label: "Comptes Source" },
                    { key: "destination", label: "Comptes Destination" },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTop50View(key)}
                    className={cn(
                      "px-3 py-1 rounded-md text-xs font-semibold transition-all",
                      top50View === key
                        ? "bg-card text-foreground shadow-sm border border-border"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                <span>Top comptes</span>
                <Select value={String(topLimit)} onValueChange={(val) => setTopLimit(Number(val))}>
                  <SelectTrigger
                    aria-label="Nombre de comptes à afficher"
                    className="h-8 w-20 rounded-md bg-card text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[5, 10, 25, 50, 100].map((limit) => (
                      <SelectItem key={limit} value={String(limit)} className="text-xs">
                        {limit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {/* Synchronized accessible select for automated combobox test suites */}
                <select
                  aria-label="Top comptes"
                  value={topLimit}
                  onChange={(event) => setTopLimit(Number(event.target.value))}
                  className="sr-only"
                  tabIndex={-1}
                >
                  {[5, 10, 25, 50, 100].map((limit) => (
                    <option key={limit} value={limit}>
                      {limit}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {/* Breadcrumb Path Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-muted/30 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                <span className="font-semibold text-foreground text-[10px] uppercase tracking-wide">
                  Hiérarchie :
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedL3("all");
                    setSelectedL4("all");
                    setSelectedL5("all");
                    setSelectedDetail(null);
                  }}
                  className={cn(
                    "px-2 py-0.5 rounded font-medium transition-colors hover:text-foreground hover:bg-muted/50",
                    selectedL3 === "all" ? "text-primary font-semibold" : "text-muted-foreground",
                  )}
                >
                  {selectedGroup}
                </button>
                {nodeL3 && (
                  <>
                    <span className="text-muted-foreground/60">›</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedL4("all");
                        setSelectedL5("all");
                        setSelectedDetail(null);
                      }}
                      className={cn(
                        "px-2 py-0.5 rounded font-medium transition-colors hover:text-foreground hover:bg-muted/50",
                        selectedL4 === "all" && selectedDetail === null
                          ? "text-primary font-semibold"
                          : "text-muted-foreground",
                      )}
                    >
                      {nodeL3.label}
                    </button>
                  </>
                )}
                {nodeL4 && (
                  <>
                    <span className="text-muted-foreground/60">›</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedL5("all");
                        setSelectedDetail(null);
                      }}
                      className={cn(
                        "px-2 py-0.5 rounded font-medium transition-colors hover:text-foreground hover:bg-muted/50",
                        selectedL5 === "all" && selectedDetail === null
                          ? "text-primary font-semibold"
                          : "text-muted-foreground",
                      )}
                    >
                      {nodeL4.label}
                    </button>
                  </>
                )}
                {nodeL5 && (
                  <>
                    <span className="text-muted-foreground/60">›</span>
                    <button
                      type="button"
                      onClick={() => setSelectedDetail(null)}
                      className={cn(
                        "px-2 py-0.5 rounded font-medium transition-colors hover:text-foreground hover:bg-muted/50",
                        selectedDetail === null
                          ? "text-primary font-semibold"
                          : "text-muted-foreground",
                      )}
                    >
                      {nodeL5.label}
                    </button>
                  </>
                )}
                {selectedDetail !== null && detailChannels && (
                  <>
                    <span className="text-muted-foreground/60">›</span>
                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                      {detailChannels[selectedDetail]?.name}
                    </span>
                  </>
                )}
              </div>
              {(selectedL3 !== "all" || selectedDetail !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedL3("all");
                    setSelectedL4("all");
                    setSelectedL5("all");
                    setSelectedDetail(null);
                  }}
                  className="text-[11px] text-muted-foreground hover:text-primary transition-colors underline"
                >
                  Réinitialiser
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Niveau 2 — Catégorie de produits"
              className="flex flex-wrap items-center gap-2 p-3"
            >
              <span className="w-48 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Catégorie de produits
              </span>
              {Object.entries(revenueGroups).map(([name, { color }]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setSelectedGroup(name);
                    setSelectedL3("all");
                    setSelectedL4("all");
                    setSelectedL5("all");
                    setSelectedDetail(null);
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors",
                    selectedGroup === name
                      ? "text-slate-950 border-transparent shadow-sm"
                      : "text-muted-foreground border-border bg-card hover:bg-muted/50",
                  )}
                  style={selectedGroup === name ? { background: color } : {}}
                >
                  {name}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label="Niveau 3 — Type de produits"
              className="flex flex-wrap items-center gap-2 p-3"
            >
              <span className="w-48 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Type de produits
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedL3("all");
                  setSelectedL4("all");
                  setSelectedL5("all");
                  setSelectedDetail(null);
                }}
                className={cn(
                  "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                  selectedL3 === "all"
                    ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                Tous
              </button>
              {l3Children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => {
                    setSelectedL3(child.id);
                    setSelectedL4("all");
                    setSelectedL5("all");
                    setSelectedDetail(null);
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                    selectedL3 === child.id
                      ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {child.label}
                </button>
              ))}
            </div>

            {/* Niveau 4: Lignes bénéficiaires */}
            {l4Children.length > 0 && (
              <div
                role="group"
                aria-label="Niveau 4 — Lignes bénéficiaires"
                className="flex flex-wrap items-center gap-2 p-3 bg-muted/10"
              >
                <span className="w-48 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Lignes bénéficiaires
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedL4("all");
                    setSelectedL5("all");
                    setSelectedDetail(null);
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                    selectedL4 === "all"
                      ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  Tous
                </button>
                {l4Children.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => {
                      setSelectedL4(child.id);
                      setSelectedL5("all");
                      setSelectedDetail(null);
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                      selectedL4 === child.id
                        ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {child.label}
                  </button>
                ))}
              </div>
            )}

            {/* Niveau 5: Produits */}
            {l5Children.length > 0 && (
              <div
                role="group"
                aria-label="Niveau 5 — Produits"
                className="flex flex-wrap items-center gap-2 p-3 bg-muted/15"
              >
                <span className="w-48 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Produits
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedL5("all");
                    setSelectedDetail(null);
                  }}
                  className={cn(
                    "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                    selectedL5 === "all"
                      ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  Tous
                </button>
                {l5Children.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => {
                      setSelectedL5(child.id);
                      setSelectedDetail(null);
                    }}
                    className={cn(
                      "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                      selectedL5 === child.id
                        ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {child.label}
                  </button>
                ))}
              </div>
            )}

            {/* Niveau 6: Canaux */}
            {detailChannels && detailChannels.length > 1 && (
              <div
                role="group"
                aria-label={
                  nodeL5 ? "Niveau 6 — Canaux" : nodeL4 ? "Niveau 5 — Canaux" : "Niveau 4 — Canaux"
                }
                className="flex flex-wrap items-center gap-2 p-3 bg-muted/20"
              >
                <span className="w-48 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Canaux
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                    selectedDetail === null
                      ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  Tous
                </button>
                {detailChannels.map((channel, index) => (
                  <button
                    key={`${activeNode?.id ?? "detail"}:${index}`}
                    type="button"
                    onClick={() => setSelectedDetail(index)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                      selectedDetail === index
                        ? "border-primary bg-primary/10 text-primary font-bold shadow-xs"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {channel.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-muted/50 border-b border-border">
                  {[
                    { label: "#", key: null },
                    {
                      label:
                        top50View === "source"
                          ? "Account MSISDN"
                          : "Compte destination — Customer MSISDN",
                      key: "name",
                    },
                    ...(top50View === "source"
                      ? [{ label: "Account Name", key: "accountName" }]
                      : []),
                    { label: "Total Tx", key: "total" },
                    { label: "Réussies", key: "success" },
                    { label: "Échecs", key: "failures" },
                    { label: "Taux Réussite", key: "rate" },
                    { label: "Montant (TND)", key: "amount" },
                  ].map(({ label, key }) => (
                    <TableHead
                      key={label}
                      className={cn(
                        "px-3 py-2.5 text-left text-[10px] uppercase tracking-wide font-semibold whitespace-nowrap",
                        key && sortBy === key ? "text-primary" : "text-muted-foreground",
                      )}
                      aria-sort={
                        key && sortBy === key
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      {key ? (
                        <button
                          type="button"
                          onClick={() => onSort(key as typeof sortBy)}
                          className="hover:text-foreground"
                        >
                          {label}
                          {sortBy === key && (
                            <span className="ml-1 text-primary">
                              {sortDir === "asc" ? "▲" : "▼"}
                            </span>
                          )}
                        </button>
                      ) : (
                        label
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {top50Loading ? (
                  <TableRow>
                    <TableCell
                      colSpan={top50View === "source" ? 8 : 7}
                      className="py-8 text-center text-muted-foreground text-xs"
                    >
                      Chargement…
                    </TableCell>
                  </TableRow>
                ) : sortedTop50.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={top50View === "source" ? 8 : 7}
                      className="py-8 text-center text-muted-foreground text-xs"
                    >
                      Aucune donnée pour cette sélection.
                    </TableCell>
                  </TableRow>
                ) : (
                  sortedTop50.map((row, idx) => {
                    return (
                      <TableRow
                        key={row.name}
                        className="border-b border-border hover:bg-muted/40 transition-colors"
                      >
                        <TableCell className="px-3 py-2.5 text-muted-foreground tabular-nums w-8">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-foreground font-medium max-w-50 truncate">
                          {row.name}
                        </TableCell>
                        {top50View === "source" && (
                          <TableCell className="px-3 py-2.5 text-foreground max-w-50 truncate">
                            {row.accountName || "—"}
                          </TableCell>
                        )}
                        <TableCell className="px-3 py-2.5 text-foreground font-semibold tabular-nums">
                          {fmtN(row.total)}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {fmtN(row.success)}
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-red-600 dark:text-red-400 tabular-nums">
                          {fmtN(row.failures)}
                        </TableCell>
                        <TableCell className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn("font-bold tabular-nums w-12", row.successRateClass)}
                            >
                              {row.total > 0 ? fmtPct(row.rate) : "—"}
                            </span>
                            <div className="w-16">
                              <Progress
                                aria-label="Taux de réussite"
                                value={row.progressValue}
                                className="h-1.5"
                              />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-2.5 text-muted-foreground tabular-nums font-mono">
                          {fmtAmount(row.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Section>
      </div>

      {/* Cartographie Régionale & Treemap de Défaillances */}
      {regions && regions.length > 0 && <RegionTreemap regions={regions} />}

      {/* Performance metrics */}
      <Section
        title="Métriques de Performance Système"
        icon={<Zap className="w-4 h-4" />}
        collapsible
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard
            label="Temps de traitement moy."
            value={fmtDuration(kpi.avgProcessingMs)}
            icon={<Clock className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />}
            color="border-cyan-500/20 bg-cyan-500/5"
            size="sm"
          />
          <KPICard
            label="Heure de Pointe"
            value={`${kpi.peakHour.toString().padStart(2, "0")}:00`}
            sub="Heure la plus active"
            icon={<TrendingUp className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />}
            color="border-indigo-500/20 bg-indigo-500/5"
            size="sm"
          />
          <KPICard
            label="Abonnés uniques"
            value={<AnimCounter value={kpi.uniqueCustomers} />}
            icon={<Activity className="w-4 h-4 text-blue-500 dark:text-blue-400" />}
            color="border-blue-500/20 bg-blue-500/5"
            size="sm"
          />
          <KPICard
            label="Code d'Erreur Principal"
            value={<span className="text-sm font-mono">{kpi.topErrorCode}</span>}
            icon={<AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400" />}
            color="border-red-500/20 bg-red-500/5"
            size="sm"
          />
        </div>
      </Section>
    </div>
  );
});
