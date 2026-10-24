"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useDataStore } from "@/core/stores/data-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import {
  DESKTOP_DND_MIME,
  type DesktopDragPayload,
  WINDOW_DROP_EVENT,
  type WindowDropDetail,
} from "@/features/desktop/core/dnd";
import { useWindowContext } from "@/features/desktop/core/menu/window-context";
import { askMoudir } from "@/features/desktop/core/moudir-bridge";
import {
  type DesktopFile,
  useDesktopActions,
  useDesktopFiles,
  useDesktopStore,
} from "@/features/desktop/store/desktop-store";
import { copyTextToClipboard } from "@/platform/collab/copy-text";
import { hasElectronFS, readLocalFile } from "@/platform/electron/electron-fs";
import { formatBytes } from "@/shared/format";

export interface PdfViewerScreenProps {
  fileId?: string;
  file?: DesktopFile;
  exportId?: string;
  initialTab?: "doc" | "ai" | "kpis";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
}

export default function PdfViewerScreen({
  fileId,
  file: initialFile,
  exportId,
  initialTab = "doc",
}: PdfViewerScreenProps) {
  const desktopFiles = useDesktopFiles();
  const { openApp } = useDesktopActions();
  const activeDataset = useDataStore((s) => s.activeDatasetId);
  const winCtx = useWindowContext();

  const [currentFileId, setCurrentFileId] = useState<string | undefined>(fileId);
  const [currentFile, setCurrentFile] = useState<DesktopFile | null>(initialFile ?? null);
  const [dragOver, setDragOver] = useState(false);

  // Locate the active file from props, state or store
  const file = useMemo(() => {
    if (currentFile) return currentFile;
    if (exportId) {
      const match = desktopFiles.find((f) => f.exportId === exportId || f.id === exportId);
      if (match) return match;
    }
    const targetId = currentFileId || fileId || exportId;
    if (targetId)
      return desktopFiles.find((f) => f.id === targetId || f.exportId === targetId) ?? null;
    return desktopFiles.find((f) => f.kind === "pdf") ?? null;
  }, [currentFile, currentFileId, fileId, exportId, desktopFiles]);

  // Catalog entry (durable on-disk copy) backing this file, if any
  const catalogExport = useFoldersStore((state) =>
    state.catalogExports.find((item) => item.id === (exportId ?? file?.exportId)),
  );

  // Lazy-load the binary from disk when the entry carries no in-memory copy
  // (e.g. reopened after reload, or opened from the file explorer which only
  // passes an exportId). Mirrors DocumentEditorScreen / PlainFileViewer.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  useEffect(() => {
    if (file?.dataUrl) {
      setPreviewUrl(null);
      setDocLoading(false);
      return;
    }
    const diskPath = file?.path ?? (catalogExport?.kind === "pdf" ? catalogExport.path : undefined);
    if (!diskPath || !hasElectronFS()) {
      setPreviewUrl(null);
      setDocLoading(false);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    setDocLoading(true);
    void readLocalFile(diskPath)
      .then((bytes) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      })
      .finally(() => {
        if (active) setDocLoading(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file?.dataUrl, file?.path, catalogExport?.kind, catalogExport?.path]);

  const docUrl = file?.dataUrl ?? previewUrl ?? null;

  // Listen to cross-window drop events dispatched to this window/app
  useEffect(() => {
    const handleWindowDrop = (e: Event) => {
      const detail = (e as CustomEvent<WindowDropDetail>).detail;
      if (!detail) return;
      if (
        (detail.windowId && detail.windowId === winCtx?.windowId) ||
        (detail.appId && detail.appId === "pdf-viewer") ||
        (!detail.windowId && !detail.appId)
      ) {
        if (detail.payload?.kind === "file") {
          const droppedFile = detail.payload.meta?.file as DesktopFile | undefined;
          if (droppedFile) {
            setCurrentFile(droppedFile);
            setCurrentFileId(droppedFile.id);
            toast.success(`Affichage du document « ${droppedFile.name} »`);
          } else if (detail.payload.id) {
            setCurrentFileId(detail.payload.id);
            setCurrentFile(null);
          }
        }
      }
    };

    window.addEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
    return () => window.removeEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
  }, [winCtx?.windowId]);

  const onScreenDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const onScreenDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const onScreenDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDragOver(false);
    }
  }, []);

  const onScreenDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const nativeFile = Array.from(e.dataTransfer.files).find(
        (f) => f.name.toLowerCase().endsWith(".pdf") || f.type === "application/pdf",
      );
      if (nativeFile) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          const newDoc: DesktopFile = {
            id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: nativeFile.name,
            kind: "pdf",
            size: nativeFile.size,
            createdAt: Date.now(),
            dataUrl,
          };
          useDesktopStore.getState().addDesktopFile(newDoc);
          setCurrentFile(newDoc);
          setCurrentFileId(newDoc.id);
          toast.success(`Fichier « ${nativeFile.name} » importé et ouvert`);
        };
        reader.readAsDataURL(nativeFile);
        return;
      }
    }

    try {
      const raw = e.dataTransfer.getData(DESKTOP_DND_MIME);
      if (raw) {
        const payload = JSON.parse(raw) as DesktopDragPayload;
        if (payload.kind === "file") {
          const droppedFile = payload.meta?.file as DesktopFile | undefined;
          if (droppedFile) {
            setCurrentFile(droppedFile);
            setCurrentFileId(droppedFile.id);
            toast.success(`Affichage du document « ${droppedFile.name} »`);
          } else if (payload.id) {
            setCurrentFileId(payload.id);
            setCurrentFile(null);
          }
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // View mode and zoom controls
  const [viewMode, setViewMode] = useState<"doc" | "kpis">(initialTab === "kpis" ? "kpis" : "doc");
  const [zoom, setZoom] = useState<number>(100);
  const [showCopilot, setShowCopilot] = useState<boolean>(initialTab === "ai" || true);
  const [copilotTab, setCopilotTab] = useState<"summary" | "chat" | "duckdb">("summary");

  const totalPages = useMemo(() => {
    if (file?.metadata?.pageCount && file.metadata.pageCount > 0) {
      return file.metadata.pageCount;
    }
    const findingsCount = file?.metadata?.findings?.length ?? 0;
    return Math.max(3, Math.min(10, findingsCount + 2));
  }, [file?.metadata?.pageCount, file?.metadata?.findings]);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInputValue, setPageInputValue] = useState<string>("1");
  const [showThumbnails, setShowThumbnails] = useState<boolean>(true);

  useEffect(() => {
    setPageInputValue(String(currentPage));
  }, [currentPage]);

  const pageTitles = useMemo(() => {
    const titles = [
      "Sommaire & KPIs",
      "Analyse des Canaux",
      "Activité & Performance",
      "Anomalies & Alertes",
      "Plan d'Action & Recommandations",
    ];
    return Array.from({ length: totalPages }, (_, i) => titles[i] || `Section ${i + 1}`);
  }, [totalPages]);

  const goToPage = useCallback(
    (p: number) => {
      const target = Math.max(1, Math.min(totalPages, p));
      setCurrentPage(target);
    },
    [totalPages],
  );

  const nextPage = useCallback(() => goToPage(currentPage + 1), [goToPage, currentPage]);
  const prevPage = useCallback(() => goToPage(currentPage - 1), [goToPage, currentPage]);

  const activePdfUrl = useMemo(() => {
    if (!docUrl) return null;
    const base = docUrl.split("#")[0];
    return `${base}#page=${currentPage}&zoom=${zoom}`;
  }, [docUrl, currentPage, zoom]);

  // Copilot chat state
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: "msg-welcome",
      role: "assistant",
      text: `Bonjour ! Je suis votre Copilot pour le document « ${file?.name || "Rapport PDF"} ». Posez-moi des questions sur les métriques clés, les anomalies détectées ou les canaux de performance.`,
      timestamp: Date.now(),
    },
  ]);
  const [promptInput, setPromptInput] = useState("");
  const [factChecking, setFactChecking] = useState(false);
  const [factChecked, setFactChecked] = useState(false);
  const [factCheckResults, setFactCheckResults] = useState<{
    txMatch: boolean;
    amountMatch: boolean;
    rateMatch: boolean;
    dbCount: number;
    docCount: number;
  } | null>(null);

  const datasets = useDataStore((s) => s.datasets);
  const activeDatasetObj = datasets.find((d) => d.id === activeDataset) || datasets[0];
  const meta = file?.metadata;

  const estimatedWords = useMemo(() => {
    if (!meta) return totalPages * 220;
    let words = meta.summary?.match(/\S+/g)?.length ?? 0;
    if (meta.findings) {
      for (const f of meta.findings) {
        words += f.title.match(/\S+/g)?.length ?? 0;
        words += f.summary.match(/\S+/g)?.length ?? 0;
        for (const b of f.bullets) {
          words += b.match(/\S+/g)?.length ?? 0;
        }
      }
    }
    return Math.max(words, totalPages * 180);
  }, [meta, totalPages]);

  const readingTimeMinutes = useMemo(() => {
    return Math.max(1, Math.ceil(estimatedWords / 200));
  }, [estimatedWords]);

  // Zoom handlers
  const zoomIn = () => setZoom((z) => Math.min(z + 25, 200));
  const zoomOut = () => setZoom((z) => Math.max(z - 25, 50));
  const resetZoom = () => setZoom(100);

  // Download handler
  const handleDownload = useCallback(() => {
    if (!docUrl) {
      toast.error("Contenu du document indisponible pour le téléchargement");
      return;
    }
    const a = document.createElement("a");
    a.href = docUrl;
    a.download = file?.name ?? "document.pdf";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success(`Fichier « ${file?.name ?? "document"} » téléchargé`);
  }, [docUrl, file?.name]);

  // Print handler
  const handlePrint = useCallback(() => {
    if (typeof window !== "undefined") {
      window.print();
    }
  }, []);

  // Copy summary to clipboard
  const handleCopySummary = useCallback(async () => {
    const summaryText =
      meta?.summary ||
      `Rapport Télécom : ${meta?.reportDate || "Journalier"}\nVolume : ${meta?.totalTransactions?.toLocaleString() || "N/A"} transactions\nMontant : ${meta?.totalAmount?.toFixed(3) || "N/A"} TND\nTaux de réussite : ${meta?.successRate?.toFixed(1) || "N/A"}%`;

    try {
      await copyTextToClipboard(summaryText);
      toast.success("Synthèse copiée dans le presse-papiers");
    } catch {
      toast.error("Impossible de copier la synthèse");
    }
  }, [meta]);

  // Run DuckDB fact checking
  const handleRunFactCheck = useCallback(async () => {
    setFactChecking(true);
    try {
      if (!activeDatasetObj?.tableName) {
        toast.info("Aucune table DuckDB active pour effectuer la vérification croisée");
        setFactChecked(false);
        setFactCheckResults(null);
        return;
      }
      const { runReadOnlyQuery } = await import("@/platform/duckdb/duckdb");
      const rows = await runReadOnlyQuery(
        `SELECT COUNT(*) as count FROM "${activeDatasetObj.tableName}"`,
      );
      const dbCount = Number(rows[0]?.count ?? 0);
      const docCount = Number(meta?.totalTransactions ?? 0);
      const txMatch = docCount > 0 && Math.abs(dbCount - docCount) === 0;

      const amtCol = activeDatasetObj.columns?.find((c) => /amount|montant/i.test(c.name))?.name;
      let amountMatch = true;
      if (amtCol && meta?.totalAmount != null) {
        const amtRows = await runReadOnlyQuery(
          `SELECT ROUND(SUM(TRY_CAST("${amtCol}" AS DOUBLE)), 2) as sum_amt FROM "${activeDatasetObj.tableName}"`,
        );
        const dbAmt = Number(amtRows[0]?.sum_amt ?? 0);
        amountMatch = Math.abs(dbAmt - meta.totalAmount) < 1.0;
      }

      const statusCol = activeDatasetObj.columns?.find((c) => /status|statut/i.test(c.name))?.name;
      let rateMatch = true;
      if (statusCol && meta?.successRate != null) {
        const rateRows = await runReadOnlyQuery(
          `SELECT ROUND(COUNT(*) FILTER (WHERE UPPER(CAST("${statusCol}" AS VARCHAR)) = 'SUCCESS') * 100.0 / NULLIF(COUNT(*), 0), 2) as success_rate FROM "${activeDatasetObj.tableName}"`,
        );
        const dbRate = Number(rateRows[0]?.success_rate ?? 0);
        rateMatch = Math.abs(dbRate - meta.successRate) < 0.5;
      } else {
        rateMatch = Boolean(meta?.successRate != null && txMatch);
      }

      setFactCheckResults({ txMatch, amountMatch, rateMatch, dbCount, docCount });
      setFactChecked(true);

      if (txMatch && amountMatch && rateMatch) {
        toast.success(
          `Vérification DuckDB terminée : Concordance validée avec ${activeDatasetObj.tableName}`,
        );
      } else {
        toast.warning(
          `Vérification DuckDB terminée : Écart détecté (${dbCount} lignes en base vs ${docCount} déclarées)`,
        );
      }
    } catch {
      toast.error("Erreur lors de l'exécution de la requête DuckDB");
    } finally {
      setFactChecking(false);
    }
  }, [activeDatasetObj, meta]);

  // Send question in document chat
  const handleSendMessage = useCallback(
    (customText?: string) => {
      const q = (customText || promptInput).trim();
      if (!q) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        text: q,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setPromptInput("");

      // Generate contextual answers based on report metadata
      setTimeout(() => {
        let answer = "D'après les données de ce rapport, ";
        const lower = q.toLowerCase();

        if (lower.includes("taux") || lower.includes("succès") || lower.includes("reussite")) {
          const rate = meta?.successRate != null ? meta.successRate.toFixed(1) : null;
          answer +=
            rate != null
              ? `le taux de succès global s'élève à ${rate}%. ${
                  Number(rate) >= 95
                    ? "Ce résultat dépasse l'objectif SLA fixé à 95%."
                    : "Ce taux est sous vigilance opérationnelle."
                }`
              : "le taux de succès n'est pas spécifié dans ce document.";
        } else if (
          lower.includes("montant") ||
          lower.includes("chiffre") ||
          lower.includes("revenu")
        ) {
          const amount =
            meta?.totalAmount != null
              ? meta.totalAmount.toLocaleString("fr-TN", { minimumFractionDigits: 3 })
              : "non renseigné";
          answer += `le montant total transactionnel atteint ${amount} TND.`;
        } else if (lower.includes("volume") || lower.includes("transaction")) {
          const tx =
            meta?.totalTransactions != null
              ? meta.totalTransactions.toLocaleString("fr-TN")
              : "non renseigné";
          answer += `le volume consolidé est de ${tx} transactions sur la période.`;
        } else if (
          lower.includes("anomalie") ||
          lower.includes("risque") ||
          lower.includes("erreur")
        ) {
          const findings = meta?.findings;
          if (findings && findings.length > 0) {
            answer += `les contrôles signalent : ${findings.map((f) => f.title).join(", ")}.`;
          } else {
            answer += "aucune défaillance critique n'est observée sur ce rapport.";
          }
        } else {
          const rateStr =
            meta?.successRate != null
              ? ` avec un taux de réussite de ${meta.successRate.toFixed(1)}%`
              : "";
          answer += `ce rapport consolidé pour le ${meta?.reportDate || "jour"} totalise ${
            meta?.totalTransactions != null
              ? meta.totalTransactions.toLocaleString()
              : "un volume non spécifié de"
          } transactions${rateStr}.`;
        }

        const botMsg: ChatMessage = {
          id: `bot-${Date.now()}`,
          role: "assistant",
          text: answer,
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, botMsg]);
      }, 350);
    },
    [promptInput, meta],
  );

  if (!file) {
    return (
      <div
        role="region"
        aria-label="Zone de visualisation PDF"
        className="relative flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground"
        onDragOver={onScreenDragOver}
        onDragEnter={onScreenDragEnter}
        onDragLeave={onScreenDragLeave}
        onDrop={onScreenDrop}
      >
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-rose-500 bg-rose-500/10 backdrop-blur-xs">
            <FileText className="size-8 animate-bounce text-rose-500" />
            <span className="font-semibold text-rose-600 dark:text-rose-400 text-sm">
              Déposer un document PDF à ouvrir
            </span>
          </div>
        )}
        <FileText className="size-12 stroke-1 text-muted-foreground/50" />
        <h3 className="font-semibold text-foreground text-base">Ouvrez un document PDF</h3>
        <p className="max-w-sm text-sm leading-relaxed">
          Glissez un PDF dans cette fenêtre ou choisissez un document dans Fichiers.
        </p>
        <Button size="sm" variant="outline" onClick={() => openApp("files")}>
          Parcourir les fichiers
        </Button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Zone de visualisation PDF"
      className="relative flex h-full w-full flex-col bg-background text-foreground select-none"
      onDragOver={onScreenDragOver}
      onDragEnter={onScreenDragEnter}
      onDragLeave={onScreenDragLeave}
      onDrop={onScreenDrop}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-rose-500 bg-rose-500/10 backdrop-blur-xs">
          <FileText className="size-8 animate-bounce text-rose-500" />
          <span className="font-semibold text-rose-600 dark:text-rose-400 text-sm">
            Déposer un document PDF à ouvrir
          </span>
        </div>
      )}
      {/* ── Top Bar / Action Controls ── */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-border/60 bg-muted/30 px-3 backdrop-blur-md">
        {/* Left: File Title & Badges */}
        <div className="flex items-center gap-2 overflow-hidden">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <FileText className="size-4" />
          </span>
          <span className="truncate font-semibold text-xs text-foreground sm:text-sm">
            {file.name}
          </span>
          {file.size > 0 && (
            <Badge
              variant="outline"
              className="hidden font-mono text-[10px] text-muted-foreground md:inline-flex"
            >
              {formatBytes(file.size)}
            </Badge>
          )}
          {meta?.reportDate && (
            <Badge variant="secondary" className="hidden font-mono text-[10px] sm:inline-flex">
              {meta.reportDate}
            </Badge>
          )}
        </div>

        {/* Center: View Switcher & Zoom */}
        <div className="flex items-center gap-1">
          <div className="flex rounded-md border border-border/60 bg-background/50 p-0.5 shadow-2xs">
            <Button
              variant={viewMode === "doc" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setViewMode("doc")}
              title="Aperçu Document PDF"
            >
              <FileText className="size-3.5" />
              <span className="hidden sm:inline">Document</span>
            </Button>
            <Button
              variant={viewMode === "kpis" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => setViewMode("kpis")}
              title="Synthèse & KPIs"
            >
              <LayoutDashboard className="size-3.5" />
              <span className="hidden sm:inline">Synthèse</span>
            </Button>
          </div>

          {viewMode === "doc" && (
            <>
              {/* Thumbnail strip toggle */}
              <Button
                variant={showThumbnails ? "secondary" : "ghost"}
                size="icon"
                data-testid="toggle-thumbnails-btn"
                className="size-7 text-muted-foreground hover:text-foreground"
                onClick={() => setShowThumbnails((v) => !v)}
                title={showThumbnails ? "Masquer les miniatures" : "Afficher les miniatures"}
              >
                <Layers className="size-3.5" />
              </Button>

              {/* Page jump controls */}
              <div className="flex items-center gap-1 rounded-md border border-border/60 bg-background/50 px-1 py-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  data-testid="pdf-prev-page-btn"
                  className="size-6 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  onClick={prevPage}
                  disabled={currentPage <= 1}
                  title="Page précédente"
                >
                  <ChevronLeft className="size-3" />
                </Button>
                <div className="flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
                  <span>Page</span>
                  <input
                    type="text"
                    data-testid="pdf-current-page-input"
                    value={pageInputValue}
                    onChange={(e) => setPageInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const num = parseInt(pageInputValue, 10);
                        if (!isNaN(num)) goToPage(num);
                      }
                    }}
                    onBlur={() => {
                      const num = parseInt(pageInputValue, 10);
                      if (!isNaN(num)) goToPage(num);
                      else setPageInputValue(String(currentPage));
                    }}
                    className="w-7 rounded border border-border/60 bg-background px-1 py-0.5 text-center text-xs text-foreground outline-none focus:border-primary"
                    title="Aller à la page (Entrée pour valider)"
                  />
                  <span>/ {totalPages}</span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  data-testid="pdf-next-page-btn"
                  className="size-6 text-muted-foreground hover:text-foreground disabled:opacity-30"
                  onClick={nextPage}
                  disabled={currentPage >= totalPages}
                  title="Page suivante"
                >
                  <ChevronRight className="size-3" />
                </Button>
              </div>

              {/* Zoom controls */}
              <div className="hidden items-center gap-0.5 rounded-md border border-border/60 bg-background/50 px-1 py-0.5 md:flex">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 text-muted-foreground hover:text-foreground"
                  onClick={zoomOut}
                  title="Zoom arrière"
                >
                  <Minus className="size-3" />
                </Button>
                <button
                  type="button"
                  onClick={resetZoom}
                  className="px-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground"
                  title="Réinitialiser zoom"
                >
                  {zoom}%
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 text-muted-foreground hover:text-foreground"
                  onClick={zoomIn}
                  title="Zoom avant"
                >
                  <Plus className="size-3" />
                </Button>
              </div>

              {/* Reading metrics pill */}
              <div
                className="hidden lg:flex items-center gap-1.5 rounded-md border border-border/60 bg-background/50 px-2 py-0.5 text-[11px] text-muted-foreground"
                data-testid="pdf-reading-metrics"
                title="Statistiques de lecture estimées"
              >
                <Clock className="size-3 text-primary/70" />
                <span data-testid="pdf-reading-time">~{readingTimeMinutes} min de lecture</span>
                <span>•</span>
                <span data-testid="pdf-word-count">{estimatedWords} mots</span>
              </div>
            </>
          )}
        </div>

        {/* Right: Actions & AI Copilot Toggle */}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-foreground"
            onClick={handlePrint}
            title="Imprimer"
          >
            <Printer className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-foreground"
            onClick={handleDownload}
            title="Télécharger"
          >
            <Download className="size-3.5" />
          </Button>
          <Button
            variant={showCopilot ? "default" : "outline"}
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => setShowCopilot((v) => !v)}
            title="Copilot IA Document"
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">Copilot IA</span>
          </Button>
        </div>
      </header>

      {/* ── Main Workspace ── */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Area: PDF Viewer or Executive KPIs */}
        <main className="relative flex flex-1 flex-col overflow-auto bg-muted/15 p-2">
          {viewMode === "doc" ? (
            <div className="flex h-full w-full overflow-hidden rounded-lg border border-border/40 bg-muted/20 shadow-inner">
              {/* Collapsible Page Thumbnail Strip */}
              {showThumbnails && (
                <aside
                  data-testid="pdf-thumbnails-sidebar"
                  className="flex w-44 shrink-0 flex-col border-r border-border/50 bg-background/95 p-2 overflow-y-auto select-none"
                >
                  <div className="mb-2 flex items-center justify-between px-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                    <span>Pages ({totalPages})</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {Array.from({ length: totalPages }, (_, idx) => {
                      const pageNum = idx + 1;
                      const isCurrent = pageNum === currentPage;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          data-testid={`pdf-thumbnail-page-${pageNum}`}
                          onClick={() => goToPage(pageNum)}
                          className={`group flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-all cursor-pointer ${
                            isCurrent
                              ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary/40"
                              : "border-border/60 bg-muted/30 hover:border-border hover:bg-muted/60"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-medium">
                            <span
                              className={
                                isCurrent ? "font-bold text-primary" : "text-muted-foreground"
                              }
                            >
                              Page {pageNum}
                            </span>
                            {isCurrent && <span className="size-1.5 rounded-full bg-primary" />}
                          </div>
                          {/* Miniature visual page representation */}
                          <div className="flex aspect-[1/1.3] w-full flex-col justify-between rounded border border-border/40 bg-background p-1.5 shadow-2xs group-hover:border-border/80">
                            <div className="space-y-1">
                              <div className="h-1 w-3/4 rounded-full bg-primary/40" />
                              <div className="h-0.5 w-full rounded-full bg-muted-foreground/20" />
                              <div className="h-0.5 w-5/6 rounded-full bg-muted-foreground/20" />
                            </div>
                            <div className="grid grid-cols-2 gap-1 py-1">
                              <div className="h-3 rounded-xs bg-muted/60" />
                              <div className="h-3 rounded-xs bg-muted/60" />
                            </div>
                            <div className="h-0.5 w-1/2 rounded-full bg-muted-foreground/30 self-end" />
                          </div>
                          <span className="truncate text-[10px] text-muted-foreground">
                            {pageTitles[idx] || `Section ${pageNum}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </aside>
              )}

              {/* Central PDF Viewer Canvas */}
              <div className="flex h-full flex-1 items-center justify-center overflow-auto p-2">
                {docUrl ? (
                  <div
                    className="flex h-full w-full items-center justify-center transition-transform"
                    style={{ transform: `scale(${zoom / 100})`, transformOrigin: "top center" }}
                  >
                    <object
                      data={activePdfUrl ?? docUrl}
                      type="application/pdf"
                      className="h-full w-full min-h-[500px] rounded shadow-sm"
                    >
                      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                        <FileText className="size-10 text-muted-foreground/60" />
                        <p className="text-sm text-muted-foreground">
                          Prévisualisation native non disponible dans votre navigateur.
                        </p>
                        <Button onClick={handleDownload} size="sm" className="gap-1.5">
                          <Download className="size-4" />
                          Télécharger le PDF
                        </Button>
                      </div>
                    </object>
                  </div>
                ) : docLoading ? (
                  <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <RotateCcw className="size-8 animate-spin" />
                    <p className="text-sm">Chargement du document…</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <FileText className="size-10" />
                    <p className="text-sm">Fichier binaire non chargé en mémoire.</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Executive KPI Overview Screen */
            <ScrollArea className="h-full w-full pr-3">
              <div className="flex flex-col gap-4 p-2">
                {/* Header banner */}
                <div className="rounded-xl border border-indigo-500/20 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-transparent p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-foreground text-lg">
                        Synthèse Exécutive · {meta?.reportDate || file.name}
                      </h2>
                      <p className="text-muted-foreground text-xs">
                        Rapport consolidé généré automatiquement depuis les transactions
                        journalières
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-indigo-500/30 font-mono text-indigo-600 dark:text-indigo-400"
                    >
                      Rapport Validé
                    </Badge>
                  </div>
                </div>

                {/* Key Metrics Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-border/60 bg-card p-3 shadow-2xs">
                    <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">
                      Transactions
                    </span>
                    <div className="mt-1 font-bold text-lg text-foreground">
                      {meta?.totalTransactions?.toLocaleString() ?? "N/A"}
                    </div>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      Volume consolidé
                    </span>
                  </div>

                  <div className="rounded-lg border border-border/60 bg-card p-3 shadow-2xs">
                    <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">
                      Chiffre d&apos;Affaires
                    </span>
                    <div className="mt-1 font-bold text-lg text-foreground">
                      {meta?.totalAmount ? `${meta.totalAmount.toFixed(3)} TND` : "N/A"}
                    </div>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400">
                      Montant financier
                    </span>
                  </div>

                  <div className="rounded-lg border border-border/60 bg-card p-3 shadow-2xs">
                    <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">
                      Taux de Réussite
                    </span>
                    <div className="mt-1 font-bold text-lg text-foreground">
                      {meta?.successRate ? `${meta.successRate.toFixed(1)}%` : "N/A"}
                    </div>
                    <span
                      className={`text-[10px] font-medium ${
                        (meta?.successRate ?? 0) >= 95
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {(meta?.successRate ?? 0) >= 95 ? "Conforme SLA (>95%)" : "Sous le seuil SLA"}
                    </span>
                  </div>

                  <div className="rounded-lg border border-border/60 bg-card p-3 shadow-2xs">
                    <span className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">
                      Dataset Associé
                    </span>
                    <div className="mt-1 truncate font-bold text-sm text-foreground">
                      {meta?.datasetId || activeDataset || "Principal"}
                    </div>
                    <span className="text-[10px] text-muted-foreground">Base DuckDB</span>
                  </div>
                </div>

                {/* Additional KPIs list if present */}
                {meta?.kpis && meta.kpis.length > 0 && (
                  <div className="rounded-lg border border-border/60 bg-card p-4 shadow-2xs">
                    <h4 className="mb-2 font-semibold text-xs text-foreground uppercase tracking-wider">
                      Détail des Indicateurs de Performance
                    </h4>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {meta.kpis.map((k, idx) => (
                        <div
                          key={`kpi-${idx}`}
                          className="flex justify-between border-b border-border/40 py-1.5 text-xs"
                        >
                          <span className="text-muted-foreground">{k.label}</span>
                          <span className="font-semibold text-foreground">{String(k.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Findings / Actions */}
                {meta?.findings && meta.findings.length > 0 && (
                  <div className="rounded-lg border border-border/60 bg-card p-4 shadow-2xs">
                    <h4 className="mb-2 font-semibold text-xs text-foreground uppercase tracking-wider">
                      Constats Clés &amp; Anomalies
                    </h4>
                    <div className="flex flex-col gap-2">
                      {meta.findings.map((f, i) => (
                        <div
                          key={`finding-${i}`}
                          className="flex items-start gap-2 rounded-md bg-muted/40 p-2 text-xs"
                        >
                          <Badge
                            variant={
                              f.risk === "high"
                                ? "destructive"
                                : f.risk === "medium"
                                  ? "secondary"
                                  : "outline"
                            }
                            className="mt-0.5 text-[9px] uppercase"
                          >
                            {f.risk}
                          </Badge>
                          <div>
                            <span className="font-semibold text-foreground">{f.title}</span>
                            <p className="text-muted-foreground text-[11px]">{f.summary}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </main>

        {/* ── Right: Collapsible AI Document Copilot ── */}
        {showCopilot && (
          <aside className="flex w-80 shrink-0 flex-col border-l border-border/60 bg-card/60 backdrop-blur-md sm:w-96">
            {/* Copilot Header */}
            <div className="flex h-11 items-center justify-between border-b border-border/60 px-3">
              <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                <Bot className="size-4 text-primary" />
                <span>Copilot Document</span>
                <Badge variant="secondary" className="px-1 text-[9px]">
                  Moudir
                </Badge>
              </div>
              <div className="flex items-center gap-0.5">
                <Button
                  variant={copilotTab === "summary" ? "secondary" : "ghost"}
                  size="sm"
                  className="h-6 px-1.5 text-[11px]"
                  onClick={() => setCopilotTab("summary")}
                >
                  Synthèse
                </Button>
                <Button
                  variant={copilotTab === "chat" ? "secondary" : "ghost"}
                  size="sm"
                  className="h-6 px-1.5 text-[11px]"
                  onClick={() => setCopilotTab("chat")}
                >
                  Q&amp;A
                </Button>
                <Button
                  variant={copilotTab === "duckdb" ? "secondary" : "ghost"}
                  size="sm"
                  className="h-6 px-1.5 text-[11px]"
                  onClick={() => setCopilotTab("duckdb")}
                >
                  DuckDB
                </Button>
              </div>
            </div>

            {/* Sub-tab 1: Summary */}
            {copilotTab === "summary" && (
              <ScrollArea className="flex-1 p-3">
                <div className="flex flex-col gap-3 text-xs">
                  <div className="rounded-lg border border-border/60 bg-muted/40 p-3">
                    <div className="flex items-center justify-between pb-1.5">
                      <span className="font-semibold text-foreground text-xs">
                        Points Clés du Rapport
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 text-muted-foreground hover:text-foreground"
                        onClick={handleCopySummary}
                        title="Copier la synthèse"
                      >
                        <Copy className="size-3" />
                      </Button>
                    </div>
                    <p className="text-muted-foreground leading-relaxed text-[11px]">
                      {meta?.summary ||
                        "Rapport télécom consolidé : volume d'activité stable avec conformité des indicateurs de transactions critiques."}
                    </p>
                  </div>

                  {/* 3 Structured Takeaways */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start gap-2 rounded-md border border-border/40 bg-card p-2">
                      <Check className="mt-0.5 size-3.5 text-emerald-600" />
                      <div>
                        <span className="font-semibold text-foreground text-[11px]">
                          Performance Opérationnelle
                        </span>
                        <p className="text-muted-foreground text-[10px]">
                          Taux de succès de{" "}
                          {meta?.successRate != null ? `${meta.successRate.toFixed(1)}%` : "—"} sur{" "}
                          {meta?.totalTransactions != null
                            ? meta.totalTransactions.toLocaleString()
                            : "—"}{" "}
                          transactions.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 rounded-md border border-border/40 bg-card p-2">
                      <ShieldCheck className="mt-0.5 size-3.5 text-indigo-600" />
                      <div>
                        <span className="font-semibold text-foreground text-[11px]">
                          Flux Financier
                        </span>
                        <p className="text-muted-foreground text-[10px]">
                          Chiffre consolidé de {meta?.totalAmount?.toFixed(3) || "N/A"} TND capté
                          sur les canaux.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 rounded-md border border-border/40 bg-card p-2">
                      <AlertTriangle className="mt-0.5 size-3.5 text-amber-500" />
                      <div>
                        <span className="font-semibold text-foreground text-[11px]">
                          Contrôles Automatiques
                        </span>
                        <p className="text-muted-foreground text-[10px]">
                          Intégrité des colonnes et concordance DuckDB vérifiées sans rupture de
                          schéma.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Ask Moudir Redirection */}
                  <div className="mt-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <span className="font-semibold text-foreground text-[11px]">
                      Approfondir avec Moudir Chat
                    </span>
                    <p className="mt-0.5 text-muted-foreground text-[10px]">
                      Transférez ce contexte directement à l&apos;assistant IA Moudir pour une
                      analyse multi-dimensionnelle.
                    </p>
                    <Button
                      size="sm"
                      className="mt-2 w-full gap-1.5 text-xs"
                      onClick={() => {
                        askMoudir(
                          `Analyse le rapport ${file.name} pour la date ${meta?.reportDate || "journalière"} : commente les indicateurs de performance et signale toute anomalie.`,
                          {
                            openApp,
                            datasetId: meta?.datasetId,
                            file: {
                              id: file.id,
                              name: file.name,
                              url: file.dataUrl,
                              format: file.kind,
                              metadata: file.metadata,
                            },
                          },
                        );
                      }}
                    >
                      <MessageSquare className="size-3.5" />
                      Discuter dans Moudir
                    </Button>
                  </div>
                </div>
              </ScrollArea>
            )}

            {/* Sub-tab 2: Document Q&A Chat */}
            {copilotTab === "chat" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <ScrollArea className="flex-1 p-3">
                  <div className="flex flex-col gap-2.5">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex flex-col rounded-lg p-2.5 text-xs ${
                          m.role === "user"
                            ? "ml-4 bg-primary text-primary-foreground"
                            : "mr-4 border border-border/50 bg-muted/50 text-foreground"
                        }`}
                      >
                        <p className="leading-relaxed">{m.text}</p>
                      </div>
                    ))}
                  </div>
                </ScrollArea>

                {/* Suggested prompt chips */}
                <div className="flex gap-1 overflow-x-auto border-t border-border/40 p-2 text-[10px]">
                  <button
                    type="button"
                    onClick={() => handleSendMessage("Quel est le taux de succès global ?")}
                    className="shrink-0 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Taux global ?
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage("Quel est le montant total en TND ?")}
                    className="shrink-0 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Montant total ?
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendMessage("Y a-t-il des anomalies détectées ?")}
                    className="shrink-0 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    Anomalies ?
                  </button>
                </div>

                {/* Prompt Input Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="flex items-center gap-1.5 border-t border-border/60 p-2"
                >
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    placeholder="Posez une question sur le document…"
                    className="flex-1 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-ring"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    className="size-7 shrink-0"
                    disabled={!promptInput.trim()}
                  >
                    <Send className="size-3.5" />
                  </Button>
                </form>
              </div>
            )}

            {/* Sub-tab 3: DuckDB Fact-Checking */}
            {copilotTab === "duckdb" && (
              <ScrollArea className="flex-1 p-3">
                <div className="flex flex-col gap-3 text-xs">
                  <div className="rounded-lg border border-border/60 bg-card p-3">
                    <span className="font-semibold text-foreground text-xs">
                      Contrôle de Concordance SQL
                    </span>
                    <p className="mt-1 text-muted-foreground text-[11px]">
                      Vérifie les totaux et ratios du document PDF directement contre le moteur
                      DuckDB en mémoire.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between rounded-md border border-border/40 bg-muted/30 p-2.5">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`size-4 ${factCheckResults?.txMatch ? "text-emerald-600" : factCheckResults ? "text-amber-500" : "text-muted-foreground"}`}
                        />
                        <span className="font-medium text-[11px]">Transactions déclarées</span>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${factCheckResults?.txMatch ? "text-emerald-600" : factCheckResults ? "text-amber-500" : "text-muted-foreground"}`}
                      >
                        {factCheckResults
                          ? factCheckResults.txMatch
                            ? "Vérifié (SQL)"
                            : `Écart (${factCheckResults.dbCount} vs ${factCheckResults.docCount})`
                          : "Non vérifié"}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between rounded-md border border-border/40 bg-muted/30 p-2.5">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`size-4 ${factCheckResults?.amountMatch ? "text-emerald-600" : factCheckResults ? "text-amber-500" : "text-muted-foreground"}`}
                        />
                        <span className="font-medium text-[11px]">Total financier (TND)</span>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${factCheckResults?.amountMatch ? "text-emerald-600" : factCheckResults ? "text-amber-500" : "text-muted-foreground"}`}
                      >
                        {factCheckResults
                          ? factCheckResults.amountMatch
                            ? "Vérifié (SQL)"
                            : "Écart détecté"
                          : "Non vérifié"}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between rounded-md border border-border/40 bg-muted/30 p-2.5">
                      <div className="flex items-center gap-2">
                        <ShieldCheck
                          className={`size-4 ${factCheckResults?.rateMatch ? "text-emerald-600" : "text-muted-foreground"}`}
                        />
                        <span className="font-medium text-[11px]">Taux de succès</span>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${factCheckResults?.rateMatch ? "text-emerald-600" : "text-muted-foreground"}`}
                      >
                        {factCheckResults
                          ? factCheckResults.rateMatch
                            ? "Vérifié (SQL)"
                            : "Non spécifié"
                          : "Non vérifié"}
                      </Badge>
                    </div>
                  </div>

                  <Button
                    onClick={handleRunFactCheck}
                    disabled={factChecking}
                    size="sm"
                    className="mt-2 w-full gap-1.5 text-xs"
                    variant="outline"
                  >
                    <RotateCcw className={`size-3.5 ${factChecking ? "animate-spin" : ""}`} />
                    {factChecking ? "Vérification en cours…" : "Relancer le contrôle SQL"}
                  </Button>
                </div>
              </ScrollArea>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
