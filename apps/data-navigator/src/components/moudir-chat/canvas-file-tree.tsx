import {
  ChevronDown,
  ChevronRight,
  Database,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Presentation,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { useDataStore } from "@/core/stores/data-store";
import { type DesktopFile, useDesktopFiles } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { cn } from "@/shared/utils";

export interface CanvasDocumentSelection {
  title: string;
  fileId?: string;
  exportId?: string;
  format?: "pdf" | "pptx" | "docx" | "xlsx" | "md" | "html" | "report" | "csv";
}

interface CanvasFileTreeProps {
  activeFileId?: string;
  activeExportId?: string;
  onSelectDocument: (doc: CanvasDocumentSelection) => void;
  className?: string;
}

function docIcon(kind: string) {
  switch (kind) {
    case "xlsx":
    case "csv":
      return <FileSpreadsheet className="size-3.5 shrink-0 text-emerald-500" />;
    case "pptx":
      return <Presentation className="size-3.5 shrink-0 text-amber-500" />;
    case "docx":
      return <FileText className="size-3.5 shrink-0 text-sky-500" />;
    case "pdf":
      return <FileText className="size-3.5 shrink-0 text-rose-500" />;
    default:
      return <FileText className="size-3.5 shrink-0 text-muted-foreground" />;
  }
}

/**
 * Compact Catalogue & Desktop File Tree embedded in the Moudir side Canvas.
 * Shows exported/edited Office & PDF documents alongside Catalogue folders & datasets.
 */
export function CanvasFileTree({
  activeFileId,
  activeExportId,
  onSelectDocument,
  className,
}: CanvasFileTreeProps) {
  const folders = useFoldersStore((s) => s.folders);
  const datasetFolderMap = useFoldersStore((s) => s.datasetFolderMap);
  const catalogExports = useFoldersStore((s) => s.catalogExports);
  const datasets = useDataStore((s) => s.datasets);
  const activeDatasetId = useDataStore((s) => s.activeDatasetId);
  const setActiveDataset = useDataStore((s) => s.setActiveDataset);
  const desktopFiles = useDesktopFiles();

  const [docsOpen, setDocsOpen] = useState(true);
  const [datasetsOpen, setDatasetsOpen] = useState(true);
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({});

  // Merge Desktop files + persisted catalogExports without duplicates.
  const documents = useMemo(() => {
    const byKey = new Map<
      string,
      {
        key: string;
        name: string;
        kind: DesktopFile["kind"];
        fileId?: string;
        exportId?: string;
        createdAt: number;
      }
    >();
    for (const file of desktopFiles) {
      const key = file.exportId || file.id;
      byKey.set(key, {
        key,
        name: file.name,
        kind: file.kind,
        fileId: file.id,
        exportId: file.exportId,
        createdAt: file.createdAt,
      });
    }
    for (const exp of catalogExports) {
      if (byKey.has(exp.id)) continue;
      byKey.set(exp.id, {
        key: exp.id,
        name: exp.name,
        kind: exp.kind,
        exportId: exp.id,
        createdAt: new Date(exp.createdAt).getTime() || 0,
      });
    }
    return Array.from(byKey.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [desktopFiles, catalogExports]);

  const rootDatasets = useMemo(
    () => datasets.filter((d) => !datasetFolderMap[d.id]),
    [datasets, datasetFolderMap],
  );

  const toggleFolder = (id: string) => {
    setOpenFolders((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  return (
    <div className={cn("flex h-full flex-col overflow-y-auto px-2 py-2.5 text-xs", className)}>
      {/* Documents & Exports section */}
      <div>
        <button
          type="button"
          onClick={() => setDocsOpen((v) => !v)}
          className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          {docsOpen ? (
            <ChevronDown className="size-3 shrink-0" />
          ) : (
            <ChevronRight className="size-3 shrink-0" />
          )}
          <span className="truncate">Documents & Exports</span>
          <Badge variant="secondary" className="ml-auto h-4 px-1.5 text-[10px] font-normal">
            {documents.length}
          </Badge>
        </button>

        {docsOpen ? (
          <div className="mt-1 space-y-0.5 pl-1">
            {documents.length === 0 ? (
              <p className="px-2 py-1.5 text-[11px] text-muted-foreground">
                Aucun document exporté. Demandez à Moudir un PDF, PowerPoint, Word ou Excel.
              </p>
            ) : (
              documents.map((doc) => {
                const isSelected =
                  (activeFileId && doc.fileId === activeFileId) ||
                  (activeExportId && doc.exportId === activeExportId);
                return (
                  <button
                    key={doc.key}
                    type="button"
                    onClick={() =>
                      onSelectDocument({
                        title: doc.name,
                        fileId: doc.fileId,
                        exportId: doc.exportId,
                        format:
                          doc.kind === "pdf" ||
                          doc.kind === "pptx" ||
                          doc.kind === "docx" ||
                          doc.kind === "xlsx" ||
                          doc.kind === "report" ||
                          doc.kind === "csv"
                            ? doc.kind
                            : undefined,
                      })
                    }
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors",
                      isSelected
                        ? "bg-primary/10 text-foreground font-medium"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                    title={doc.name}
                  >
                    {docIcon(doc.kind)}
                    <span className="min-w-0 flex-1 truncate">{doc.name}</span>
                    <span className="shrink-0 text-[10px] uppercase text-muted-foreground/70">
                      {doc.kind}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : null}
      </div>

      {/* Catalogue Folders & Datasets section */}
      <div className="mt-3 border-t border-border/60 pt-2.5">
        <button
          type="button"
          onClick={() => setDatasetsOpen((v) => !v)}
          className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          {datasetsOpen ? (
            <ChevronDown className="size-3 shrink-0" />
          ) : (
            <ChevronRight className="size-3 shrink-0" />
          )}
          <span className="truncate">Catalogue</span>
          <Badge variant="secondary" className="ml-auto h-4 px-1.5 text-[10px] font-normal">
            {datasets.length}
          </Badge>
        </button>

        {datasetsOpen ? (
          <div className="mt-1 space-y-0.5 pl-1">
            {folders.map((folder) => {
              const folderDatasets = datasets.filter((d) => datasetFolderMap[d.id] === folder.id);
              const isOpen = openFolders[folder.id] ?? true;
              return (
                <div key={folder.id}>
                  <button
                    type="button"
                    onClick={() => toggleFolder(folder.id)}
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                  >
                    {isOpen ? (
                      <FolderOpen className="size-3.5 shrink-0 text-primary/80" />
                    ) : (
                      <Folder className="size-3.5 shrink-0 text-primary/80" />
                    )}
                    <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
                    <span className="text-[10px] text-muted-foreground/70">
                      {folderDatasets.length}
                    </span>
                  </button>
                  {isOpen && folderDatasets.length > 0 ? (
                    <div className="ml-3 space-y-0.5 border-l border-border/50 pl-2">
                      {folderDatasets.map((ds) => {
                        const isActive = ds.id === activeDatasetId;
                        return (
                          <button
                            key={ds.id}
                            type="button"
                            onClick={() => {
                              setActiveDataset(ds.id);
                              toast.success(`Jeu de données actif : ${ds.name}`);
                            }}
                            className={cn(
                              "flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left transition-colors",
                              isActive
                                ? "bg-primary/10 text-foreground font-medium"
                                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                            )}
                            title={ds.name}
                          >
                            <Database className="size-3 shrink-0 text-primary" />
                            <span className="min-w-0 flex-1 truncate">{ds.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {rootDatasets.map((ds) => {
              const isActive = ds.id === activeDatasetId;
              return (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => {
                    setActiveDataset(ds.id);
                    toast.success(`Jeu de données actif : ${ds.name}`);
                  }}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors",
                    isActive
                      ? "bg-primary/10 text-foreground font-medium"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                  title={`${ds.name} (${ds.rowCount.toLocaleString("fr-FR")} lignes)`}
                >
                  <Database className="size-3.5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate">{ds.name}</span>
                  {isActive ? (
                    <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                  ) : null}
                </button>
              );
            })}

            {datasets.length === 0 ? (
              <p className="px-2 py-1.5 text-[11px] text-muted-foreground">
                Aucun jeu de données chargé.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
