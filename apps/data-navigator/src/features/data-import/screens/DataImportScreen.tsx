"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Database,
  FileCheck,
  FolderOpen,
  HardDrive,
  Hash,
  History,
  Info,
  Languages,
  Layers,
  Loader2,
  LogOut,
  MousePointerClick,
  Upload,
  XCircle,
  Zap,
} from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDropzone } from "react-dropzone";
import { AnimatedGridPattern } from "@/components/ui/animated-grid-pattern";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useActivityStore } from "@/core/stores/activity-store";
import { useAppContextStore } from "@/core/stores/app-context-store";
import { useDataStore } from "@/core/stores/data-store";
import { useSettingsStore } from "@/core/stores/settings-store";
import { JOURNEY_EASE } from "@/features/dashboard-shell/shell/first-import-journey";
import { useShellStore } from "@/features/dashboard-shell/shell/shell-store";
import { useFirstImportOnboardingChrome } from "@/features/dashboard-shell/shell/use-first-import-onboarding-chrome";
import { useImportScreenLayout } from "@/features/dashboard-shell/shell/use-import-screen-layout";
import { RejectRowsDialog } from "@/features/data-import/components/reject-rows-dialog";
import {
  type ImportPipelineContext,
  importBatch,
  isSupportedImportPath,
} from "@/features/data-import/lib/import-pipeline";
import {
  type ImportHistoryEntry,
  useImportHistory,
} from "@/features/data-import/lib/use-import-history";
import { formatBytes, getFileIcon, StatusStep } from "@/features/data-import/model/helpers";
import { useImportSession } from "@/features/data-import/model/import-session-store";
import {
  ENCODING_LABELS,
  ENCODING_OPTIONS,
  type ImportEncoding,
  type ParsedFileInfo,
  type UploadStatus,
  type ValidationIssue,
} from "@/features/data-import/model/types";
import { WINDOW_DROP_EVENT, type WindowDropDetail } from "@/features/desktop/core/dnd";
import { useAppCommands } from "@/features/desktop/core/menu/app-commands";
import { useWindowId } from "@/features/desktop/core/menu/window-context";
import { isTelecomDataset } from "@/features/telecom/lib/dataset-detection";
import { logout } from "@/platform/auth/auth-ipc-client";
import { useDashboardAccess } from "@/platform/auth/dashboard-access";
import {
  getDroppedFilePaths,
  isElectron,
  listLocalFilesRecursive,
  openFileDialog,
} from "@/platform/electron/electron-fs";
import {
  announceFileDrop,
  isConnected,
  readLANSettings,
  readSharedFileDrop,
  subscribeLAN,
  subscribeLANRoom,
} from "@/platform/lan/lan-collab";
import { useCollaborationEnabled } from "@/platform/runtime-mode";
import { cn } from "@/shared/utils";

type DropzoneRootGetter = ReturnType<typeof useDropzone>["getRootProps"];
type DropzoneInputGetter = ReturnType<typeof useDropzone>["getInputProps"];

const IN_PROGRESS_STATUSES: UploadStatus[] = ["reading", "parsing", "validating", "loading_db"];

function getDisplaySize(size: number) {
  return size > 0 ? formatBytes(size) : "Fichier local";
}

/**
 * A short, uppercase format label for a session row. `detectFileType` returns
 * `unknown` for ambiguous extensions (e.g. `.txt`); fall back to the real file
 * extension so the row reads `TXT` instead of `UNKNOWN`.
 */
function getFormatLabel(file: ParsedFileInfo) {
  if (file.fileType !== "unknown") return file.fileType.toUpperCase();
  const ext = file.name.split(".").pop();
  return ext ? ext.toUpperCase() : "FICHIER";
}

function mimeForFileName(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "parquet" || ext === "pq") return "application/vnd.apache.parquet";
  if (ext === "csv" || ext === "tsv" || ext === "txt") return "text/csv";
  return "application/octet-stream";
}

function getStatusLabel(status: ParsedFileInfo["status"]) {
  switch (status) {
    case "reading":
      return "Préparation";
    case "parsing":
      return "Analyse";
    case "validating":
      return "Validation";
    case "loading_db":
      return "DuckDB";
    case "done":
      return "Prêt";
    case "error":
      return "Erreur";
    default:
      return "En attente";
  }
}

function getIssueIcon(severity: ValidationIssue["severity"]) {
  if (severity === "error") return <XCircle className="h-3.5 w-3.5" />;
  if (severity === "warning") {
    return <AlertTriangle className="h-3.5 w-3.5" />;
  }
  return <Info className="h-3.5 w-3.5" />;
}

function getIssueClassName(severity: ValidationIssue["severity"]) {
  if (severity === "error") {
    return "border-destructive/25 bg-destructive/10 text-destructive";
  }
  if (severity === "warning") {
    return "border-warning/25 bg-warning/10 text-warning";
  }
  return "border-primary/25 bg-primary/10 text-primary";
}

