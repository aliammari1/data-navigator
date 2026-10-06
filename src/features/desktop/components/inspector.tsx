"use client";

import { Check, Columns3, Gauge, Table, Terminal } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useMemo, useRef, useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTablePreview } from "@/core/queries/duckdb";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { useSelection } from "@/features/desktop/core/context-bus";
import { askMoudir } from "@/features/desktop/core/moudir-bridge";
import {
  copyToClipboard,
  exportDatasetToCsv,
  exportDatasetToJson,
} from "@/features/desktop/lib/data-exporter";
import { useDesktopActions, useInspectorDockSide } from "@/features/desktop/store/desktop-store";
import { extractTemporalInfo } from "@/features/folders/lib/date-organizer";
import { useAI } from "@/platform/ai/provider/use-ai";
import {
  EmptyState,
  formatMetaValue,
  InspectorDataPanel,
  InspectorHeader,
  InspectorIdentityCard,
  InspectorOverviewPanel,
  InspectorProfilingPanel,
  type InspectorProps,
  type InspectorTab,
  InspectorToolsPanel,
  KIND_LABEL,
  TabButton,
} from "./inspector/index";

export type { InspectorProps, InspectorTab };

export function Inspector({
  open,
  onClose,
  dockSide: dockSideProp,
  onToggleDockSide,
}: InspectorProps) {
  const selection = useSelection();
  const { openApp, toggleInspectorDockSide } = useDesktopActions();
  const storeDockSide = useInspectorDockSide();
  const dockSide = dockSideProp ?? storeDockSide;
  const ai = useAI();

  const datasets = useDataStore((s) => s.datasets);
  const folders = useFoldersStore((s) => s.folders);
  const datasetFolderMap = useFoldersStore((s) => s.datasetFolderMap);

  const [activeTab, setActiveTab] = useState<InspectorTab>("overview");
  const [isWide, setIsWide] = useState(false);
  const [columnSearch, setColumnSearch] = useState("");
  const [explanation, setExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const hasSelection = selection.kind !== null;
  const title = selection.label ?? selection.id ?? "Sélection";
  const kindLabel = selection.kind ? KIND_LABEL[selection.kind] : "";

  // Look up dataset entity when selection is a dataset
  const datasetEntity = useMemo(() => {
    if (selection.kind !== "dataset" || !selection.id) return null;
    return datasets.find((d) => d.id === selection.id || d.name === selection.label) ?? null;
  }, [selection, datasets]);

  // Preview rows for data tab
  const tableNameForPreview = datasetEntity?.name ?? datasetEntity?.id ?? null;
  const { data: previewRows, isLoading: previewLoading } = useTablePreview(tableNameForPreview, 10);

  // Look up folder entity and contained items when selection is a folder
  const folderData = useMemo(() => {
    if (selection.kind !== "folder" || !selection.id) return null;
    const folder = folders.find((f) => f.id === selection.id) ?? null;
    const containedDatasets = datasets.filter((d) => datasetFolderMap[d.id] === selection.id);
    const totalSize = containedDatasets.reduce((acc, d) => acc + (d.sizeBytes || 0), 0);
    const totalRows = containedDatasets.reduce((acc, d) => acc + (d.rowCount || 0), 0);
    return { folder, count: containedDatasets.length, totalSize, totalRows };
  }, [selection, folders, datasets, datasetFolderMap]);

  // Temporal analysis for datasets
  const temporal = useMemo(() => {
    if (!datasetEntity) return null;
    try {
      const info = extractTemporalInfo(datasetEntity);
      if (info.confidence !== "none") return info;
      return null;
    } catch {
      return null;
    }
  }, [datasetEntity]);

  const metaEntries = useMemo(() => {
    if (!selection.meta) return [];
    return Object.entries(selection.meta).filter(([, value]) => value !== undefined);
  }, [selection.meta]);

  const selectionPrompt = useMemo(() => {
    const parts = [`${kindLabel} « ${title} »`.trim()];
    if (selection.id && selection.id !== title) parts.push(`(id: ${selection.id})`);
    for (const [key, value] of metaEntries.slice(0, 8)) {
      parts.push(`${key}: ${formatMetaValue(value)}`);
    }
    return parts.join(", ");
  }, [kindLabel, title, selection.id, metaEntries]);

  // Column types breakdown
  const colTypesSummary = useMemo(() => {
    if (!datasetEntity?.columns?.length) return null;
    const counts: Record<string, number> = {};
    for (const col of datasetEntity.columns) {
      counts[col.type] = (counts[col.type] || 0) + 1;
    }
    return counts;
  }, [datasetEntity]);

  // Filtered columns for profiling tab
  const filteredColumns = useMemo(() => {
    if (!datasetEntity?.columns) return [];
    if (!columnSearch.trim()) return datasetEntity.columns;
    const q = columnSearch.toLowerCase();
    return datasetEntity.columns.filter(
      (c) => c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q),
    );
  }, [datasetEntity, columnSearch]);

  const handleAskMoudir = useCallback(
    (customPrompt?: string) => {
      const prompt =
        customPrompt ??
        (datasetEntity
          ? `Analyse le jeu de données « ${datasetEntity.name} » et présente une synthèse complète de ses données.`
          : `Analyse ${selectionPrompt}.`);

      const isFile = selection.kind === "file";
      const fileObj =
        isFile && selection.id
          ? {
              id: selection.id,
              name: selection.label || "Document",
              url:
                (selection.meta?.dataUrl as string | undefined) ??
                (selection.meta?.url as string | undefined),
              format:
                (selection.meta?.kind as string | undefined) ??
                (selection.meta?.format as string | undefined),
              metadata: selection.meta?.metadata as Record<string, unknown> | undefined,
            }
          : undefined;

      askMoudir(prompt, {
        datasetId: datasetEntity?.id ?? (selection.kind === "dataset" ? selection.id : undefined),
        file: fileObj,
        openApp,
      });
    },
    [
      datasetEntity,
      selectionPrompt,
      selection.kind,
      selection.id,
      selection.label,
      selection.meta,
      openApp,
    ],
  );

  const explain = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setExplaining(true);
    setExplainError(null);
    setExplanation(null);

    try {
      const result = await ai.generate({
        system:
          "Tu es un analyste expert de données et télécom. Réponds en français, en 2 ou 3 phrases percutantes, précises et sans jargon.",
        prompt: `Explique la portée métier de ${selectionPrompt} et quels indicateurs méritent une attention immédiate.`,
        maxTokens: 250,
        temperature: 0.3,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setExplanation(result.text.trim());
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setExplainError(err instanceof Error ? err.message : "L'analyse a échoué.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setExplaining(false);
    }
  }, [ai, selectionPrompt]);

  const copyExplanation = useCallback(() => {
    if (!explanation) return;
    navigator.clipboard.writeText(explanation);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [explanation]);

  const handleExportCsv = async () => {
    if (!datasetEntity) return;
    try {
      await exportDatasetToCsv(datasetEntity.name, `${datasetEntity.name}.csv`);
      setExportNotice("Fichier CSV téléchargé avec succès");
      setTimeout(() => setExportNotice(null), 3000);
    } catch {
      setExportNotice("Erreur lors de l'export CSV");
      setTimeout(() => setExportNotice(null), 3000);
    }
  };

  const handleExportJson = async () => {
    if (!datasetEntity) return;
    try {
      await exportDatasetToJson(datasetEntity.name, `${datasetEntity.name}.json`);
      setExportNotice("Fichier JSON téléchargé avec succès");
      setTimeout(() => setExportNotice(null), 3000);
    } catch {
      setExportNotice("Erreur lors de l'export JSON");
      setTimeout(() => setExportNotice(null), 3000);
    }
  };

  const handleCopySql = async () => {
    if (!datasetEntity) return;
    const sql = `SELECT * FROM "${datasetEntity.name}" LIMIT 25;`;
    await copyToClipboard(sql);
    setExportNotice("Requête SQL copiée dans le presse-papier");
    setTimeout(() => setExportNotice(null), 3000);
  };

  const handleOpenSqlRunner = () => {
    if (!datasetEntity) return;
    openApp("sql-runner", {
      props: {
        initialDatasetId: datasetEntity.id,
        initialQuery: `SELECT * FROM "${datasetEntity.name}" LIMIT 25;`,
      },
    });
  };

  const handleAnalyzeColumnSql = (columnName: string) => {
    if (!datasetEntity) return;
    openApp("sql-runner", {
      props: {
        initialDatasetId: datasetEntity.id,
        initialQuery: `SELECT "${columnName}", COUNT(*) AS total FROM "${datasetEntity.name}" GROUP BY "${columnName}" ORDER BY total DESC LIMIT 15;`,
      },
    });
  };

  const isLeft = dockSide === "left";

  return (
    <motion.aside
      aria-hidden={!open}
      initial={false}
      animate={{
        x: open ? 0 : isLeft ? "calc(-100% - 24px)" : "calc(100% + 24px)",
      }}
      transition={{ type: "spring", stiffness: 360, damping: 36 }}
      style={{
        background: "var(--glass-bg-strong)",
        borderColor: "var(--glass-border)",
        color: "var(--glass-text)",
        boxShadow: "var(--glass-shadow)",
        backdropFilter: "blur(32px) saturate(170%)",
        WebkitBackdropFilter: "blur(32px) saturate(170%)",
      }}
      className={`absolute top-3 ${isLeft ? "left-3" : "right-3"} bottom-3 z-[var(--z-modal)] flex ${isWide ? "w-[480px] md:w-[560px]" : "w-[360px] md:w-[390px]"} flex-col overflow-hidden rounded-2xl border transition-[width] duration-200`}
    >
      {/* Header with Dock Toggle & Window Controls */}
      <InspectorHeader
        isLeft={isLeft}
        isWide={isWide}
        onToggleDockSide={onToggleDockSide ?? toggleInspectorDockSide}
        onToggleWide={() => setIsWide((w) => !w)}
        onClose={onClose}
      />

      {/* Tabs navigation for Datasets */}
      {datasetEntity && (
        <nav
          className="flex shrink-0 items-center border-b px-2 py-1.5"
          style={{ borderColor: "var(--glass-hairline)" }}
        >
          <TabButton
            active={activeTab === "overview"}
            onClick={() => setActiveTab("overview")}
            label="Aperçu"
            icon={<Gauge className="size-3.5" />}
          />
          <TabButton
            active={activeTab === "data"}
            onClick={() => setActiveTab("data")}
            label="Données"
            icon={<Table className="size-3.5" />}
          />
          <TabButton
            active={activeTab === "profiling"}
            onClick={() => setActiveTab("profiling")}
            label="Profilage"
            icon={<Columns3 className="size-3.5" />}
          />
          <TabButton
            active={activeTab === "tools"}
            onClick={() => setActiveTab("tools")}
            label="Outils"
            icon={<Terminal className="size-3.5" />}
          />
        </nav>
      )}

      {/* Status banner for exports/copies */}
      <AnimatePresence>
        {exportNotice && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-2 border-b bg-primary/10 px-4 py-2 text-xs font-medium text-primary"
            style={{ borderColor: "var(--glass-hairline)" }}
          >
            <Check className="size-3.5 shrink-0" />
            <span className="truncate">{exportNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {hasSelection ? (
        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-4 px-3.5 py-3.5">
            {/* Identity Card (always shown) */}
            <InspectorIdentityCard
              kind={selection.kind}
              title={title}
              kindLabel={kindLabel}
              datasetEntity={datasetEntity}
              temporal={temporal}
            />

            {/* TAB 1: OVERVIEW */}
            {(!datasetEntity || activeTab === "overview") && (
              <InspectorOverviewPanel
                datasetEntity={datasetEntity}
                selection={selection}
                colTypesSummary={colTypesSummary}
                folderData={folderData}
                metaEntries={metaEntries}
                explaining={explaining}
                explainError={explainError}
                explanation={explanation}
                copied={copied}
                onExplain={explain}
                onCopyExplanation={copyExplanation}
                onOpenApp={openApp}
                onAskMoudir={handleAskMoudir}
              />
            )}

            {/* TAB 2: LIVE DATA PREVIEW */}
            {datasetEntity && activeTab === "data" && (
              <InspectorDataPanel
                previewLoading={previewLoading}
                previewRows={previewRows}
                onOpenSqlRunner={handleOpenSqlRunner}
              />
            )}

            {/* TAB 3: COLUMN PROFILING */}
            {datasetEntity && activeTab === "profiling" && (
              <InspectorProfilingPanel
                datasetEntity={datasetEntity}
                columnSearch={columnSearch}
                onColumnSearchChange={setColumnSearch}
                filteredColumns={filteredColumns}
                onAnalyzeColumnSql={handleAnalyzeColumnSql}
              />
            )}

            {/* TAB 4: TOOLS & AI */}
            {datasetEntity && activeTab === "tools" && (
              <InspectorToolsPanel
                title={title}
                onExportCsv={handleExportCsv}
                onExportJson={handleExportJson}
                onCopySql={handleCopySql}
                onOpenSqlRunner={handleOpenSqlRunner}
                onAskMoudir={handleAskMoudir}
              />
            )}
          </div>
        </ScrollArea>
      ) : (
        <EmptyState />
      )}
    </motion.aside>
  );
}
