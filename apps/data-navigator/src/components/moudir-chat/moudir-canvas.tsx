import {
  Artifact,
  ArtifactActions,
  ArtifactClose,
  ArtifactContent,
  ArtifactDescription,
  ArtifactHeader,
  ArtifactTitle,
} from "@dn/ai-assistant/ai-elements/artifact";
import { CodeBlock } from "@dn/ai-assistant/ai-elements/code-block";
import { type MoudirArtifact, useMoudirChatStore } from "@dn/ai-assistant/client";
import { ChatChartArtifact, ChatFilterBreadcrumbs } from "@dn/ai-assistant/components";
import { generateExecutivePresentation } from "@dn/ai-assistant/export";
import { copyTextToClipboard } from "@dn/collaboration/crdt";
import {
  BarChart3,
  Check,
  Copy,
  Database,
  Download,
  FileText,
  FolderTree,
  HelpCircle,
  Layers,
  Loader2,
  Play,
  Presentation,
  Sparkles,
  Table as TableIcon,
} from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { toast } from "sonner";
import {
  executeMoudirQuery,
  type MoudirQueryResult,
  saveQueryResultToDesktop,
} from "@/adapters/viz/duckdb-chart-bridge";
import { CanvasFileTree } from "@/components/moudir-chat/canvas-file-tree";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDataStore } from "@/core/stores/data-store";

const DocumentEditorScreen = lazy(() => import("@/adapters/documents/document-editor-screen"));

const documentEditorFallback = (
  <div className="flex h-full items-center justify-center p-6 text-xs text-muted-foreground">
    Chargement de l&apos;éditeur de document…
  </div>
);