function getStepStatus(
  file: ParsedFileInfo,
  step: UploadStatus,
): "pending" | "active" | "done" | "error" {
  const order: UploadStatus[] = ["reading", "parsing", "validating", "loading_db", "done"];

  if (file.status === "error") {
    return step === file.status ? "error" : "pending";
  }

  const currentIndex = order.indexOf(file.status);
  const stepIndex = order.indexOf(step);

  if (file.status === "done") return "done";
  if (stepIndex < currentIndex) return "done";
  if (stepIndex === currentIndex) return "active";

  return "pending";
}

// ─── Narrow store selectors (kill O(N) re-renders) ────────────────────────────

/** Subscribe only to the ordered list of file ids. */
function useFileOrder(): string[] {
  return useImportSession((state) => state.order);
}

/** Subscribe to a single file by id — only this row re-renders on its update. */
function useFile(id: string): ParsedFileInfo | undefined {
  return useImportSession((state) => state.files[id]);
}

export default function DataImportScreen() {
  const access = useDashboardAccess();
  const { addDataset, setActiveDataset } = useDataStore();

  const router = useRouter();
  const beginWorkspaceReveal = useShellStore((state) => state.beginWorkspaceReveal);
  const setAppContext = useAppContextStore((state) => state.setContext);
  const addActivity = useActivityStore((state) => state.addEvent);
  const firstImportRevealRef = useRef(false);

  const order = useFileOrder();
  const files = useImportSession((state) => state.files);
  const reset = useImportSession((state) => state.reset);

  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [electronAvailable, setElectronAvailable] = useState(false);
  const [dropNotice, setDropNotice] = useState<string | null>(null);
  const collaborationEnabled = useCollaborationEnabled();
  const [lanConnected, setLanConnected] = useState(false);
  const [sharedDrop, setSharedDrop] = useState<ReturnType<typeof readSharedFileDrop>>(null);
  const lanSeenRef = useRef<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [rejectDialogFiles, setRejectDialogFiles] = useState<ParsedFileInfo[] | null>(null);
  // `auto` defers to the main-process encoding detector (chardet + BOM sniff);
  // an explicit choice forces DuckDB `read_csv(encoding=…)` for Latin-1/UTF-16
  // exports that would otherwise mojibake.
  const [encoding, setEncoding] = useState<ImportEncoding>("auto");

  const { history, loading: historyLoading, refresh: refreshHistory } = useImportHistory();

  // Clear the in-memory session list when the screen mounts so a reload starts
  // fresh; persisted history is shown separately from the catalog.
  useEffect(() => {
    reset();
    setElectronAvailable(isElectron());
  }, [reset]);

  // LAN session awareness: announce our imports while connected and surface
  // files peers announce. Already-seen shares are skipped so the banner only
  // fires on new arrivals, never for our own announcements.
  useEffect(() => {
    if (!collaborationEnabled) {
      setLanConnected(false);
      setSharedDrop(null);
      return;
    }
    lanSeenRef.current = readSharedFileDrop()?.id ?? null;
    setLanConnected(isConnected());
    const unsubStatus = subscribeLAN(() => setLanConnected(isConnected()));
    const unsubRoom = subscribeLANRoom(() => {
      const next = readSharedFileDrop();
      if (!next || next.id === lanSeenRef.current) return;
      lanSeenRef.current = next.id;
      if (next.by?.id === readLANSettings().peer.id) return;
      setSharedDrop(next);
    });
    return () => {
      unsubStatus();
      unsubRoom();
    };
  }, [collaborationEnabled]);

  const orderedFiles = useMemo(
    () => order.map((id) => files[id]).filter(Boolean) as ParsedFileInfo[],
    [order, files],
  );

  const selectedFile =
    (selectedFileId ? files[selectedFileId] : undefined) ?? orderedFiles[0] ?? null;

  const completedFiles = useMemo(
    () => orderedFiles.filter((file) => file.status === "done"),
    [orderedFiles],
  );

  const totalStorageUsed = useMemo(
    () => completedFiles.reduce((total, file) => total + file.size, 0),
    [completedFiles],
  );

  // Open the report for a detected telecom dataset; otherwise show the catalog.
  const getUploadSuccessPath = useCallback(() => {
    const state = useDataStore.getState();
    const active = state.datasets.find((d) => d.id === state.activeDatasetId);
    if (active && isTelecomDataset(active)) return "/dashboard/telecom-report";
    return "/dashboard/folders";
  }, []);

  const pipelineContext = useMemo<ImportPipelineContext>(
    () => ({
      canUpload: access.permissions.canUpload,
      encoding,
      addDataset,
      setActiveDataset,
      setAppContext,
      addActivity,
    }),
    [
      access.permissions.canUpload,
      encoding,
      addDataset,
      setActiveDataset,
      setAppContext,
      addActivity,
    ],
  );

  const runImport = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;

      setDropNotice(null);
      setImporting(true);
      firstImportRevealRef.current = useDataStore.getState().datasets.length === 0;

      // Select the first queued file so the pipeline card tracks progress.
      const firstId = useImportSession.getState().order[0];

      try {
        const { doneIds } = await importBatch(paths, pipelineContext);
        const focusId = doneIds[0] ?? firstId ?? null;
        if (focusId) setSelectedFileId(focusId);

        await refreshHistory();

        const sessionFiles = useImportSession.getState().files;
        if (collaborationEnabled && doneIds.length > 0 && isConnected()) {
          for (const id of doneIds) {
            const done = sessionFiles[id];
            if (done) {
              announceFileDrop({
                name: done.name,
                size: done.size,
                type: mimeForFileName(done.name),
              });
            }
          }
        }
        const rejected = doneIds
          .map((id) => sessionFiles[id])
          .filter((file): file is ParsedFileInfo => Boolean(file))
          .filter((file) => (file.rejectCount ?? 0) > 0);

        const hasRejects = rejected.length > 0;
        const shouldNavigate = doneIds.length > 0 && !hasRejects;

        if (hasRejects) {
          setRejectDialogFiles(rejected);
        }
        if (shouldNavigate) {
          const destination = getUploadSuccessPath();
          if (firstImportRevealRef.current) {
            beginWorkspaceReveal(destination);
          } else {
            router.push(destination);
          }
        }
      } finally {
        setImporting(false);
      }
    },
    [
      beginWorkspaceReveal,
      collaborationEnabled,
      pipelineContext,
      refreshHistory,
      router,
      getUploadSuccessPath,
    ],
  );

  const importFromFiles = useCallback(async () => {
    if (!access.permissions.canUpload || !isElectron()) return;

    const selected = await openFileDialog({
      title: "Sélectionner les fichiers du jeu de données",
      properties: ["openFile", "multiSelections"],
      filters: [
        {
          name: "Fichiers de données",
          extensions: ["csv", "tsv", "txt", "parquet", "pq"],
        },
        {
          name: "Fichiers CSV / délimités",
          extensions: ["csv", "tsv", "txt"],
        },
        {
          name: "Fichiers Parquet",
          extensions: ["parquet", "pq"],
        },
      ],
    });

    const supported = selected.filter(isSupportedImportPath);

    if (supported.length === 0 && selected.length > 0) {
      setDropNotice(
        "Aucun fichier pris en charge n'a été sélectionné. Formats acceptés : CSV, TSV, TXT, Parquet.",
      );
      return;
    }

    await runImport(supported);
  }, [access.permissions.canUpload, runImport]);

  const importFromFolder = useCallback(async () => {
    if (!access.permissions.canUpload || !isElectron()) return;

    const selected = await openFileDialog({
      title: "Sélectionner le dossier du jeu de données",
      properties: ["openDirectory"],
    });

    const root = selected[0];
    if (!root) return;

    const allPaths = await listLocalFilesRecursive(root);
    const supported = allPaths.filter(isSupportedImportPath);

    if (supported.length === 0) {
      setDropNotice(
        "Ce dossier ne contient aucun fichier pris en charge. Formats acceptés : CSV, TSV, TXT, Parquet.",
      );
      return;
    }

    await runImport(supported);
  }, [access.permissions.canUpload, runImport]);

  // Real drag-and-drop: resolve dropped files to trusted on-disk paths via
  // Electron webUtils, then run the same pipeline as the native picker (§3).
  const onDrop = useCallback(
    (accepted: File[]) => {
      if (!access.permissions.canUpload || accepted.length === 0) return;

      if (!isElectron()) {
        setDropNotice(
          "Le glisser-déposer nécessite l'application de bureau pour donner à DuckDB un accès fiable au fichier. Utilisez le sélecteur natif.",
        );
        return;
      }

      const paths = getDroppedFilePaths(accepted);
      const supported = paths.filter(isSupportedImportPath);

      if (supported.length === 0) {
        setDropNotice("Aucun fichier pris en charge. Formats acceptés : CSV, TSV, TXT, Parquet.");
        return;
      }

      void runImport(supported);
    },
    [access.permissions.canUpload, runImport],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    disabled: !access.permissions.canUpload || importing,
    noClick: true,
    noKeyboard: true,
    accept: {
      "text/csv": [".csv", ".tsv", ".txt"],
      "application/vnd.apache.parquet": [".parquet", ".pq"],
    },
    multiple: true,
  });

  const windowId = useWindowId();
  const chromelessShell = useFirstImportOnboardingChrome();
  const { layout: importLayout, journeyActive } = useImportScreenLayout();
  const [signingOut, setSigningOut] = useState(false);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const layoutMotion =
    journeyActive && animationsEnabled ? { duration: 1.15, ease: JOURNEY_EASE } : { duration: 0 };
  const onboardingFocus =
    importLayout === "hero" &&
    order.length === 0 &&
    !importing &&
    completedFiles.length === 0 &&
    history.length === 0;

  // Cross-window drag-and-drop: dropping files into Importer
  useEffect(() => {
    const handleWindowDrop = (e: Event) => {
      const detail = (e as CustomEvent<WindowDropDetail>).detail;
      if (!detail) return;
      if (
        (detail.windowId && windowId && detail.windowId === windowId) ||
        (detail.appId && detail.appId === "upload") ||
        (!detail.windowId && !detail.appId)
      ) {
        if (detail.files && detail.files.length > 0) {
          onDrop(detail.files);
        }
      }
    };

    window.addEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
    return () => window.removeEventListener(WINDOW_DROP_EVENT, handleWindowDrop as EventListener);
  }, [windowId, onDrop]);

  // Bridge the desktop window menu (Importer) to the screen's existing handlers.
  useAppCommands("upload", {
    import: () => void importFromFiles(),
    "import-folder": () => void importFromFolder(),
    "refresh-history": () => void refreshHistory(),
    "clear-session": () => {
      reset();
      setSelectedFileId(null);
      setDropNotice(null);
    },
  });

  const handleSignOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }, [router]);

  const importActionButtons = (
    <>
      {completedFiles.length > 0 && (
        <Badge
          variant="outline"
          className="hidden border-[color-mix(in_oklab,var(--positive)_25%,transparent)] bg-[color-mix(in_oklab,var(--positive)_10%,transparent)] text-xs text-positive sm:inline-flex"
        >
          <CheckCircle2 className="mr-1 h-3 w-3" />
          {completedFiles.length} prêt
        </Badge>
      )}
      {electronAvailable && (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={importFromFolder}
            disabled={!access.permissions.canUpload || importing}
            className="h-9 rounded-xl text-xs"
          >
            <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
            Dossier local
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={importFromFiles}
            disabled={!access.permissions.canUpload || importing}
            className="h-9 rounded-xl text-xs font-bold"
          >
            {importing ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <MousePointerClick className="mr-1.5 h-3.5 w-3.5" />
            )}
            Fichier local
          </Button>
        </>
      )}
    </>
  );

  const pageShellClass = cn(
    "relative flex min-h-full flex-1 flex-col bg-background",
    importLayout !== "standard" && "min-h-[100dvh] overflow-hidden",
  );

  const gridClass = cn(
    "mx-auto grid w-full gap-6 px-4 md:px-6",
    importLayout === "standard"
      ? "max-w-6xl py-6 lg:grid-cols-[minmax(0,1fr)_360px]"
      : "max-w-5xl lg:grid-cols-[minmax(0,1fr)_minmax(280px,340px)] lg:items-start",
    onboardingFocus ? "py-4 md:py-6" : importLayout !== "standard" ? "pb-10 pt-2" : "",
  );

  const backdrop =
    importLayout !== "standard" ? (
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <AnimatedGridPattern
          numSquares={32}
          maxOpacity={0.18}
          duration={5}
          repeatDelay={1}
          className="mask-[radial-gradient(900px_circle_at_center,white,transparent)] absolute inset-0 opacity-40"
        />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,color-mix(in_oklab,var(--primary)_12%,transparent),transparent_55%)]" />
      </div>
    ) : null;

  const staticHeader =
    importLayout === "standard" ? (
      <div className="relative z-10 shrink-0 px-4 py-4 md:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-14 w-14 flex-none items-center justify-center rounded-3xl border border-primary/30 bg-primary/20 text-primary shadow-[0_0_28px_var(--glow-primary),var(--shadow-2)]">
              <Upload className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-foreground">Importer des données</h1>
              <p className="truncate text-sm text-muted-foreground">
                Vos données restent sur votre machine — aucun transfert en ligne.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">{importActionButtons}</div>
        </div>
      </div>
    ) : (
      <div className="relative z-10 flex shrink-0 flex-col items-center px-4 pb-2 pt-10 text-center md:px-8 md:pt-14">
        <div className="flex w-full max-w-3xl flex-col items-center gap-4">
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-primary/30 bg-primary/20 text-primary shadow-[0_0_28px_var(--glow-primary),var(--shadow-2)]">
              <Upload className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                Importer des données
              </h1>
              <p className="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground md:text-base">
                Vos données restent sur votre machine — aucun transfert en ligne.
              </p>
              <p className="mx-auto max-w-md text-xs text-muted-foreground/90 md:text-sm">
                Commencez par un fichier DailyTransactions ou CSV pour débloquer le rapport télécom.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {importActionButtons}
          </div>
        </div>
      </div>
    );

  const journeyHeader = (
    <motion.div
      layout
      className={cn(
        "relative z-10 shrink-0 px-4 md:px-6",
        importLayout === "standard" ? "py-4" : "pb-2 text-center md:pb-3",
      )}
      animate={{
        paddingTop: importLayout === "hero" ? 56 : importLayout === "transition" ? 28 : 16,
      }}
      transition={layoutMotion}
    >
      <motion.div
        layout
        className={cn(
          "mx-auto flex w-full gap-4",
          importLayout === "standard"
            ? "max-w-none items-center justify-between gap-3"
            : "max-w-3xl flex-col items-center",
        )}
        transition={layoutMotion}
      >
        <motion.div
          layout
          className={cn(
            "flex min-w-0 gap-3",
            importLayout === "standard" ? "items-center" : "flex-col items-center",
          )}
          transition={layoutMotion}
        >
          <motion.div
            layout
            className="flex h-14 w-14 flex-none items-center justify-center rounded-3xl border border-primary/30 bg-primary/20 text-primary shadow-[0_0_28px_var(--glow-primary),var(--shadow-2)]"
            animate={{
              width: importLayout === "hero" ? 64 : 56,
              height: importLayout === "hero" ? 64 : 56,
            }}
            transition={layoutMotion}
          >
            <Upload className="h-7 w-7" />
          </motion.div>
          <div className={cn("min-w-0", importLayout !== "standard" && "space-y-1.5")}>
            <h1
              className={cn(
                "font-bold text-foreground",
                importLayout === "hero" ? "text-2xl md:text-3xl" : "text-lg",
              )}
            >
              Importer des données
            </h1>
            <p
              className={cn(
                "text-muted-foreground",
                importLayout !== "standard" ? "mx-auto max-w-lg text-sm" : "truncate text-sm",
              )}
            >
              Vos données restent sur votre machine — aucun transfert en ligne.
            </p>
          </div>
        </motion.div>
        <div
          className={cn(
            "flex flex-wrap items-center gap-2",
            importLayout === "standard" ? "justify-end" : "justify-center pt-1",
          )}
        >
          {importActionButtons}
        </div>
      </motion.div>
    </motion.div>
  );

  const mainContent = (
    <main
      className={cn(
        "relative z-10 flex-1 overflow-y-auto",
        onboardingFocus && "flex items-center justify-center",
      )}
    >
      <div className={gridClass}>
        <section className="space-y-6">
          <UploadDropzone
            getRootProps={getRootProps}
            getInputProps={getInputProps}
            isDragActive={isDragActive}
            canUpload={access.permissions.canUpload}
            electronAvailable={electronAvailable}
            dropNotice={dropNotice}
            lanConnected={collaborationEnabled && lanConnected}
            sharedDrop={collaborationEnabled ? sharedDrop : null}
            onBrowse={importFromFiles}
            onDismissSharedDrop={() => setSharedDrop(null)}
            prominent={onboardingFocus}
          />

          {!onboardingFocus ? (
            <>
              <UploadedFilesPanel
                order={order}
                count={order.length}
                selectedFileId={selectedFile?.id ?? null}
                onSelect={setSelectedFileId}
              />

              {!(importLayout === "hero" && history.length === 0) ? (
                <ImportHistoryPanel history={history} loading={historyLoading} />
              ) : null}
            </>
          ) : null}
        </section>

        <aside className="space-y-4">
          <UploadPipelineCard selectedFile={selectedFile} onBrowse={importFromFiles} />

          {!onboardingFocus ? (
            <UploadSummaryCard files={orderedFiles} totalStorageUsed={totalStorageUsed} />
          ) : null}

          {selectedFile?.issues.length ? (
            <ValidationIssuesCard issues={selectedFile.issues} />
          ) : null}

          <ImportSettingsCard
            encoding={encoding}
            onEncodingChange={setEncoding}
            disabled={importing || !access.permissions.canUpload}
          />
        </aside>
      </div>
    </main>
  );

  return (
    <motion.div
      className={pageShellClass}
      initial={
        animationsEnabled && importLayout !== "standard" ? { opacity: 0, scale: 0.985 } : false
      }
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.75, ease: JOURNEY_EASE }}
    >
      {backdrop}
      {journeyActive ? journeyHeader : staticHeader}
      {mainContent}
      {chromelessShell ? (
        <footer className="relative z-10 mt-auto flex justify-center border-t border-border/70 px-4 py-4 md:py-5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={signingOut || importing}
            onClick={() => void handleSignOut()}
            className="gap-2 text-muted-foreground hover:text-foreground"
          >
            {signingOut ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <LogOut className="size-4" />
            )}
            Se déconnecter
          </Button>
        </footer>
      ) : null}
      <RejectRowsDialog
        files={rejectDialogFiles ?? []}
        onContinue={() => {
          setRejectDialogFiles(null);
          const destination = getUploadSuccessPath();
          if (firstImportRevealRef.current) {
            beginWorkspaceReveal(destination);
          } else {
            router.push(destination);
          }
        }}
      />
    </motion.div>
  );
}

