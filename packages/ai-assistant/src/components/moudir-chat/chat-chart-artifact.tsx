"use client";

/**
 * ChatChartArtifact — an inline chart Moudir asked for via `make_chart`.
 *
 * A `ChartPart` carries only the *intent* of a chart ({chartType, x, y,
 * aggregate, title}); it has NO data, because the Electron main process never
 * runs ECharts. So this component resolves the data itself against the active
 * dataset, reusing the exact Formulator pipeline the manual canvas uses:
 *
 *   part → ChartSpec → buildSQL(spec, view) → runReadOnlyQuery → buildOption →
 *   OffscreenChart (main-thread `echarts-for-react` fallback, same routing as
 *   formulator2/chart-canvas.tsx).
 *
 * Grounding is first-class (the DF discipline): the resolved chart sits above a
 * muted provenance line ("canal · somme(montant)") so the reader always sees
 * which fields and aggregate produced the picture, and an « Épingler » action
 * snapshots the spec + rows to the dashboard widget registry.
 *
 * Async safety: a `requestId` ref guards against a stale DuckDB response
 * committing over a newer part/dataset — the active dataset can change while a
 * query is in flight.
 */

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { cn } from "@dn/ui/utils";
import type { AggregateFn, ChartSpec, ChartType, FilterDef } from "@dn/visualization";
import { buildOption, buildSQL, getChartSourceBadge } from "@dn/visualization";
import ReactEChartsCore from "echarts-for-react/lib/core";
import {
  BarChart3,
  Download,
  Filter,
  Maximize2,
  MessageSquare,
  Pin,
  Search,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Artifact,
  ArtifactActions,
  ArtifactContent,
  ArtifactDescription,
  ArtifactHeader,
  ArtifactTitle,
} from "../../ai-elements/artifact";
import type { ChartArtifactSourceKind, ChartPresentation, ChartSelection } from "../../index";
import { runReadOnlyQuery, useActiveDatasetId, useChartPinning, useDatasets } from "../ui-hooks";

type Row = Record<string, unknown>;

import { type EChartsOption, echarts } from "@dn/visualization";
import { useWidgetRegistry } from "@dn/visualization/ui";
import { type ChartPart, useMoudirChatStore } from "../../client/moudir-chat-store";

/**
 * `echarts-for-react/lib/core` is CommonJS (`exports.default`), so some CJS→ESM
 * interop modes hand back the exports object instead of the component, which
 * React rejects with "Element type is invalid ... got: object".
 */
const ReactECharts =
  (ReactEChartsCore as unknown as { default?: typeof ReactEChartsCore }).default ??
  ReactEChartsCore;

const CHART_HEIGHT = 300;

// ─── Coercion (the model's enums are strings; the pipeline wants unions) ───────

const CHART_TYPES: ReadonlySet<string> = new Set<ChartType>([
  "bar",
  "horizontal-bar",
  "stacked-bar",
  "stacked-horizontal-bar",
  "line",
  "area",
  "multi-line",
  "pie",
  "donut",
  "scatter",
  "bubble",
  "heatmap",
  "treemap",
  "radar",
  "funnel",
]);

const AGG_LABEL: Record<AggregateFn, string> = {
  none: "",
  count: "nombre",
  sum: "somme",
  avg: "moyenne",
  min: "min",
  max: "max",
  median: "médiane",
  distinct: "distinct",
};

function coerceChartType(value: string): ChartType | null {
  return CHART_TYPES.has(value) ? (value as ChartType) : null;
}

function coerceAggregate(value: string): AggregateFn | null {
  return Object.hasOwn(AGG_LABEL, value) ? (value as AggregateFn) : null;
}

/** DF-style grounding line: "canal · somme(montant)" (or just "canal · montant"). */
function provenanceLine(x: string, y: string, aggregate: AggregateFn): string {
  const label = AGG_LABEL[aggregate];
  return label ? `${x} · ${label}(${y})` : `${x} · ${y}`;
}

function formatMetricValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  const num = Number(val);
  if (!Number.isNaN(num)) {
    return num.toLocaleString("fr-FR");
  }
  return String(val);
}

/** Minimal deterministic spec — the shelf-less equivalent of shelfToChartSpec. */
function buildSpec(
  chartType: ChartType,
  x: string,
  y: string,
  aggregate: AggregateFn,
  title: string,
  filters: FilterDef[] = [],
  limit?: number,
  sort?: "asc" | "desc",
): ChartSpec {
  return {
    id: `moudir-chart-${x}-${y}`,
    type: chartType,
    encodings: [
      { id: "enc-x", channel: "x", field: x, aggregate: "none" },
      { id: "enc-y", channel: "y", field: y, aggregate, sort },
    ],
    filters,
    limit: limit ?? 500,
    title,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ─── Resolution state ──────────────────────────────────────────────────────────

type ResolveState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ok"; option: EChartsOption; rows: Row[]; spec: ChartSpec; sql: string };

// ─── Pin action (snapshot spec + rows to the dashboard registry) ──────────────

function PinChartButton({
  spec,
  rows,
  sql,
  title,
  tableName,
}: Readonly<{ spec: ChartSpec; rows: Row[]; sql: string; title: string; tableName: string }>) {
  const addWidget = useWidgetRegistry((s) => s.addWidget);
  const { pin, unpin } = useChartPinning();
  const [widgetId, setWidgetId] = useState<string | null>(null);
  const isPinned = useWidgetRegistry((s) =>
    s.widgets.some((w) => w.id === widgetId && w.pinnedAt !== undefined),
  );
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className="text-muted-foreground"
      aria-pressed={isPinned}
      onClick={() => {
        if (widgetId && isPinned) {
          unpin(widgetId, title);
          return;
        }
        const id =
          widgetId ??
          addWidget({
            chartSpec: spec,
            result: { sql, data: rows, duration: 0, rowCount: rows.length },
            title,
            size: "md",
            attachedTo: [],
            tableName,
          });
        setWidgetId(id);
        pin(id, title);
        toast("Graphique Épinglé au Bureau", { description: title });
      }}
    >
      <Pin />
      {isPinned ? "Désépingler" : "Épingler"}
    </Button>
  );
}

// ─── Sub-states ────────────────────────────────────────────────────────────────

/** Honest placeholder — pulsing surfaces, deliberately no spinner. */
function ArtifactSkeleton() {
  return (
    <Artifact
      aria-busy="true"
      aria-label="Résolution du graphique"
      className="mb-4 border-ai/30"
      role="status"
      style={{ height: CHART_HEIGHT }}
    >
      <ArtifactContent className="flex flex-col gap-3">
        <div className="h-3.5 w-40 animate-pulse rounded bg-muted" />
        <div className="flex-1 animate-pulse rounded-lg bg-muted" />
      </ArtifactContent>
    </Artifact>
  );
}

function ArtifactError({ message }: { message: string }) {
  return (
    <Artifact className="mb-4 border-destructive/30 bg-destructive/10">
      <ArtifactContent className="flex items-start gap-2 p-3">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-destructive" />
        <div className="min-w-0">
          <ArtifactTitle className="text-destructive">Graphique indisponible</ArtifactTitle>
          <ArtifactDescription
            className="truncate font-mono text-xs text-destructive/80"
            title={message}
          >
            {message}
          </ArtifactDescription>
        </div>
      </ArtifactContent>
    </Artifact>
  );
}

// ─── Artifact ──────────────────────────────────────────────────────────────────

const DISPLAY_TYPES = [
  ["bar", "Barres — Comparer"],
  ["horizontal-bar", "Barres Horizontales — Classer"],
  ["line", "Courbe — Évolution"],
  ["area", "Aire — Évolution du Volume"],
  ["pie", "Secteurs — Répartition"],
  ["donut", "Anneau — Répartition"],
] as const;

const PRESENTATION_CHART_TYPES: ReadonlySet<NonNullable<ChartPresentation["chartType"]>> = new Set([
  "bar",
  "line",
  "pie",
  "area",
  "scatter",
  "horizontal-bar",
  "kpi",
]);

function toPresentationChartType(value: string | undefined): ChartPresentation["chartType"] {
  if (!value) {
    return undefined;
  }
  return PRESENTATION_CHART_TYPES.has(value as NonNullable<ChartPresentation["chartType"]>)
    ? (value as NonNullable<ChartPresentation["chartType"]>)
    : undefined;
}

const SOURCE_BADGE_CLASS: Record<"verified" | "legacy" | "synthetic", string> = {
  verified: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  synthetic: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  legacy: "border-border bg-muted/60 text-muted-foreground",
};

type ChartArtifactPart = ChartPart & {
  sourceKind?: ChartArtifactSourceKind;
  resultId?: string;
};

/** Props for `ChatChartArtifact`, backward-compatible with legacy `ChartPart` callers. */
export interface ChatChartArtifactProps {
  part: ChartArtifactPart;
  onSelectChartPoint?: (selection: ChartSelection) => void;
  onApplyPresentation?: (presentation: ChartPresentation) => void;
}

/** Adjust a generated chart without asking the model to regenerate its data. */
export function ChatChartArtifact({
  part,
  onSelectChartPoint,
  onApplyPresentation,
}: Readonly<ChatChartArtifactProps>) {
  const [choice, setChoice] = useState<{
    chartType?: string;
    sort?: "asc" | "desc";
    limit?: number;
  }>({});
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new source artifact resets its local presentation choices.
  useEffect(() => setChoice({}), [part]);
  const edited = useMemo(() => ({ ...part, ...choice }), [part, choice]);
  const updateChoice = (
    updater: (current: { chartType?: string; sort?: "asc" | "desc"; limit?: number }) => {
      chartType?: string;
      sort?: "asc" | "desc";
      limit?: number;
    },
  ) => {
    const next = updater(choice);
    setChoice(next);
    if (onApplyPresentation) {
      onApplyPresentation({
        chartType: toPresentationChartType(next.chartType ?? part.chartType),
        sort: next.sort ?? part.sort ?? "none",
        limit: next.limit ?? part.limit,
      });
    }
  };
  const selectClass =
    "mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div className="space-y-2">
      <details className="rounded-lg border border-border bg-muted/30 p-3">
        <summary className="cursor-pointer text-sm font-medium">Personnaliser le Graphique</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-muted-foreground">
            Présentation
            <select
              className={selectClass}
              value={edited.chartType}
              onChange={(event) =>
                updateChoice((current) => ({ ...current, chartType: event.target.value }))
              }
            >
              {!DISPLAY_TYPES.some(([type]) => type === edited.chartType) && (
                <option value={edited.chartType}>{edited.chartType}</option>
              )}
              {DISPLAY_TYPES.map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Classement
            <select
              className={selectClass}
              value={edited.sort ?? ""}
              onChange={(event) =>
                updateChoice((current) => ({
                  ...current,
                  sort: event.target.value === "asc" ? "asc" : "desc",
                }))
              }
            >
              <option value="" disabled>
                Ordre Initial
              </option>
              <option value="desc">Valeurs Décroissantes</option>
              <option value="asc">Valeurs Croissantes</option>
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Nombre de Résultats
            <select
              className={selectClass}
              value={edited.limit ?? 500}
              onChange={(event) =>
                updateChoice((current) => ({ ...current, limit: Number(event.target.value) }))
              }
            >
              {Array.from(new Set([5, 10, 20, 50, 500, edited.limit ?? 500]))
                .sort((a, b) => a - b)
                .map((limit) => (
                  <option key={limit} value={limit}>
                    {limit}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => updateChoice(() => ({}))}
        >
          Réinitialiser
        </Button>
      </details>
      <ResolvedChartArtifact part={edited} onSelectChartPoint={onSelectChartPoint} />
    </div>
  );
}

function ResolvedChartArtifact({
  part,
  onSelectChartPoint,
}: Readonly<{
  part: ChartArtifactPart;
  onSelectChartPoint?: (selection: ChartSelection) => void;
}>) {
  // Stable dataset object reference; prefer part.datasetId if specified
  const activeDatasetId = useActiveDatasetId();
  const dataset = useDatasets().find((d) =>
    part.datasetId ? d.id === part.datasetId : d.id === activeDatasetId,
  );
  const tableName = dataset?.viewName || dataset?.tableName || "";
  const openCanvas = useMoudirChatStore((s) => s.openCanvas);
  const activeFilters = useMoudirChatStore((s) => s.activeFilters);
  const addFilter = useMoudirChatStore((s) => s.addFilter);

  const { chartType, x, y, aggregate: rawAggregate, title } = part;
  const aggregate = coerceAggregate(rawAggregate);
  const resolvedChartType = coerceChartType(chartType);

  const [state, setState] = useState<ResolveState>({ status: "loading" });
  const [selectedPoint, setSelectedPoint] = useState<{
    name: string;
    value: string;
  } | null>(null);
  const requestIdRef = useRef(0);
  const chartRef = useRef<ReactEChartsCore>(null);
  const [showData, setShowData] = useState(false);
  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    [],
  );

  const filterDefs: FilterDef[] = useMemo(() => {
    return activeFilters
      .filter(
        (af) => !part.rows && (!af.datasetId || af.datasetId === (part.datasetId ?? dataset?.id)),
      )
      .map((af) => ({
        id: `filter-${af.field}`,
        field: af.field,
        op: "=" as const,
        value: String(af.value),
      }));
  }, [activeFilters, part.rows, part.datasetId, dataset?.id]);

  useEffect(() => {
    setSelectedPoint(null);
    const requestId = ++requestIdRef.current;
    const commit = (next: ResolveState) => {
      if (requestIdRef.current === requestId) setState(next);
    };

    if (!resolvedChartType || !aggregate) {
      commit({ status: "error", message: "Type de graphique ou agrégation non pris en charge." });
      return;
    }

    const limit =
      Number.isInteger(part.limit) &&
      part.limit !== undefined &&
      part.limit > 0 &&
      part.limit <= 500
        ? part.limit
        : undefined;
    const sort = part.sort === "asc" || part.sort === "desc" ? part.sort : undefined;

    // Synthetic chart: the model supplied its own rows, no dataset needed.
    if (part.rows && part.rows.length > 0) {
      const normalizedRows = part.rows.map((row) => {
        const xVal = row.x_val ?? row[x] ?? row.label ?? row.Label ?? Object.values(row)[0];
        const yVal = row.y_val ?? row[y] ?? row.value ?? row.Value ?? Object.values(row)[1];
        return {
          ...row,
          x_val: xVal !== undefined && xVal !== null ? String(xVal) : "",
          y_val: yVal === null || yVal === undefined || yVal === "" ? NaN : Number(yVal),
        };
      });
      if (normalizedRows.some((row) => !Number.isFinite(row.y_val))) {
        commit({ status: "error", message: "Les valeurs du graphique doivent être numériques." });
        return;
      }
      if (sort) {
        normalizedRows.sort((a, b) => (sort === "asc" ? a.y_val - b.y_val : b.y_val - a.y_val));
      }
      const rows = limit ? normalizedRows.slice(0, limit) : normalizedRows;
      const spec = buildSpec(
        resolvedChartType,
        x || "label",
        y || "value",
        aggregate,
        title,
        filterDefs,
        limit,
        sort,
      );
      const option = buildOption(spec, rows);
      if (!option) {
        commit({ status: "error", message: "Aucune donnée à afficher." });
        return;
      }
      commit({ status: "ok", option, rows, spec, sql: "-- données fournies" });
      return;
    }

    if (!tableName) {
      commit({ status: "error", message: "Aucun jeu de données actif." });
      return;
    }
    if (!x || !y) {
      commit({ status: "error", message: "Champs manquants pour le graphique." });
      return;
    }

    // Resolve exact column names (case-insensitive) against dataset.columns
    let actualX = x;
    let actualY = y;
    if (dataset?.columns && dataset.columns.length > 0) {
      const matchX = dataset.columns.find((c) => c.name.toLowerCase() === x.toLowerCase());
      const matchY = dataset.columns.find((c) => c.name.toLowerCase() === y.toLowerCase());

      if (!matchX || !matchY) {
        const missing = !matchX ? x : y;
        const available = dataset.columns
          .map((c) => c.name)
          .slice(0, 8)
          .join(", ");
        commit({
          status: "error",
          message: `La colonne « ${missing} » n'existe pas dans la table "${dataset.name || tableName}". Colonnes disponibles : ${available}${dataset.columns.length > 8 ? "…" : ""}`,
        });
        return;
      }
      actualX = matchX.name;
      actualY = matchY.name;
    }

    const spec = buildSpec(
      resolvedChartType,
      actualX,
      actualY,
      aggregate,
      title,
      filterDefs,
      limit,
      sort,
    );
    let sql: string;
    try {
      sql = buildSQL(spec, tableName);
    } catch (error) {
      commit({ status: "error", message: errorMessage(error) });
      return;
    }

    commit({ status: "loading" });
    void runReadOnlyQuery(sql)
      .then((rows) => {
        const option = buildOption(spec, rows);
        if (!option) {
          commit({ status: "error", message: "Aucune donnée à afficher." });
          return;
        }
        commit({ status: "ok", option, rows, spec, sql });
      })
      .catch((error) => {
        commit({ status: "error", message: errorMessage(error) });
      });
  }, [
    tableName,
    dataset,
    resolvedChartType,
    x,
    y,
    aggregate,
    title,
    filterDefs,
    part.rows,
    part.limit,
    part.sort,
  ]);

  const interactiveOption = useMemo(() => {
    if (state.status !== "ok" || !state.option) return null;
    const opt = state.option as Record<string, unknown>;
    const series = Array.isArray(opt.series)
      ? opt.series.map((s) =>
          typeof s === "object" && s !== null
            ? { ...(s as Record<string, unknown>), cursor: "pointer" }
            : s,
        )
      : opt.series;
    return {
      ...opt,
      series,
    };
  }, [state]);

  if (state.status === "loading") return <ArtifactSkeleton />;
  if (state.status === "error") return <ArtifactError message={state.message} />;

  const { option, rows, spec, sql } = state;
  const sourceBadge = part.sourceKind ? getChartSourceBadge(part.sourceKind) : null;

  const handleChartClick = (params: {
    name?: string;
    value?: unknown;
    seriesName?: string;
    data?: Record<string, unknown>;
  }) => {
    let name = "";
    let valStr = "";

    if (params.name) {
      name = String(params.name);
    } else if (Array.isArray(params.value)) {
      name = String(params.value[0]);
    } else if (params.data && typeof params.data === "object") {
      name = String(params.data.name ?? (x ? params.data[x] : "") ?? "");
    }

    if (Array.isArray(params.value)) {
      valStr = formatMetricValue(params.value[1] ?? params.value[0]);
    } else if (params.value !== undefined && params.value !== null) {
      valStr = formatMetricValue(params.value);
    } else if (params.data && typeof params.data === "object") {
      valStr = formatMetricValue(params.data.value ?? (y ? params.data[y] : "") ?? "");
    }

    if (!name && !valStr) return;
    setSelectedPoint({ name: name || String(valStr), value: valStr });
  };

  return (
    <Artifact className="mb-4 border-ai/30 shadow-xs">
      <ArtifactHeader className="items-start px-3 py-2">
        <div className="flex min-w-0 items-start gap-2">
          <BarChart3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-ai" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <ArtifactTitle className="truncate">{title}</ArtifactTitle>
              {sourceBadge ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "h-4.5 px-1.5 py-0 text-[10px] font-medium shadow-xs",
                    SOURCE_BADGE_CLASS[sourceBadge.tone],
                  )}
                >
                  {sourceBadge.labelFr}
                </Badge>
              ) : null}
              <Badge
                variant="outline"
                className="h-4.5 gap-1 border-ai/40 bg-ai/10 px-1.5 py-0 text-[10px] font-medium text-ai shadow-xs"
              >
                <Sparkles className="size-2.5 text-ai animate-pulse" />
                Chat-with-Chart
              </Badge>
            </div>
            <ArtifactDescription className={cn("truncate font-mono text-[11px]")}>
              {provenanceLine(x, y, aggregate ?? "none")}
              {filterDefs.length > 0 && ` · ${filterDefs.length} filtre(s) actif(s)`}
            </ArtifactDescription>
          </div>
        </div>
        <ArtifactActions>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setShowData((visible) => !visible)}
            aria-pressed={showData}
          >
            Données
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label="Exporter en PNG"
            title="Exporter en PNG"
            onClick={() => {
              const chart = chartRef.current?.getEchartsInstance();
              if (!chart) return;
              const link = document.createElement("a");
              link.href = chart.getDataURL({
                type: "png",
                pixelRatio: 2,
                backgroundColor: "#ffffff",
              });
              link.download = `${title || "graphique"}.png`;
              link.click();
            }}
          >
            <Download className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={() =>
              openCanvas({
                kind: "chart",
                title,
                chartType,
                x,
                y,
                aggregate: aggregate ?? "none",
                datasetId: part.datasetId,
                limit: part.limit,
                sort: part.sort,
                rows: state.status === "ok" ? state.rows : part.rows,
              })
            }
            title="Agrandir dans le Canvas latéral"
          >
            <Maximize2 className="size-3.5" />
            <span className="hidden sm:inline">Canvas</span>
          </Button>
          <PinChartButton
            key={JSON.stringify([spec, rows, tableName])}
            rows={rows}
            spec={spec}
            sql={sql}
            tableName={tableName}
            title={title}
          />
        </ArtifactActions>
      </ArtifactHeader>
      <ArtifactContent className="p-3">
        <div className="relative w-full">
          <ReactECharts
            ref={chartRef}
            echarts={echarts}
            option={interactiveOption ?? option}
            style={{ height: CHART_HEIGHT, width: "100%" }}
            onEvents={{
              click: handleChartClick,
            }}
            notMerge
            lazyUpdate
          />
        </div>

        {showData && (
          <div className="mt-3 max-h-64 overflow-auto rounded-md border border-border">
            <table className="w-full text-left text-xs">
              <caption className="p-2 text-left text-muted-foreground">
                {rows.length} résultats affichés ·{" "}
                {part.rows ? "Données Fournies" : (dataset?.name ?? tableName)}
              </caption>
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="p-2">
                    {x}
                  </th>
                  <th scope="col" className="p-2">
                    {provenanceLine("", y, aggregate ?? "none").replace(/^ · /, "")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={index} className="border-t border-border">
                    <td className="p-2">{String(row.x_val ?? "")}</td>
                    <td className="p-2 tabular-nums">{formatMetricValue(row.y_val)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!selectedPoint && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-ai/20 bg-ai/5 px-2.5 py-1.5 text-xs">
            <span className="flex items-center gap-1.5 text-foreground/80 text-[11px]">
              <Sparkles className="size-3 text-ai shrink-0" />
              <span>Cliquez sur une valeur pour l’explorer</span>
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-5 text-[10px] px-1.5 text-ai hover:bg-ai/15"
                onClick={() => {
                  const prompt = `Analyse les grandes tendances et enseignements majeurs de ce graphique "${title}".`;
                  window.dispatchEvent(
                    new CustomEvent("moudir-chat:prefill-composer", {
                      detail: { text: prompt, autoSend: true },
                    }),
                  );
                }}
              >
                <MessageSquare className="size-2.5 mr-1" />
                Analyser tendances
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-5 text-[10px] px-1.5 text-ai hover:bg-ai/15"
                onClick={() => {
                  const prompt = `Y a-t-il des anomalies ou des valeurs atypiques remarquables dans "${title}" ?`;
                  window.dispatchEvent(
                    new CustomEvent("moudir-chat:prefill-composer", {
                      detail: { text: prompt, autoSend: true },
                    }),
                  );
                }}
              >
                <Search className="size-2.5 mr-1" />
                Détecter anomalies
              </Button>
            </div>
          </div>
        )}

        {selectedPoint && (
          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-primary/20 bg-primary/5 p-2.5 text-xs transition-all">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <Sparkles className="size-3.5 text-primary shrink-0" />
                <span>Point sélectionné :</span>
                <span className="font-mono font-semibold text-primary">{selectedPoint.name}</span>
                {selectedPoint.value ? (
                  <span className="text-muted-foreground font-mono">({selectedPoint.value})</span>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="size-5 p-0 text-muted-foreground hover:text-foreground"
                onClick={() => setSelectedPoint(null)}
                aria-label="Fermer"
              >
                <X className="size-3" />
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <Button
                type="button"
                variant="secondary"
                size="xs"
                className="h-6 gap-1 text-[11px] bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                disabled={Boolean(part.rows)}
                title={part.rows ? "Le filtrage nécessite un jeu de données lié." : undefined}
                onClick={() => {
                  if (x) {
                    addFilter({ field: x, value: selectedPoint.name, datasetId: part.datasetId });
                    toast("Filtre appliqué", {
                      description: `${x} = ${selectedPoint.name} appliqué en direct (DuckDB).`,
                    });
                  }
                }}
              >
                <Filter className="size-3 text-primary" />
                Filtrer sur cette valeur
              </Button>

              <Button
                type="button"
                variant="outline"
                size="xs"
                className="h-6 gap-1 text-[11px] bg-background/80 hover:bg-muted"
                onClick={() => {
                  if (onSelectChartPoint) {
                    onSelectChartPoint({
                      resultId: part.resultId ?? "",
                      fieldId: x,
                      value: selectedPoint.name,
                      action: "expliquer",
                    });
                    return;
                  }
                  const prompt = `Explique la valeur de "${selectedPoint.name}" (${selectedPoint.value ? `${y}: ${selectedPoint.value}` : ""}) pour ${y} par rapport aux autres données dans le graphique "${title}".`;
                  window.dispatchEvent(
                    new CustomEvent("moudir-chat:prefill-composer", {
                      detail: { text: prompt, autoSend: true },
                    }),
                  );
                }}
              >
                <MessageSquare className="size-3 text-primary" />
                Expliquer ce pic
              </Button>

              <Button
                type="button"
                variant="outline"
                size="xs"
                className="h-6 gap-1 text-[11px] bg-background/80 hover:bg-muted"
                onClick={() => {
                  if (onSelectChartPoint) {
                    onSelectChartPoint({
                      resultId: part.resultId ?? "",
                      fieldId: x,
                      value: selectedPoint.name,
                      action: "decomposer",
                    });
                    return;
                  }
                  const prompt = `Détaille la répartition et les sous-catégories pour "${selectedPoint.name}".`;
                  window.dispatchEvent(
                    new CustomEvent("moudir-chat:prefill-composer", {
                      detail: { text: prompt, autoSend: true },
                    }),
                  );
                }}
              >
                <BarChart3 className="size-3 text-primary" />
                Explorer les sous-catégories
              </Button>
            </div>
          </div>
        )}
      </ArtifactContent>
    </Artifact>
  );
}
