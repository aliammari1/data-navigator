"use client";

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { Input } from "@dn/ui/input";
import { Label } from "@dn/ui/label";
import {
  AlertCircle,
  AreaChart,
  BarChart3,
  Check,
  Code2,
  Database,
  Download,
  LineChart,
  Loader2,
  PieChart,
  Play,
  RotateCcw,
  Save,
  ScatterChart,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { EChartsOption } from "../echarts-core.js";
import { EChart } from "./EChart.js";

export type ChartType = "bar" | "line" | "area" | "pie" | "scatter";

/** Column metadata the builder offers as axes. */
export interface ChartBuilderColumn {
  name: string;
  type: string;
}

/** Dataset the builder charts: the app dataset store's record satisfies it. */
export interface ChartBuilderDataset {
  id: string;
  name: string;
  tableName: string;
  viewName: string;
  rowCount: number;
  columns: ChartBuilderColumn[];
}

/** Chart persisted to the host's saved-charts list. */
export interface ChartBuilderSavedChart {
  id: string;
  datasetId: string;
  title: string;
  type: ChartType;
  config: Record<string, unknown>;
  createdAt: string;
}

/** Host dependencies injected into `ChartBuilderScreen`; the package owns no store of its own. */
export interface ChartBuilderPorts {
  datasets: ChartBuilderDataset[];
  activeDatasetId: string | null;
  runReadOnlyQuery(sql: string): Promise<Record<string, unknown>[]>;
  saveChart(chart: ChartBuilderSavedChart): void;
  openApp(appId: string, options?: { props?: Record<string, unknown> }): void;
  askMoudir(prompt: string): void;
}

export interface ChartBuilderScreenProps {
  initialDatasetId?: string;
  ports: ChartBuilderPorts;
}

export function ChartBuilderScreen({ initialDatasetId, ports }: ChartBuilderScreenProps) {
  const { datasets, activeDatasetId, saveChart, openApp, runReadOnlyQuery, askMoudir } = ports;

  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(() => {
    if (initialDatasetId && datasets.some((d) => d.id === initialDatasetId))
      return initialDatasetId;
    if (activeDatasetId && datasets.some((d) => d.id === activeDatasetId)) return activeDatasetId;
    return datasets[0]?.id || "";
  });

  const currentDataset = useMemo(() => {
    return datasets.find((d) => d.id === selectedDatasetId) || datasets[0] || null;
  }, [datasets, selectedDatasetId]);

  const [chartType, setChartType] = useState<ChartType>("bar");
  const [chartTitle, setChartTitle] = useState("");
  const [xCol, setXCol] = useState<string>("");
  const [yCol, setYCol] = useState<string>("");
  const [agg, setAgg] = useState<"SUM" | "AVG" | "COUNT" | "MAX" | "MIN" | "NONE">("SUM");
  const [sortOrder, setSortOrder] = useState<"DESC" | "ASC">("DESC");
  const [limit, setLimit] = useState<number>(20);

  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryRows, setQueryRows] = useState<Record<string, unknown>[]>([]);
  const [generatedSql, setGeneratedSql] = useState<string>("");
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Initialize columns when dataset changes
  useEffect(() => {
    if (!currentDataset) return;
    const cols = currentDataset.columns;
    if (cols.length > 0) {
      // Pick first string/date for X, first number for Y
      const candidateX = cols.find((c) => c.type === "string" || c.type === "date") || cols[0];
      const candidateY = cols.find((c) => c.type === "number") || cols[1] || cols[0];
      setXCol(candidateX.name);
      setYCol(candidateY.name);
      setChartTitle(`${candidateY.name} par ${candidateX.name}`);
    }
  }, [currentDataset]);

  const buildQuery = useCallback(() => {
    if (!currentDataset || !xCol || !yCol) return "";
    const tableName =
      currentDataset.viewName ||
      currentDataset.tableName ||
      currentDataset.id ||
      currentDataset.name ||
      "transactions";

    if (agg === "NONE" || chartType === "scatter") {
      return `SELECT "${xCol}" AS x_dim, "${yCol}" AS y_val FROM "${tableName}" WHERE "${xCol}" IS NOT NULL AND "${yCol}" IS NOT NULL LIMIT ${limit};`;
    }

    if (agg === "COUNT") {
      return `SELECT "${xCol}" AS x_dim, COUNT(*) AS y_val FROM "${tableName}" WHERE "${xCol}" IS NOT NULL GROUP BY "${xCol}" ORDER BY y_val ${sortOrder} LIMIT ${limit};`;
    }

    return `SELECT "${xCol}" AS x_dim, ${agg}("${yCol}") AS y_val FROM "${tableName}" WHERE "${xCol}" IS NOT NULL AND "${yCol}" IS NOT NULL GROUP BY "${xCol}" ORDER BY y_val ${sortOrder} LIMIT ${limit};`;
  }, [currentDataset, xCol, yCol, agg, chartType, sortOrder, limit]);

  const executeChartQuery = useCallback(async () => {
    const sql = buildQuery();
    if (!sql) return;
    setGeneratedSql(sql);
    setRunning(true);
    setError(null);
    try {
      const rows = await runReadOnlyQuery(sql);
      setQueryRows(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'exécution de la requête.");
      setQueryRows([]);
    } finally {
      setRunning(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    if (xCol && yCol) {
      void executeChartQuery();
    }
  }, [xCol, yCol, executeChartQuery]);

  // Build ECharts option
  const echartOption = useMemo(() => {
    if (!queryRows.length) return {};

    const xData = queryRows.map((r) => String(r.x_dim ?? ""));
    const yData = queryRows.map((r) => Number(r.y_val ?? 0));

    const titleText = chartTitle.trim() || `${yCol} par ${xCol}`;

    if (chartType === "pie") {
      return {
        title: {
          text: titleText,
          left: "center",
          textStyle: { fontSize: 14, fontWeight: "normal" },
        },
        tooltip: {
          trigger: "item",
          formatter: "{b}: {c} ({d}%)",
        },
        series: [
          {
            name: titleText,
            type: "pie",
            radius: ["35%", "70%"],
            avoidLabelOverlap: true,
            itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 1 },
            data: xData.map((label, idx) => ({ name: label, value: yData[idx] })),
          },
        ],
      };
    }

    if (chartType === "scatter") {
      return {
        title: {
          text: titleText,
          left: "center",
          textStyle: { fontSize: 14, fontWeight: "normal" },
        },
        tooltip: { trigger: "item" },
        xAxis: { type: "value", name: xCol },
        yAxis: { type: "value", name: yCol },
        series: [
          {
            type: "scatter",
            symbolSize: 8,
            data: queryRows.map((r) => [Number(r.x_dim ?? 0), Number(r.y_val ?? 0)]),
          },
        ],
      };
    }

    return {
      title: {
        text: titleText,
        left: "center",
        textStyle: { fontSize: 14, fontWeight: "normal" },
      },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
      },
      grid: { left: "3%", right: "4%", bottom: "10%", containLabel: true },
      xAxis: {
        type: "category",
        data: xData,
        axisLabel: { interval: 0, rotate: xData.length > 8 ? 30 : 0 },
      },
      yAxis: { type: "value" },
      series: [
        {
          name: yCol,
          type: chartType === "area" ? "line" : chartType,
          data: yData,
          smooth: chartType === "line" || chartType === "area",
          areaStyle: chartType === "area" ? { opacity: 0.25 } : undefined,
          itemStyle: { borderRadius: chartType === "bar" ? [4, 4, 0, 0] : 0 },
        },
      ],
    };
  }, [queryRows, chartTitle, chartType, xCol, yCol]);

  const handleSaveChart = () => {
    if (!currentDataset) return;
    const id = crypto.randomUUID();
    saveChart({
      id,
      datasetId: currentDataset.id,
      title: chartTitle.trim() || `${yCol} par ${xCol}`,
      type: chartType,
      config: { xCol, yCol, agg, limit, sortOrder },
      createdAt: new Date().toISOString(),
    });
    setSavedSuccess(true);
    toast.success("Graphique enregistré dans vos favoris !");
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleAskMoudir = () => {
    const prompt = `Voici une analyse graphique basée sur le jeu de données "${currentDataset?.name}". Titre : ${chartTitle}. Colonne X: ${xCol}, Colonne Y: ${yCol}, Agrégation: ${agg}. Peux-tu analyser les tendances et interpréter les résultats ?`;
    askMoudir(prompt);
  };

  if (!currentDataset) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-6 text-center text-muted-foreground">
        <BarChart3 className="size-12 stroke-1 text-muted-foreground/40 mb-3" />
        <h2 className="text-base font-semibold text-foreground">Créez votre premier graphique</h2>
        <p className="max-w-sm text-sm leading-relaxed mt-1">
          Importez un fichier, puis choisissez les colonnes à comparer dans le graphique.
        </p>
        <Button size="sm" className="mt-4" onClick={() => openApp("upload")}>
          Importer des données
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      {/* ── Top Header ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500">
            <BarChart3 className="size-4.5" />
          </span>
          <div>
            <h1 className="text-sm font-semibold leading-tight">Graphiques & Visualisations</h1>
            <p className="text-[11px] text-muted-foreground">
              Créez des graphiques interactifs directement connectés au moteur DuckDB
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={handleSaveChart}
          >
            {savedSuccess ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Save className="size-3.5" />
            )}
            <span className="hidden sm:inline">Enregistrer</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs text-primary"
            onClick={handleAskMoudir}
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">Demander à Moudir</span>
          </Button>
        </div>
      </header>

      {/* ── Main Layout: Sidebar controls + Preview ── */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[20rem_minmax(0,1fr)]">
        {/* Left: Configuration Panel */}
        <div className="border-r border-border bg-muted/20 p-4 space-y-4 overflow-y-auto">
          {/* Dataset Selector */}
          <div className="space-y-1.5">
            <Label className="text-xs">Jeu de données</Label>
            <select
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.rowCount} lig.)
                </option>
              ))}
            </select>
          </div>

          {/* Chart Type Selector */}
          <div className="space-y-1.5">
            <Label className="text-xs">Type de graphique</Label>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: "bar", icon: BarChart3, label: "Barres" },
                  { id: "line", icon: LineChart, label: "Ligne" },
                  { id: "area", icon: AreaChart, label: "Aire" },
                  { id: "pie", icon: PieChart, label: "Secteurs" },
                  { id: "scatter", icon: ScatterChart, label: "Points" },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setChartType(t.id)}
                    title={t.label}
                    className={`flex flex-col items-center justify-center p-2 rounded-md border text-xs transition-colors ${
                      chartType === t.id
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="size-4" />
                    <span className="mt-1 text-[10px]">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <Label className="text-xs">Titre du graphique</Label>
            <Input
              type="text"
              placeholder="Ex: Montant total par canal"
              value={chartTitle}
              onChange={(e) => setChartTitle(e.target.value)}
              className="h-8 text-xs bg-background"
            />
          </div>

          {/* X Axis */}
          <div className="space-y-1.5">
            <Label className="text-xs">Axe X (Catégorie / Dimension)</Label>
            <select
              value={xCol}
              onChange={(e) => setXCol(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
            >
              {currentDataset.columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>

          {/* Y Axis */}
          <div className="space-y-1.5">
            <Label className="text-xs">Axe Y (Métrique / Valeur)</Label>
            <select
              value={yCol}
              onChange={(e) => setYCol(e.target.value)}
              className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
            >
              {currentDataset.columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.type})
                </option>
              ))}
            </select>
          </div>

          {/* Aggregation */}
          {chartType !== "scatter" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Agrégation</Label>
              <select
                value={agg}
                onChange={(e) => setAgg(e.target.value as typeof agg)}
                className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
              >
                <option value="SUM">Somme (SUM)</option>
                <option value="AVG">Moyenne (AVG)</option>
                <option value="COUNT">Nombre d'occurrences (COUNT)</option>
                <option value="MAX">Maximum (MAX)</option>
                <option value="MIN">Minimum (MIN)</option>
                <option value="NONE">Aucune (Brut)</option>
              </select>
            </div>
          )}

          {/* Limit & Order */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Limite</Label>
              <select
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
              >
                <option value={10}>Top 10</option>
                <option value={20}>Top 20</option>
                <option value={50}>Top 50</option>
                <option value={100}>Top 100</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Ordre</Label>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as "DESC" | "ASC")}
                className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
              >
                <option value="DESC">Décroissant</option>
                <option value="ASC">Croissant</option>
              </select>
            </div>
          </div>
        </div>

        {/* Right: Live Visualizer */}
        <div className="flex flex-col min-h-0 p-6 overflow-auto">
          {running ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
              Génération du graphique…
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0" />
              {error}
            </div>
          ) : queryRows.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
              Aucune donnée à afficher. Essayez d'autres colonnes ou une autre agrégation.
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0 space-y-4">
              <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                <EChart option={echartOption as EChartsOption} height={420} />
              </div>

              {/* SQL Info */}
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                <div className="flex items-center justify-between mb-1 text-[11px] font-semibold text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Code2 className="size-3.5" />
                    Requête DuckDB générée
                  </span>
                  <span>{queryRows.length} points de données</span>
                </div>
                <code className="block font-mono text-[11px] text-foreground/80 break-all">
                  {generatedSql}
                </code>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
