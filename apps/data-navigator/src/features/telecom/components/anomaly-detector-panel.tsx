"use client";

import {
  AlertOctagon,
  Bell,
  Check,
  ChevronRight,
  ClipboardCopy,
  Download,
  Filter,
  LifeBuoy,
  RefreshCw,
  Search,
  Stethoscope,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAnomaliesPresentation } from "@/features/telecom/hooks/use-anomalies";
import {
  type AnomalyDiagnostic,
  diagnoseTelecomAnomaly,
  formatIncidentReport,
} from "@/features/telecom/lib/anomaly-diagnostics";
import { fmtN, fmtPct } from "@/features/telecom/lib/format";
import type { ColumnMapping } from "@/features/telecom/types";

export type SeverityFilter = "all" | "critical" | "high" | "moderate";

export function AnomalyDetectorPanel({
  table,
  mapping,
  dateFrom,
  dateTo,
}: {
  table: string;
  mapping: ColumnMapping;
  dateFrom: string;
  dateTo: string;
}) {
  const { items, rows, loading, error, refresh } = useAnomaliesPresentation(
    table,
    mapping,
    dateFrom,
    dateTo,
  );

  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [minVolume, setMinVolume] = useState<boolean>(false);
  const [channelQuery, setChannelQuery] = useState<string>("");
  const [selectedAnomalyKey, setSelectedAnomalyKey] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const selectedAnomaly = useMemo(() => {
    if (!selectedAnomalyKey) return null;
    const raw = items.find((i) => i.key === selectedAnomalyKey);
    return raw ? diagnoseTelecomAnomaly(raw) : null;
  }, [selectedAnomalyKey, items]);

  const handleCopyIncidentReport = async (diag: AnomalyDiagnostic) => {
    const text = formatIncidentReport(diag);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      toast.success("Rapport d'incident copié dans le presse-papier");
      setTimeout(() => setCopiedReport(false), 2500);
    } catch {
      setCopiedReport(false);
      toast.error("Copie impossible. Vérifiez l'accès au presse-papiers.");
    }
  };

  const counts = useMemo(() => {
    let critical = 0;
    let high = 0;
    let moderate = 0;
    for (const r of items) {
      if (r.z >= 4) critical++;
      else if (r.z >= 3) high++;
      else moderate++;
    }
    return { all: items.length, critical, high, moderate };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (severity === "critical" && item.z < 4) return false;
      if (severity === "high" && (item.z < 3 || item.z >= 4)) return false;
      if (severity === "moderate" && item.z >= 3) return false;
      if (minVolume && item.total < 100) return false;
      if (channelQuery.trim()) {
        const q = channelQuery.toLowerCase();
        if (!item.canal.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [items, severity, minVolume, channelQuery]);

  const handleExportCsv = () => {
    if (filteredItems.length === 0) {
      toast.info("Aucune anomalie à exporter");
      return;
    }
    const headers = ["Canal", "Heure", "Z-Score", "Transactions", "Taux Succès", "Motif"];
    const csvLines = [headers.join(";")];
    filteredItems.forEach((r) => {
      csvLines.push(
        [
          `"${r.canal}"`,
          r.hourLabel,
          r.z.toFixed(2),
          r.total,
          `${r.successRate.toFixed(1)}%`,
          `"${r.reason || ""}"`,
        ].join(";"),
      );
    });
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Anomalies_${dateFrom || "period"}_${dateTo || "period"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${filteredItems.length} anomalies exportées en CSV`);
  };

  return (
    <div
      data-testid="anomaly-detector-panel"
      className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs"
    >
      {/* Header bar */}
      <div className="px-4 py-2.5 border-b border-border flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <AlertOctagon className="w-3.5 h-3.5 text-red-500" />
          <span className="text-xs font-semibold">Anomalies détectées (z-score canal × heure)</span>
          <Badge variant="secondary" className="text-[10px] font-mono">
            {filteredItems.length} / {rows.length} cas
          </Badge>
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="export-anomalies-btn"
            onClick={handleExportCsv}
            disabled={filteredItems.length === 0}
            className="h-6 gap-1 px-2 text-[10px] text-muted-foreground hover:text-foreground"
            title="Exporter les anomalies en CSV"
          >
            <Download className="w-3 h-3" />
            <span className="hidden sm:inline">Exporter</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            onClick={refresh}
            disabled={loading}
            className="size-6"
            title="Recalculer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-destructive/20 bg-destructive/5 px-4 py-3 text-xs text-destructive"
        >
          <span>{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={refresh}>
            Réessayer
          </Button>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="px-3 py-1.5 border-b border-border/60 bg-muted/20 flex items-center justify-between gap-2 text-xs flex-wrap">
        {/* Severity pill buttons */}
        <div className="flex items-center gap-1" data-testid="severity-filter-chips">
          <button
            type="button"
            data-testid="filter-all"
            onClick={() => setSeverity("all")}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition cursor-pointer ${
              severity === "all"
                ? "bg-foreground text-background font-semibold"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            Toutes ({counts.all})
          </button>
          <button
            type="button"
            data-testid="filter-critical"
            onClick={() => setSeverity("critical")}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition cursor-pointer ${
              severity === "critical"
                ? "bg-red-500 text-white font-semibold"
                : "bg-red-500/10 text-red-600 hover:bg-red-500/20"
            }`}
          >
            Critiques z≥4 ({counts.critical})
          </button>
          <button
            type="button"
            data-testid="filter-high"
            onClick={() => setSeverity("high")}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition cursor-pointer ${
              severity === "high"
                ? "bg-amber-500 text-white font-semibold"
                : "bg-amber-500/10 text-amber-600 hover:bg-amber-500/20"
            }`}
          >
            Élevées z≥3 ({counts.high})
          </button>
          <button
            type="button"
            data-testid="filter-min-volume"
            onClick={() => setMinVolume((v) => !v)}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition cursor-pointer border ${
              minVolume
                ? "border-primary bg-primary/10 text-primary font-semibold"
                : "border-border/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            Volume &gt; 100 tx
          </button>
        </div>

        {/* Channel search input */}
        <div className="relative flex items-center min-w-32">
          <Search className="absolute left-2 size-3 text-muted-foreground" />
          <input
            type="text"
            data-testid="anomaly-channel-search"
            value={channelQuery}
            onChange={(e) => setChannelQuery(e.target.value)}
            placeholder="Filtrer canal…"
            className="w-full rounded-md border border-border/60 bg-background/80 pl-6 pr-2 py-0.5 text-[11px] outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Anomalies rows list */}
      <div className="max-h-[360px] overflow-y-auto divide-y divide-border">
        {filteredItems.length === 0 && !loading && !error && (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">
            <Bell className="w-4 h-4 mx-auto mb-1 text-emerald-500" />
            Aucune anomalie correspondant aux critères sélectionnés.
          </div>
        )}
        {filteredItems.map((r) => {
          const isSelected = selectedAnomalyKey === r.key;
          return (
            <div
              key={r.key}
              data-testid={`anomaly-row-${r.key}`}
              onClick={() => setSelectedAnomalyKey(isSelected ? null : r.key)}
              className={`px-4 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                isSelected ? "bg-orange-500/10 border-l-2 border-orange-500" : "hover:bg-muted/30"
              }`}
            >
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${r.severityClass}`}
              >
                z={r.z.toFixed(1)}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-foreground truncate">
                  {r.canal} · {r.hourLabel}
                </div>
                <div className="text-[10px] text-muted-foreground">{r.reason}</div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="text-foreground font-medium">{fmtN(r.total)} tx</div>
                <div className={r.successClass}>{fmtPct(r.successRate)}</div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-testid={`diagnose-anomaly-btn-${r.key}`}
                className="size-6 text-muted-foreground hover:text-orange-500"
                title="Afficher le diagnostic et le plan de remédiation"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedAnomalyKey(isSelected ? null : r.key);
                }}
              >
                <Stethoscope className="size-3.5" />
              </Button>
            </div>
          );
        })}
      </div>

      {/* Remediation & Root Cause Explainer Card */}
      {selectedAnomaly && (
        <div
          data-testid="anomaly-diagnostic-card"
          className="border-t border-border bg-card/95 p-4 space-y-3 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-6 items-center justify-center rounded-md bg-orange-500/10 text-orange-600 border border-orange-500/20">
                <Stethoscope className="size-3.5" />
              </div>
              <h4 className="text-xs font-semibold text-foreground">
                Diagnostic &amp; Plan de Remédiation NOC · {selectedAnomaly.canal} (
                {selectedAnomaly.hourLabel})
              </h4>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge
                variant={selectedAnomaly.severity === "critical" ? "destructive" : "secondary"}
                data-testid="diagnostic-severity-badge"
                className="text-[10px] uppercase font-mono"
              >
                {selectedAnomaly.severity === "critical"
                  ? "P1 - Critique"
                  : selectedAnomaly.severity === "high"
                    ? "P2 - Élevé"
                    : "P3 - Modéré"}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                data-testid="close-diagnostic-card-btn"
                className="size-6"
                onClick={() => setSelectedAnomalyKey(null)}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {/* Root cause box */}
            <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5 space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <AlertOctagon className="size-3 text-amber-500" />
                Cause Racine Probable
              </span>
              <p data-testid="diagnostic-root-cause" className="text-foreground leading-relaxed">
                {selectedAnomaly.probableRootCause}
              </p>
            </div>

            {/* Impact metric */}
            <div className="rounded-lg border border-border/70 bg-muted/20 p-2.5 space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                <LifeBuoy className="size-3 text-blue-500" />
                Impact Opérationnel
              </span>
              <p
                data-testid="diagnostic-impact-metric"
                className="text-foreground font-mono leading-relaxed"
              >
                {selectedAnomaly.impactSummary}
              </p>
            </div>
          </div>

          {/* Recommended immediate action */}
          <div className="rounded-lg border border-orange-500/30 bg-orange-500/5 p-2.5 text-xs">
            <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">
              Action Recommandée Immédiate :
            </span>
            <p
              data-testid="diagnostic-recommended-action"
              className="text-foreground font-medium mt-0.5"
            >
              {selectedAnomaly.recommendedAction}
            </p>
          </div>

          {/* Remediation Checklist */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Runbook d'Intervention NOC ({selectedAnomaly.remediationRunbook.length} étapes)
            </span>
            <div className="space-y-1">
              {selectedAnomaly.remediationRunbook.map((step, idx) => (
                <div
                  key={idx}
                  data-testid={`diagnostic-runbook-step-${idx}`}
                  className="flex items-start gap-2 rounded border border-border/50 bg-background/50 px-2.5 py-1.5 text-xs text-foreground/90 font-mono"
                >
                  <ChevronRight className="size-3 text-orange-500 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Incident Report Copy Button */}
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="copy-incident-report-btn"
              className="h-7 text-xs gap-1.5"
              onClick={() => handleCopyIncidentReport(selectedAnomaly)}
            >
              {copiedReport ? (
                <Check className="size-3.5 text-emerald-500" />
              ) : (
                <ClipboardCopy className="size-3.5" />
              )}
              <span>{copiedReport ? "Fiche Copiée !" : "Copier la Fiche d'Incident"}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
