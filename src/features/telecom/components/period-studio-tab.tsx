"use client";

import {
  Activity,
  Brain,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  RefreshCw,
  Send,
  Tag,
  TrendingUp,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type PeriodStudioTabKey,
  usePeriodStudio,
} from "@/features/telecom/hooks/use-period-studio";
import { fmtAmount, fmtN, fmtPct } from "@/features/telecom/lib/format";
import type { PeriodValue } from "@/features/telecom/lib/telecom-presentation";
import type { ColumnMapping } from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { AnomalyDetectorPanel } from "./anomaly-detector-panel";
import { PeriodComparePanel } from "./period-compare-panel";
import { PeriodFilterBar } from "./period-filter-bar";
import { SubStatusPanel } from "./sub-status-panel";
import { TopAccountsLeaderboard } from "./top-accounts-leaderboard";

function KCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  tone: string;
}) {
  return (
    <Card className={cn("rounded-xl border p-3 shadow-2xs", tone)}>
      <div className="flex items-center gap-2 mb-1.5">
        <Icon className="size-3.5" />
        <span className="text-[10px] uppercase font-semibold tracking-wide opacity-70">
          {label}
        </span>
      </div>
      <div className="text-2xl font-black tabular-nums leading-none">{value}</div>
      {sub && <div className="text-[10px] mt-1 opacity-70 tabular-nums">{sub}</div>}
    </Card>
  );
}