function UploadDropzone({
  getRootProps,
  getInputProps,
  isDragActive,
  canUpload,
  electronAvailable,
  dropNotice,
  lanConnected,
  sharedDrop,
  onBrowse,
  onDismissSharedDrop,
  prominent = false,
}: {
  getRootProps: DropzoneRootGetter;
  getInputProps: DropzoneInputGetter;
  isDragActive: boolean;
  canUpload: boolean;
  electronAvailable: boolean;
  dropNotice: string | null;
  lanConnected: boolean;
  sharedDrop: ReturnType<typeof readSharedFileDrop>;
  onBrowse: () => void;
  onDismissSharedDrop: () => void;
  prominent?: boolean;
}) {
  return (
    <div
      {...getRootProps()}
      className={cn(
        "group relative overflow-hidden rounded-3xl border transition-all duration-300",
        isDragActive
          ? "border-primary shadow-[0_0_48px_var(--glow-primary)]"
          : canUpload
            ? "border-primary/20 hover:border-primary/40 hover:shadow-[0_0_36px_var(--glow-primary)]"
            : "border-border opacity-60",
        "bg-card",
      )}
    >
      <input {...getInputProps()} aria-label="Choose data file to import" />

      {/* Noise texture */}
      <div className="pointer-events-none absolute inset-0 bg-noise opacity-[0.035]" />

      {/* Aurora top glow */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 transition-opacity duration-500",
          isDragActive ? "opacity-100" : "opacity-60 group-hover:opacity-90",
        )}
        style={{
          background:
            "radial-gradient(ellipse 90% 55% at 50% -15%, color-mix(in oklab, var(--primary) 20%, transparent), transparent 65%)",
        }}
      />

      {/* Warm accent — bottom-right */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 55% 40% at 100% 110%, color-mix(in oklab, var(--chart-3) 9%, transparent), transparent 60%)",
        }}
      />

      <div
        className={cn(
          "relative flex flex-col items-center justify-center gap-5 p-10 text-center",
          prominent ? "min-h-[min(28rem,50vh)] md:min-h-[30rem]" : "min-h-[22rem]",
        )}
      >
        {/* Big icon with glow */}
        <motion.div
          animate={isDragActive ? { scale: 1.1, y: -8 } : { scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 22 }}
          className={cn(
            "flex h-24 w-24 items-center justify-center rounded-[1.75rem] border-2 transition-all duration-300",
            isDragActive
              ? "border-primary bg-primary/25 text-primary shadow-[0_0_56px_var(--glow-primary),inset_0_0_24px_color-mix(in_oklab,var(--primary)_18%,transparent)]"
              : "border-primary/25 bg-primary/10 text-primary group-hover:border-primary/45 group-hover:shadow-[0_0_36px_var(--glow-primary)]",
          )}
        >
          <Upload className="h-10 w-10" />
        </motion.div>

        {/* Copy — platform-honest */}
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-foreground">
            {!canUpload
              ? "Import non autorisé"
              : isDragActive
                ? "Déposez ici"
                : electronAvailable
                  ? "Glissez un fichier ou cliquez pour choisir"
                  : "Choisissez un fichier à importer"}
          </h2>

          <p className="max-w-sm text-sm text-muted-foreground">
            {!canUpload
              ? "Passez en rôle Editor ou Owner depuis l'en-tête du dashboard."
              : electronAvailable
                ? "CSV, TSV, TXT et Parquet — lecture directe, aucun transfert en ligne."
                : "Glisser-déposer disponible sur l'appli bureau. Le sélecteur fonctionne ici."}
          </p>
        </div>

        {/* Primary CTA + format badges grouped together */}
        {canUpload && (
          <div className="flex flex-col items-center gap-3">
            <Button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onBrowse();
              }}
              disabled={!electronAvailable}
              className="h-11 rounded-2xl px-8 text-sm font-bold shadow-[0_0_18px_var(--glow-primary)] transition-shadow hover:shadow-[0_0_28px_var(--glow-primary)]"
            >
              <MousePointerClick className="mr-2 h-4 w-4" />
              {electronAvailable ? "Choisir un fichier" : "Application bureau requise"}
            </Button>

            <div className="flex flex-wrap justify-center gap-1.5">
              {["CSV", "TSV", "TXT", "PARQUET"].map((fmt) => (
                <Badge
                  key={fmt}
                  variant="outline"
                  className="border-primary/20 bg-primary/5 text-[10px] font-medium text-primary/60"
                >
                  .{fmt}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Notices — neutral style, no alarm */}
        {dropNotice && (
          <div className="max-w-md rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
            {dropNotice}
          </div>
        )}

        {sharedDrop && (
          <div className="max-w-md rounded-xl border border-primary/20 bg-primary/8 px-4 py-3 text-xs text-primary">
            <span className="font-semibold">{sharedDrop.by?.name ?? "Un collaborateur"}</span> a
            partagé {sharedDrop.name} ({formatBytes(sharedDrop.size)}).{" "}
            <button
              type="button"
              onClick={onDismissSharedDrop}
              className="ml-1 underline hover:no-underline"
            >
              Ignorer
            </button>
          </div>
        )}

        {lanConnected && (
          <p className="text-[11px] text-primary/50">
            Session LAN active — vos imports seront annoncés aux collaborateurs.
          </p>
        )}
      </div>
    </div>
  );
}