export function MoudirCanvas({
  artifact,
  onClose,
}: {
  artifact: MoudirArtifact;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExecutingSql, setIsExecutingSql] = useState(false);
  const [sqlResult, setSqlResult] = useState<MoudirQueryResult | null>(null);
  const [savedCsvFeedback, setSavedCsvFeedback] = useState<string | null>(null);
  const [treeOpen, setTreeOpen] = useState(() => artifact.kind === "workspace");

  const messages = useMoudirChatStore((s) => s.messages);
  const openCanvas = useMoudirChatStore((s) => s.openCanvas);
  const activeDatasetId = useDataStore((s) => s.activeDatasetId);
  const datasets = useDataStore((s) => s.datasets);
  const activeDataset = datasets.find((d) => d.id === activeDatasetId);

  const handleExportPresentation = async () => {
    try {
      setIsExporting(true);
      toast("Génération de la présentation en cours…", {
        description: "Deck exécutif 16:9 au standard McKinsey / BCG avec KPIs et graphiques.",
      });
      await generateExecutivePresentation(messages, {
        title: artifact.title || "Analyse Décisionnelle Moudir",
        datasetName: activeDataset?.name || activeDataset?.tableName,
        rowCount: activeDataset?.rowCount,
      });
      toast.success("Présentation exportée avec succès (.html)");
    } catch (err) {
      console.error(err);
      toast.error("Erreur lors de la génération de la présentation");
    } finally {
      setIsExporting(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await copyTextToClipboard(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      toast.error("Impossible de copier le texte");
    }
  };

  const handleExecuteDuckDB = async (queryText: string) => {
    try {
      setIsExecutingSql(true);
      const tableName = activeDataset?.tableName || "transactions";
      const result = await executeMoudirQuery(queryText, tableName);
      setSqlResult(result);
      if (result.error) {
        toast.error("Erreur d'exécution DuckDB", { description: result.error });
      } else {
        toast.success(`Requête exécutée en ${result.executionTimeMs} ms`, {
          description: `${result.rowCount} lignes retournées depuis DuckDB.`,
        });
      }
    } catch {
      toast.error("Échec de la requête SQL");
    } finally {
      setIsExecutingSql(false);
    }
  };

  const handleSaveCsv = (result: MoudirQueryResult) => {
    try {
      const title = artifact.title || "Requete_Moudir";
      saveQueryResultToDesktop(result, title);
      setSavedCsvFeedback("Résultats exportés en CSV sur le Bureau (#Télécom)");
      setTimeout(() => setSavedCsvFeedback(null), 3500);
      toast.success("CSV enregistré sur le Bureau");
    } catch {
      toast.error("Échec de l'export CSV");
    }
  };

  const getArtifactIcon = () => {
    switch (artifact.kind) {
      case "chart":
        return <BarChart3 className="size-4 text-primary" />;
      case "table":
        return <TableIcon className="size-4 text-primary" />;
      case "sql":
        return <Database className="size-4 text-primary" />;
      case "metric":
        return <Sparkles className="size-4 text-primary" />;
      case "clarification":
        return <HelpCircle className="size-4 text-primary" />;
      case "document":
        return <FileText className="size-4 text-primary" />;
      case "workspace":
        return <FolderTree className="size-4 text-primary" />;
      default:
        return <Layers className="size-4 text-primary" />;
    }
  };

  const getSubtitle = () => {
    switch (artifact.kind) {
      case "chart":
        return `${artifact.chartType} · ${artifact.x} → ${artifact.aggregate}(${artifact.y})`;
      case "sql":
        return artifact.dataset ? `Dataset: ${artifact.dataset}` : "Requête analytique DuckDB";
      case "table":
        return `${artifact.rows.length} lignes · ${artifact.columns.length} colonnes`;
      case "metric":
        return artifact.basis;
      case "clarification":
        return "Demande de clarification";
      case "document":
        return artifact.format
          ? `Document ${artifact.format.toUpperCase()} · Édition & aperçu`
          : "Document Bureau & Catalogue";
      case "workspace":
        return "Catalogue, documents & éditeur";
      default:
        return "";
    }
  };

  return (
    <Artifact className="h-full min-h-0 flex flex-col rounded-none border-0 bg-background shadow-none">
      <ArtifactHeader className="h-13 shrink-0 items-center justify-between border-b border-border bg-card/60 px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-md bg-primary/10 border border-primary/20">
            {getArtifactIcon()}
          </div>
          <div className="min-w-0 flex-1">
            <ArtifactTitle className="truncate font-semibold text-sm leading-tight text-foreground">
              {artifact.title}
            </ArtifactTitle>
            <ArtifactDescription className="truncate text-xs text-muted-foreground font-mono">
              {getSubtitle()}
            </ArtifactDescription>
          </div>
        </div>
        <ArtifactActions className="gap-1.5">
          <Button
            type="button"
            variant={treeOpen ? "secondary" : "ghost"}
            size="xs"
            className="h-6 gap-1 text-[11px] font-medium"
            onClick={() => setTreeOpen((v) => !v)}
            title="Afficher ou masquer l'arborescence du Catalogue et des documents"
          >
            <FolderTree className="size-3" />
            <span>Fichiers</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="h-6 gap-1 text-[11px] font-medium text-foreground hover:bg-muted"
            disabled={isExporting}
            onClick={handleExportPresentation}
            title="Exporter un rapport de présentation exécutif (16:9 Marp HTML)"
          >
            <Presentation className="size-3 text-primary" />
            <span>{isExporting ? "Génération…" : "Export Présentation"}</span>
          </Button>
          <Badge variant="outline" className="text-[10px] capitalize font-medium px-2 py-0.5">
            {artifact.kind}
          </Badge>
          <ArtifactClose onClick={onClose} />
        </ArtifactActions>
      </ArtifactHeader>

      <ChatFilterBreadcrumbs />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {treeOpen ? (
          <aside className="w-56 shrink-0 border-r border-border bg-muted/20">
            <CanvasFileTree
              activeFileId={artifact.kind === "document" ? artifact.fileId : undefined}
              activeExportId={artifact.kind === "document" ? artifact.exportId : undefined}
              onSelectDocument={(doc) =>
                openCanvas({
                  kind: "document",
                  title: doc.title,
                  fileId: doc.fileId,
                  exportId: doc.exportId,
                  format: doc.format,
                })
              }
            />
          </aside>
        ) : null}

        <ArtifactContent
          className={
            artifact.kind === "document"
              ? "flex-1 min-w-0 overflow-hidden p-0"
              : "flex-1 min-w-0 overflow-auto p-4 space-y-4"
          }
        >
          {artifact.kind === "chart" ? (
            <div className="rounded-xl border border-border/60 bg-card p-2 shadow-xs">
              <ChatChartArtifact
                part={{
                  kind: "chart",
                  chartType: artifact.chartType,
                  x: artifact.x,
                  y: artifact.y,
                  aggregate: artifact.aggregate,
                  title: artifact.title,
                  datasetId: artifact.datasetId,
                  limit: artifact.limit,
                  sort: artifact.sort,
                  rows: artifact.rows,
                }}
              />
            </div>
          ) : artifact.kind === "metric" ? (
            <div className="rounded-2xl border border-border/80 bg-gradient-to-b from-card to-card/50 p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                  Indicateur Clé
                </span>
                <Badge variant="secondary" className="text-[11px]">
                  Synthèse
                </Badge>
              </div>
              <div className="mt-3 flex items-baseline gap-3">
                <p className="text-4xl font-extrabold tracking-tight text-foreground tabular-nums">
                  {artifact.value}
                </p>
                {artifact.delta ? (
                  <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    {artifact.delta}
                  </span>
                ) : null}
              </div>
              <div className="mt-4 border-t border-border/50 pt-3">
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Base de calcul : </span>
                  {artifact.basis}
                </p>
              </div>
            </div>
          ) : artifact.kind === "sql" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-medium text-muted-foreground">
                    SQL DuckDB
                  </span>
                  {activeDataset && (
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {activeDataset.tableName || activeDataset.name}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    className="h-7 text-xs gap-1.5 bg-orange-600 hover:bg-orange-700 text-white"
                    data-testid="execute-sql-btn"
                    disabled={isExecutingSql}
                    onClick={() => handleExecuteDuckDB(artifact.query)}
                  >
                    {isExecutingSql ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Play className="size-3.5 fill-current" />
                    )}
                    <span>{isExecutingSql ? "Exécution…" : "Exécuter dans DuckDB"}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    onClick={() => copyText(artifact.query)}
                  >
                    {copied ? (
                      <Check className="size-3.5 text-primary" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    <span>{copied ? "Copié" : "Copier"}</span>
                  </Button>
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border border-border/70">
                <CodeBlock code={artifact.query} language="sql" showLineNumbers />
              </div>

              {/* Execution Telemetry Badges */}
              {sqlResult && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={sqlResult.error ? "destructive" : "secondary"}
                      data-testid="sql-row-count-badge"
                      className="font-mono text-[11px]"
                    >
                      {sqlResult.error ? "Erreur SQL" : `${sqlResult.rowCount} lignes`}
                    </Badge>
                    <Badge
                      variant="outline"
                      data-testid="sql-execution-time-badge"
                      className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                    >
                      ⚡ {sqlResult.executionTimeMs} ms
                    </Badge>
                  </div>
                  {!sqlResult.error && sqlResult.rows.length > 0 && (
                    <Button
                      variant="outline"
                      size="xs"
                      className="h-6 gap-1 text-[11px]"
                      data-testid="sql-export-csv-btn"
                      onClick={() => handleSaveCsv(sqlResult)}
                    >
                      <Download className="size-3" /> Exporter CSV
                    </Button>
                  )}
                </div>
              )}

              {savedCsvFeedback && (
                <div
                  data-testid="sql-export-saved-feedback"
                  className="flex items-center gap-2 rounded-md bg-emerald-50 p-2 text-xs font-medium text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                >
                  <Check className="size-3.5 text-emerald-600" />
                  <span>{savedCsvFeedback}</span>
                </div>
              )}

              {/* Execution Results Table */}
              {sqlResult && !sqlResult.error && sqlResult.rows.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
                  <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
                    <span>Résultats de la requête DuckDB ({sqlResult.rowCount} lignes)</span>
                  </div>
                  <div className="overflow-x-auto max-h-[360px]">
                    <table
                      data-testid="sql-result-table"
                      className="w-full text-left text-xs border-collapse font-mono"
                    >
                      <thead className="sticky top-0 bg-muted/95 backdrop-blur-xs">
                        <tr className="border-b border-border text-muted-foreground font-semibold">
                          {sqlResult.columns.map((col, idx) => (
                            <th key={idx} className="px-3 py-2 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {sqlResult.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-muted/30 transition-colors">
                            {sqlResult.columns.map((col, cIdx) => (
                              <td key={cIdx} className="px-3 py-2 truncate max-w-[240px]">
                                {String(row[col] ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {sqlResult?.error && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  <span className="font-semibold">Erreur d'exécution : </span>
                  <span>{sqlResult.error}</span>
                </div>
              )}
            </div>
          ) : artifact.kind === "table" ? (
            <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
              <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-3 py-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Aperçu des résultats ({artifact.rows.length} lignes)
                </span>
              </div>
              <div className="overflow-x-auto max-h-[500px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-muted/90 backdrop-blur-xs">
                    <tr className="border-b border-border text-muted-foreground font-medium">
                      {artifact.columns.map((col, idx) => (
                        <th key={idx} className="px-3 py-2 font-mono whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40 font-mono">
                    {artifact.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-muted/30 transition-colors">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 truncate max-w-[220px]">
                            {String(cell ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : artifact.kind === "clarification" ? (
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-4">
              <div className="flex items-start gap-2.5">
                <HelpCircle className="size-4.5 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-sm text-foreground">{artifact.question}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Sélectionnez une option pour orienter l'analyse
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {artifact.options.map((opt) => (
                  <Badge
                    key={opt}
                    variant="secondary"
                    className="cursor-pointer px-3 py-1.5 hover:bg-primary/20 transition-colors text-xs"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent("moudir-chat:prefill-composer", {
                          detail: { text: opt, autoSend: true },
                        }),
                      );
                      onClose();
                    }}
                  >
                    {opt}
                  </Badge>
                ))}
              </div>
            </div>
          ) : artifact.kind === "document" ? (
            <div className="h-full w-full min-h-0 overflow-hidden">
              <Suspense fallback={documentEditorFallback}>
                <DocumentEditorScreen
                  key={`${artifact.fileId ?? ""}-${artifact.exportId ?? ""}`}
                  fileId={artifact.fileId}
                  exportId={artifact.exportId}
                />
              </Suspense>
            </div>
          ) : artifact.kind === "workspace" ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-border/70 bg-muted/15 p-8 text-center">
              <FolderTree className="size-8 text-primary/70" />
              <p className="mt-3 text-sm font-medium text-foreground">
                Canvas Documents & Catalogue
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Sélectionnez un document (PDF, PowerPoint, Word, Excel) dans l&apos;arborescence à
                gauche pour l&apos;afficher et l&apos;éditer ici, ou demandez à Moudir d&apos;en
                générer un.
              </p>
            </div>
          ) : null}
        </ArtifactContent>
      </div>
    </Artifact>
  );
}