export const PeriodStudioTab = memo(function PeriodStudioTab({
  table,
  mapping,
  initialPeriod,
}: {
  table: string;
  mapping: ColumnMapping;
  initialPeriod?: PeriodValue;
}) {
  const {
    period,
    setPeriod,
    appliedPeriod,
    setAppliedPeriod,
    kpi,
    loading,
    tab,
    setTab,
    compareInitial,
    cardValues,
    brandRows,
    days,
    daysLoading,
    daysError,
    retryDays,
    error,
    retryResults,
    brands,
  } = usePeriodStudio(table, mapping, initialPeriod);

  const tabs: Array<{
    key: PeriodStudioTabKey;
    label: string;
    icon: React.ElementType;
  }> = [
    { key: "overview", label: "Vue période", icon: Layers },
    { key: "compare", label: "Comparaison", icon: TrendingUp },
    { key: "leaderboard", label: "Top abonnés", icon: Users },
    { key: "anomaly", label: "Anomalies", icon: Activity },
    { key: "brands", label: "Marques", icon: Tag },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          Analyse par période
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choisissez des dates pour comparer les résultats et repérer les variations.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
        {[
          {
            label: "1. Choisir les dates",
            detail: daysLoading
              ? "Recherche des dates…"
              : daysError
                ? "Dates indisponibles"
                : days.length > 0
                  ? `${days.length} jours disponibles`
                  : "Aucune date disponible",
            icon: CalendarDays,
            done: days.length > 0,
          },
          {
            label: "2. Afficher la période",
            detail: appliedPeriod
              ? `${appliedPeriod.from} → ${appliedPeriod.to}`
              : "Sélectionnez une période",
            icon: ClipboardCheck,
            done: Boolean(appliedPeriod),
          },
          {
            label: "3. Examiner les résultats",
            detail: kpi ? `${fmtPct(kpi.successRate)} de réussite` : "Indicateurs de la période",
            icon: Activity,
            done: Boolean(kpi),
          },
          {
            label: "4. Explorer",
            detail: "Comparaison, anomalies et comptes",
            icon: Brain,
            done: Boolean(kpi),
          },
        ].map((step) => (
          <div
            key={step.label}
            className={`rounded-xl border p-3 ${
              step.done ? "border-primary/25 bg-primary/5" : "border-border bg-card"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <step.icon
                className={`w-3.5 h-3.5 ${step.done ? "text-primary" : "text-muted-foreground"}`}
              />
              <span className="text-[10px] font-semibold text-muted-foreground">{step.label}</span>
            </div>
            <div className="mt-1.5 text-[11px] text-muted-foreground truncate">{step.detail}</div>
          </div>
        ))}
      </div>

      <PeriodFilterBar
        value={period}
        onChange={setPeriod}
        availableDays={days}
        busy={loading}
        onApply={() => setAppliedPeriod(period)}
      />

      {daysError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive"
        >
          <span>{daysError}</span>
          <Button type="button" variant="outline" size="sm" onClick={retryDays}>
            Réessayer
          </Button>
        </div>
      )}

      {appliedPeriod && error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={retryResults}>
            Réessayer
          </Button>
        </div>
      )}

      {!appliedPeriod && (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
          Choisissez une période, puis cliquez sur{" "}
          <strong className="text-foreground">Appliquer</strong> pour afficher ses résultats.
        </div>
      )}

      <div className="flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted/40 p-1">
        {tabs.map((t) => {
          const I = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              aria-pressed={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex min-w-25 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                tab === t.key && "bg-background text-foreground shadow-sm",
              )}
            >
              <I className="size-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {appliedPeriod && tab === "overview" && (
        <div className="space-y-4">
          {kpi ? (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
              <KCard
                label="Transactions"
                value={cardValues?.total.value ?? ""}
                sub={cardValues?.total.sub}
                icon={Zap}
                tone="border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100"
              />
              <KCard
                label="Réussite"
                value={cardValues?.success.value ?? ""}
                sub={cardValues?.success.sub}
                icon={CheckCircle2}
                tone="border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100"
              />
              <KCard
                label="Échec"
                value={cardValues?.declined.value ?? ""}
                sub={cardValues?.declined.sub}
                icon={XCircle}
                tone="border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-100"
              />
              <KCard
                label="Annulation"
                value={cardValues?.refund.value ?? ""}
                icon={RefreshCw}
                tone="border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-100"
              />
              <KCard
                label="Confirmé"
                value={cardValues?.submitted.value ?? ""}
                icon={Send}
                tone="border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-100"
              />
              <KCard
                label="Montant"
                value={cardValues?.amount.value ?? ""}
                sub={cardValues?.amount.sub}
                icon={TrendingUp}
                tone="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100"
              />
              <KCard
                label="Abonnés uniques"
                value={cardValues?.uniqueCustomers.value ?? ""}
                icon={Users}
                tone="border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100"
              />
              <KCard
                label="Comptes uniques"
                value={cardValues?.uniqueAccounts.value ?? ""}
                icon={Layers}
                tone="border-cyan-200 bg-cyan-50 text-cyan-900 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-100"
              />
              <KCard
                label="Marques actives"
                value={cardValues?.uniqueBrands.value ?? ""}
                icon={Tag}
                tone="border-pink-200 bg-pink-50 text-pink-900 dark:border-pink-500/30 dark:bg-pink-500/10 dark:text-pink-100"
              />
              <KCard
                label="Instance"
                value={cardValues?.instance.value ?? ""}
                sub={cardValues?.instance.sub}
                icon={Activity}
                tone="border-yellow-200 bg-yellow-50 text-yellow-900 dark:border-yellow-500/30 dark:bg-yellow-500/10 dark:text-yellow-100"
              />
              <KCard
                label="Montant moyen"
                value={cardValues?.avgAmount.value ?? ""}
                icon={TrendingUp}
                tone="border-lime-200 bg-lime-50 text-lime-900 dark:border-lime-500/30 dark:bg-lime-500/10 dark:text-lime-100"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-card p-6 text-xs text-muted-foreground">
              {loading
                ? "Calcul…"
                : error
                  ? "Résultats indisponibles."
                  : "Aucune donnée pour cette période."}
            </div>
          )}
          <SubStatusPanel
            table={table}
            mapping={mapping}
            dateFrom={appliedPeriod.from}
            dateTo={appliedPeriod.to}
          />{" "}
        </div>
      )}

      {appliedPeriod && tab === "compare" && (
        <PeriodComparePanel
          table={table}
          mapping={mapping}
          initialA={compareInitial.a}
          initialB={compareInitial.b}
        />
      )}

      {appliedPeriod && tab === "leaderboard" && (
        <TopAccountsLeaderboard
          table={table}
          mapping={mapping}
          dateFrom={appliedPeriod.from}
          dateTo={appliedPeriod.to}
        />
      )}

      {appliedPeriod && tab === "anomaly" && (
        <AnomalyDetectorPanel
          table={table}
          mapping={mapping}
          dateFrom={appliedPeriod.from}
          dateTo={appliedPeriod.to}
        />
      )}

      {appliedPeriod && tab === "brands" && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
            <Tag className="w-3.5 h-3.5 text-pink-500" />
            <span className="text-xs font-semibold">
              Marques les plus actives · 20 premières par volume
            </span>
          </div>
          <div className="max-h-120 overflow-y-auto">
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-muted/60 backdrop-blur">
                <TableRow className="border-b border-border">
                  {["ID marque", "Nom", "Total", "Réussies", "Taux", "Montant"].map((h) => (
                    <TableHead
                      key={h}
                      className="px-3 py-2 text-left text-[10px] uppercase tracking-wide text-muted-foreground font-semibold"
                    >
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {brandRows.map((b) => (
                  <TableRow
                    key={b.brandId}
                    className="border-b border-border last:border-0 hover:bg-muted/40"
                  >
                    <TableCell className="px-3 py-2 font-mono text-foreground">
                      {b.brandId}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-foreground truncate max-w-65">
                      {b.brandName}
                    </TableCell>
                    <TableCell className="px-3 py-2 tabular-nums text-foreground">
                      {fmtN(b.total)}
                    </TableCell>
                    <TableCell className="px-3 py-2 tabular-nums text-emerald-600 dark:text-emerald-400">
                      {fmtN(b.success)}
                    </TableCell>
                    <TableCell className="px-3 py-2 tabular-nums">
                      <span className={b.successRateClass}>{fmtPct(b.successRate)}</span>
                    </TableCell>
                    <TableCell className="px-3 py-2 tabular-nums text-foreground">
                      {fmtAmount(b.amount)}
                    </TableCell>
                  </TableRow>
                ))}
                {brands.length === 0 && !error && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="px-3 py-6 text-center text-xs text-muted-foreground"
                    >
                      {loading ? "Calcul…" : "Aucune marque pour la période."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
});