const FILE_ROW_HEIGHT = 76;
const VIRTUALIZE_THRESHOLD = 12;

function UploadedFilesPanel({
  order,
  count,
  selectedFileId,
  onSelect,
}: {
  order: string[];
  count: number;
  selectedFileId: string | null;
  onSelect: (id: string) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const shouldVirtualize = order.length > VIRTUALIZE_THRESHOLD;

  const virtualizer = useVirtualizer({
    count: order.length,
    getScrollElement: () => parentRef.current,
    estimateSize: useCallback(() => FILE_ROW_HEIGHT, []),
    overscan: 6,
    enabled: shouldVirtualize,
  });

  if (count === 0) return null;

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <div className="text-sm font-bold text-foreground">Imports de la session</div>
          <div className="text-xs text-muted-foreground">
            {count} fichier{count > 1 ? "s" : ""}
          </div>
        </div>
      </div>

      {shouldVirtualize ? (
        <div
          ref={parentRef}
          className="max-h-[28rem] overflow-y-auto"
          style={{ contain: "strict" }}
        >
          <div
            style={{
              height: virtualizer.getTotalSize(),
              position: "relative",
              width: "100%",
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const id = order[virtualRow.index];
              return (
                <div
                  key={id}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className="border-b border-border"
                >
                  <FileRow id={id} selected={selectedFileId === id} onSelect={onSelect} />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {order.map((id) => (
            <FileRow key={id} id={id} selected={selectedFileId === id} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * A single import row. Subscribes ONLY to its own file slice, so a progress
 * update for one file re-renders just this row — not the whole list.
 */
function FileRow({
  id,
  selected,
  onSelect,
}: {
  id: string;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const file = useFile(id);
  if (!file) return null;

  const inProgress = IN_PROGRESS_STATUSES.includes(file.status);

  return (
    <button
      type="button"
      onClick={() => onSelect(file.id)}
      className={cn(
        "flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-muted/40",
        selected && "bg-primary/5",
      )}
    >
      <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-border bg-background">
        {getFileIcon(file.fileType)}
      </div>

      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-foreground">{file.name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <span>{getDisplaySize(file.size)}</span>
          <span>·</span>
          <span>{getFormatLabel(file)}</span>
          {file.status === "done" && (
            <>
              <span>·</span>
              <span>{file.rowCount.toLocaleString()} lignes</span>
              <span>·</span>
              <span>{file.columnCount} colonnes</span>
            </>
          )}
        </div>

        {inProgress && <Progress value={file.progress} className="mt-2 h-1" />}
      </div>

      <FileStatusBadge file={file} />
    </button>
  );
}

function FileStatusBadge({ file }: { file: ParsedFileInfo }) {
  if (file.status === "done") {
    return (
      <Badge className="border-[color-mix(in_oklab,var(--positive)_25%,transparent)] bg-[color-mix(in_oklab,var(--positive)_10%,transparent)] text-positive hover:bg-[color-mix(in_oklab,var(--positive)_10%,transparent)]">
        <CheckCircle2 className="mr-1 h-3 w-3" />
        Prêt
      </Badge>
    );
  }

  if (file.status === "error") {
    return (
      <Badge className="border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/10">
        <XCircle className="mr-1 h-3 w-3" />
        Erreur
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="border-primary/25 bg-primary/10 text-primary">
      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
      {getStatusLabel(file.status)}
    </Badge>
  );
}

function ImportHistoryPanel({
  history,
  loading,
}: {
  history: ImportHistoryEntry[];
  loading: boolean;
}) {
  if (!loading && history.length === 0) return null;

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-4">
        <History className="h-4 w-4 text-muted-foreground" />
        <div>
          <div className="text-sm font-bold text-foreground">Datasets enregistrés</div>
          <div className="text-xs text-muted-foreground">
            Catalogue DuckDB local · persiste après rechargement
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 px-5 py-6 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Chargement du catalogue…
        </div>
      ) : (
        <div className="divide-y divide-border">
          {history.slice(0, 12).map((entry) => (
            <div key={entry.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-border bg-background text-muted-foreground">
                <Database className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-foreground">{entry.name}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>{entry.rows.toLocaleString()} lignes</span>
                  <span>·</span>
                  <span>{entry.cols} colonnes</span>
                  <span>·</span>
                  <span>{entry.format.toUpperCase()}</span>
                </div>
              </div>
              <Badge
                variant="outline"
                className="border-border bg-background text-[10px] text-muted-foreground"
              >
                <Clock className="mr-1 h-3 w-3" />
                {new Date(entry.createdAt).toLocaleDateString()}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ImportSettingsCard({
  encoding,
  onEncodingChange,
  disabled,
}: {
  encoding: ImportEncoding;
  onEncodingChange: (encoding: ImportEncoding) => void;
  disabled: boolean;
}) {
  const selectId = "data-import-encoding";
  const [open, setOpen] = useState(false);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-5 py-4 text-left"
      >
        <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Languages className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-foreground">Encodage avancé</div>
          <div className="text-xs text-muted-foreground">Latin-1 / UTF-16 uniquement</div>
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 flex-none text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <div className="border-t border-border px-5 pb-5 pt-4">
          <label htmlFor={selectId} className="text-[11px] font-medium text-muted-foreground">
            Encodage du fichier
          </label>
          <select
            id={selectId}
            value={encoding}
            disabled={disabled}
            onChange={(event) => onEncodingChange(event.target.value as ImportEncoding)}
            className={cn(
              "mt-1.5 h-9 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground",
              "focus:outline-none focus:ring-2 focus:ring-ring",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            {ENCODING_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {ENCODING_LABELS[option]}
              </option>
            ))}
          </select>

          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {encoding === "auto"
              ? "DuckDB détecte l'encodage automatiquement (BOM + analyse du fichier)."
              : `Force read_csv(encoding) pour éviter le mojibake des valeurs accentuées.`}
          </p>
        </div>
      )}
    </div>
  );
}

function UploadPipelineCard({
  selectedFile,
  onBrowse,
}: {
  selectedFile: ParsedFileInfo | null;
  onBrowse: () => void;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Activity className="h-4 w-4" />
        </div>
        <div className="text-sm font-bold text-foreground">Pipeline d'import</div>
      </div>

      {!selectedFile ? (
        <div className="mt-5 space-y-3">
          {(["Lecture", "Détection du format", "Profilage DuckDB", "Dataset prêt"] as const).map(
            (label) => (
              <div key={label} className="flex items-center gap-2">
                <div className="flex h-5 w-5 flex-none items-center justify-center rounded-full border border-border bg-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                </div>
                <span className="text-xs text-muted-foreground">{label}</span>
              </div>
            ),
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBrowse}
            className="mt-2 h-8 w-full rounded-xl text-xs"
          >
            <MousePointerClick className="mr-1.5 h-3.5 w-3.5" />
            Choisir un fichier
          </Button>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <div className="rounded-xl border border-border bg-background p-3">
            <div className="truncate text-sm font-semibold text-foreground">
              {selectedFile.name}
            </div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
              <span>{getDisplaySize(selectedFile.size)}</span>
              <span>·</span>
              <span>{getFormatLabel(selectedFile)}</span>
              {selectedFile.status === "done" && (
                <>
                  <span>·</span>
                  <span>
                    {selectedFile.metadataSource === "full" ? "Stats complètes" : "Stats aperçu"}
                  </span>
                  {selectedFile.encoding !== "auto" && (
                    <>
                      <span>·</span>
                      <span className="uppercase">{selectedFile.encoding}</span>
                    </>
                  )}
                  {selectedFile.rejectCount !== undefined && selectedFile.rejectCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-warning">
                        {selectedFile.rejectCount} rejet
                        {selectedFile.rejectCount > 1 ? "s" : ""}
                      </span>
                    </>
                  )}
                </>
              )}
            </div>

            {selectedFile.status !== "done" && selectedFile.status !== "error" && (
              <Progress value={selectedFile.progress} className="mt-3 h-1.5" />
            )}
          </div>

          {[
            {
              step: "reading" as UploadStatus,
              label: "Sélection du fichier",
            },
            {
              step: "parsing" as UploadStatus,
              label: "Détection du format",
            },
            {
              step: "validating" as UploadStatus,
              label: "Profilage complet (DuckDB)",
            },
            {
              step: "loading_db" as UploadStatus,
              label: "Création du cache DuckDB",
            },
            {
              step: "done" as UploadStatus,
              label: "Dataset prêt",
            },
          ].map(({ step, label }) => (
            <StatusStep
              key={step}
              label={label}
              status={getStepStatus(selectedFile, step)}
              duration={
                step === "done" && selectedFile.status === "done"
                  ? selectedFile.parseTime
                  : undefined
              }
            />
          ))}

          {selectedFile.status === "error" && (
            <div className="rounded-xl border border-destructive/25 bg-destructive/10 p-3 text-xs text-destructive">
              {selectedFile.error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function UploadSummaryCard({
  files,
  totalStorageUsed,
}: {
  files: ParsedFileInfo[];
  totalStorageUsed: number;
}) {
  const readyFiles = files.filter((file) => file.status === "done");

  if (readyFiles.length === 0) return null;

  const totalRows = readyFiles.reduce((total, file) => total + file.rowCount, 0);

  const totalColumns = readyFiles.reduce((total, file) => total + file.columnCount, 0);

  const duckDbFiles = readyFiles.filter((file) => file.dbTableName).length;

  const stats = [
    {
      label: "Fichiers prêts",
      value: readyFiles.length.toLocaleString(),
      icon: FileCheck,
    },
    {
      label: "Lignes",
      value: totalRows.toLocaleString(),
      icon: Hash,
    },
    {
      label: "Colonnes",
      value: totalColumns.toLocaleString(),
      icon: Layers,
    },
    {
      label: "DuckDB",
      value: duckDbFiles.toLocaleString(),
      icon: Database,
    },
    {
      label: "Source",
      value: totalStorageUsed > 0 ? formatBytes(totalStorageUsed) : "Locale",
      icon: HardDrive,
    },
    {
      label: "Temps moyen",
      value:
        readyFiles.length > 0
          ? `${Math.round(
              readyFiles.reduce((sum, file) => sum + file.parseTime, 0) / readyFiles.length,
            )}ms`
          : "—",
      icon: Zap,
    },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="text-sm font-bold text-foreground">Résumé</div>
      <div className="mt-1 text-xs text-muted-foreground">Etat de l'import courant</div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div key={stat.label} className="rounded-xl border border-border bg-background p-3">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Icon className="h-3.5 w-3.5" />
                <span className="text-[10px] font-medium">{stat.label}</span>
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-foreground">
                {stat.value}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ValidationIssuesCard({ issues }: { issues: ValidationIssue[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="text-sm font-bold text-foreground">Validation</div>
      <div className="mt-1 text-xs text-muted-foreground">Alertes détectées pendant l'import</div>

      <div className="mt-4 space-y-2">
        {issues.map((issue) => (
          <div
            key={`${issue.severity}-${issue.column ?? "file"}-${issue.message}`}
            className={cn(
              "flex items-start gap-2 rounded-xl border p-3 text-xs",
              getIssueClassName(issue.severity),
            )}
          >
            <div className="mt-0.5 flex-none">{getIssueIcon(issue.severity)}</div>
            <div className="min-w-0">
              <div>{issue.message}</div>
              {issue.column && (
                <div className="mt-1 wrap-break-word font-mono text-[10px] opacity-80">
                  {issue.column}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
