"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  type LucideIcon,
  Plus,
  Presentation,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useFoldersStore } from "@/core/stores/folders-store";
import {
  createBlankOfficeFile,
  OFFICE_TEMPLATES,
  type OfficeTemplate,
} from "@/features/desktop/lib/blank-office-file";
import {
  createDateReport,
  type MatchedDateFile,
  verifyFileForDate,
} from "@/features/desktop/lib/date-report-generator";
import { useDesktopActions, useDesktopFiles } from "@/features/desktop/store/desktop-store";
import DocumentEditorScreen from "./DocumentEditorScreen";

export type OfficeKind = "xlsx" | "docx" | "pptx";

const IMPORT_EXTENSIONS: Record<OfficeKind, readonly string[]> = {
  xlsx: ["xlsx", "csv"],
  docx: ["docx"],
  pptx: ["pptx"],
};

const META: Record<
  OfficeKind,
  {
    label: string;
    description: string;
    Icon: LucideIcon;
    accent: string;
    surface: string;
    action: string;
  }
> = {
  xlsx: {
    label: "Excel",
    description: "Retrouvez les tableaux exportés pour consulter et modifier leurs données.",
    Icon: FileSpreadsheet,
    accent: "text-emerald-700 dark:text-emerald-300",
    surface: "bg-emerald-50 dark:bg-emerald-950/30",
    action:
      "bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500",
  },
  docx: {
    label: "Word",
    description: "Relisez les documents exportés et ajustez leur contenu.",
    Icon: FileText,
    accent: "text-blue-700 dark:text-blue-300",
    surface: "bg-blue-50 dark:bg-blue-950/30",
    action: "bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500",
  },
  pptx: {
    label: "PowerPoint",
    description: "Parcourez les diapositives exportées et modifiez leur texte.",
    Icon: Presentation,
    accent: "text-orange-700 dark:text-orange-300",
    surface: "bg-orange-50 dark:bg-orange-950/30",
    action:
      "bg-orange-700 text-white hover:bg-orange-800 dark:bg-orange-600 dark:hover:bg-orange-500",
  },
};

interface Entry {
  key: string;
  name: string;
  size: number;
  createdAt: number;
  source: "bureau" | "catalogue";
  fileId?: string;
  exportId?: string;
}

/**
 * Launcher entry point for the Office clones (Excel / Word / PowerPoint).
 * Lists every file of the given kind (desktop files + catalog exports) and
 * opens the chosen one in the shared Office editor inside this same window.
 */
export default function OfficeAppScreen({ kind }: { kind: OfficeKind }) {
  const { label, description, Icon, accent, surface, action } = META[kind];
  const newFileLabel =
    kind === "xlsx"
      ? "Nouveau classeur"
      : kind === "docx"
        ? "Nouveau document"
        : "Nouvelle présentation";
  const templates = OFFICE_TEMPLATES[kind] ?? [];
  const files = useDesktopFiles();
  const { addDesktopFile } = useDesktopActions();
  const exportsList = useFoldersStore((s) => s.catalogExports);
  const [picked, setPicked] = useState<Entry | null>(null);
  const [query, setQuery] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Date selection modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  });
  const [verifying, setVerifying] = useState(false);
  const [matchedFile, setMatchedFile] = useState<MatchedDateFile | null>(null);
  const [generating, setGenerating] = useState(false);
  const [creating, setCreating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Verify file existence whenever selectedDate or modal open changes
  useEffect(() => {
    if (!isModalOpen || !selectedDate) return;
    let active = true;
    setVerifying(true);
    void verifyFileForDate(selectedDate)
      .then((res) => {
        if (active) {
          setMatchedFile(res);
          setVerifying(false);
        }
      })
      .catch(() => {
        if (active) {
          setMatchedFile({ found: false, source: "root" });
          setVerifying(false);
        }
      });
    return () => {
      active = false;
    };
  }, [isModalOpen, selectedDate]);

  const handleGenerateReport = async () => {
    if (!matchedFile?.found) return;
    setGenerating(true);
    try {
      const result = await createDateReport({
        dateStr: selectedDate,
        kind,
        matchedFile,
      });

      const newId = addDesktopFile({
        name: result.fileName,
        kind,
        size: result.bytes.byteLength,
        dataUrl: result.dataUrl,
      });

      setIsModalOpen(false);
      setUnsaved(false);
      setPicked({
        key: `f:${newId}`,
        name: result.fileName,
        size: result.bytes.byteLength,
        createdAt: Date.now(),
        source: "bureau",
        fileId: newId,
      });
      toast.success(`Rapport généré avec succès pour le ${selectedDate}`);
    } catch (err) {
      console.error("Erreur de génération du rapport:", err);
      toast.error(err instanceof Error ? err.message : "Échec de génération du rapport");
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateBlankFile = async () => {
    setCreating(true);
    setImportError(null);
    try {
      const result = await createBlankOfficeFile(kind);
      const baseName = result.name.slice(0, -(kind.length + 1));
      const existingNames = new Set([
        ...files.map((file) => file.name),
        ...exportsList.map((file) => file.name),
      ]);
      let name = result.name;
      for (let copy = 2; existingNames.has(name); copy++) name = `${baseName} (${copy}).${kind}`;
      const newId = addDesktopFile({
        name,
        kind,
        size: result.bytes.byteLength,
        dataUrl: result.dataUrl,
      });
      setPicked({
        key: `f:${newId}`,
        name,
        size: result.bytes.byteLength,
        createdAt: Date.now(),
        source: "bureau",
        fileId: newId,
      });
      toast.success(`${name} créé`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible de créer le fichier.";
      setImportError(message);
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const handleCreateTemplate = async (template: OfficeTemplate) => {
    setCreating(true);
    setImportError(null);
    try {
      const result = await template.generate();
      const baseName = result.name.slice(0, -(kind.length + 1));
      const existingNames = new Set([
        ...files.map((file) => file.name),
        ...exportsList.map((file) => file.name),
      ]);
      let name = result.name;
      for (let copy = 2; existingNames.has(name); copy++) name = `${baseName} (${copy}).${kind}`;
      const newId = addDesktopFile({
        name,
        kind,
        size: result.bytes.byteLength,
        dataUrl: result.dataUrl,
      });
      setUnsaved(false);
      setPicked({
        key: `f:${newId}`,
        name,
        size: result.bytes.byteLength,
        createdAt: Date.now(),
        source: "bureau",
        fileId: newId,
      });
      toast.success(`Modèle « ${template.title} » créé`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible de créer le modèle.";
      setImportError(message);
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";

    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!IMPORT_EXTENSIONS[kind].includes(extension)) {
      const message = `Ce fichier ne peut pas être ouvert dans ${label}. Choisissez un fichier ${IMPORT_EXTENSIONS[kind].map((ext) => `.${ext}`).join(" ou ")}.`;
      setImportError(message);
      toast.error(message);
      return;
    }
    setImportError(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setImportError("Lecture du fichier impossible. Réessayez.");
        return;
      }
      const dataUrl = reader.result;
      const detectedKind = extension === "csv" ? "csv" : kind;

      const newId = addDesktopFile({
        name: file.name,
        kind: detectedKind,
        size: file.size,
        dataUrl,
      });

      setUnsaved(false);
      setPicked({
        key: `f:${newId}`,
        name: file.name,
        size: file.size,
        createdAt: Date.now(),
        source: "bureau",
        fileId: newId,
      });
      toast.success(`Fichier importé : ${file.name}`);
    };
    reader.onerror = () => {
      setImportError("Lecture du fichier impossible. Réessayez.");
      toast.error("Lecture du fichier impossible. Réessayez.");
    };
    reader.readAsDataURL(file);
  };

  const entries = useMemo<Entry[]>(() => {
    const isMatch = (fileKind: string) =>
      kind === "xlsx" ? fileKind === "xlsx" || fileKind === "csv" : fileKind === kind;
    const out: Entry[] = files
      .filter((f) => isMatch(f.kind))
      .map((f) => ({
        key: `f:${f.id}`,
        name: f.name,
        size: f.size,
        createdAt: f.createdAt,
        source: "bureau",
        fileId: f.id,
        exportId: f.exportId,
      }));
    const linked = new Set(out.map((e) => e.exportId).filter(Boolean));
    for (const e of exportsList) {
      if (isMatch(e.kind) && !linked.has(e.id)) {
        out.push({
          key: `e:${e.id}`,
          name: e.name,
          size: e.size,
          createdAt: new Date(e.createdAt).getTime() || 0,
          source: "catalogue",
          exportId: e.id,
        });
      }
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  }, [files, exportsList, kind]);

  const visibleEntries = entries.filter((entry) =>
    entry.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );

  const returnToFiles = () => {
    if (unsaved && !window.confirm("Quitter sans enregistrer les modifications ?")) return;
    setUnsaved(false);
    setPicked(null);
  };

  if (picked) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b bg-background px-4 py-2">
          <Button size="sm" variant="ghost" className="h-8 gap-1.5" onClick={returnToFiles}>
            <ArrowLeft className="size-3.5" />
            Tous les fichiers
          </Button>
          <span aria-hidden="true" className="text-border">
            /
          </span>
          <span className="truncate text-xs font-medium text-muted-foreground">{picked.name}</span>
        </div>
        <div className="min-h-0 flex-1">
          <DocumentEditorScreen
            fileId={picked.fileId}
            exportId={picked.exportId}
            onUnsavedChange={setUnsaved}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#faf9f6] text-foreground dark:bg-background">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileImport}
        accept={IMPORT_EXTENSIONS[kind].map((ext) => `.${ext}`).join(",")}
        className="hidden"
      />
      <header className="shrink-0 border-b border-border/70 bg-background px-5 py-5 sm:px-8 sm:py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${surface} ${accent}`}
            >
              <Icon className="size-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${accent}`}>
                Vos fichiers
              </p>
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{label}</h1>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {description}
              </p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Button
              size="sm"
              className={`h-9 gap-1.5 ${action}`}
              disabled={creating}
              aria-label="Créer un fichier"
              onClick={() => void handleCreateBlankFile()}
            >
              {creating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              {newFileLabel}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-9 gap-1.5"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp className="size-4" />
              Importer un fichier
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col px-5 py-5 sm:px-8 sm:py-7">
        {importError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {importError}
          </div>
        )}

        {/* Templates Gallery */}
        {templates.length > 0 && (
          <section aria-labelledby="templates-heading" className="mb-7">
            <div className="flex items-center justify-between mb-3">
              <h2
                id="templates-heading"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Modèles prêts à l'emploi
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreateTemplate(tpl)}
                  className="group relative flex flex-col justify-between rounded-lg border border-border/80 bg-background p-4 text-left transition hover:border-primary/50 hover:bg-muted/40 hover:shadow-xs focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`inline-flex items-center rounded px-2 py-0.5 text-[10px] font-semibold ${surface} ${accent}`}
                      >
                        {tpl.badge ?? "Modèle"}
                      </span>
                      <Plus className="size-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      {tpl.title}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>
                  <div className="mt-3.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground group-hover:text-foreground">
                    <span className="underline-offset-4 group-hover:underline">
                      Créer ce document
                    </span>
                    <ArrowUpRight className="size-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Fichiers {label}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {entries.length} fichier{entries.length > 1 ? "s" : ""} disponible
              {entries.length > 1 ? "s" : ""}
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <CalendarDays className="size-4" />
              Créer un rapport par date
            </button>
            <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Rechercher un fichier"
                placeholder="Rechercher un fichier…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 bg-background pl-9 pr-9 text-sm"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border/80 bg-background">
          {entries.length > 0 && (
            <div
              aria-hidden="true"
              className="hidden shrink-0 grid-cols-[minmax(0,1fr)_6.5rem_8.5rem_5rem_1.5rem] gap-3 border-b border-border/70 bg-muted/30 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground md:grid"
            >
              <span>Nom</span>
              <span>Origine</span>
              <span>Ajouté</span>
              <span>Taille</span>
              <span />
            </div>
          )}
          {entries.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center px-6 py-10 sm:px-10">
              <span
                className={`mb-5 flex size-12 items-center justify-center rounded-lg ${surface} ${accent}`}
              >
                <Icon className="size-6" strokeWidth={1.7} />
              </span>
              <h3 className="text-lg font-semibold tracking-tight">Commencez dans {label}</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                Créez un fichier vierge ou importez un fichier de votre appareil. Il apparaîtra ici
                pour que vous puissiez le retrouver facilement.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  className={`gap-1.5 ${action}`}
                  disabled={creating}
                  aria-label="Créer un fichier"
                  onClick={() => void handleCreateBlankFile()}
                >
                  {creating ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Plus className="size-4" />
                  )}
                  {newFileLabel}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileUp className="size-4" />
                  Importer un fichier
                </Button>
              </div>
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="flex flex-1 flex-col items-start justify-center px-6 py-10 sm:px-10">
              <Search className="mb-4 size-6 text-muted-foreground" strokeWidth={1.6} />
              <h3 className="text-base font-semibold">Aucun résultat pour « {query.trim()} »</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Essayez un autre nom de fichier ou effacez la recherche.
              </p>
              <Button size="sm" variant="outline" className="mt-5" onClick={() => setQuery("")}>
                Effacer la recherche
              </Button>
            </div>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto">
              {visibleEntries.map((entry) => (
                <li key={entry.key}>
                  <button
                    type="button"
                    onClick={() => {
                      setUnsaved(false);
                      setPicked(entry);
                    }}
                    className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/45 focus-visible:bg-muted/45 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:grid md:grid-cols-[minmax(0,1fr)_6.5rem_8.5rem_5rem_1.5rem] md:gap-3 md:px-5"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-md ${surface} ${accent}`}
                      >
                        <Icon className="size-4" strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{entry.name}</span>
                        <span className="mt-0.5 block text-[11px] text-muted-foreground md:hidden">
                          {entry.source === "bureau" ? "Bureau" : "Catalogue"} ·{" "}
                          {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
                            entry.createdAt,
                          )}{" "}
                          · {Math.max(1, Math.round(entry.size / 1024))} Ko
                        </span>
                      </span>
                    </span>
                    <span className="hidden text-xs text-muted-foreground md:block">
                      {entry.source === "bureau" ? "Bureau" : "Catalogue"}
                    </span>
                    <span className="hidden text-xs text-muted-foreground md:block">
                      {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
                        entry.createdAt,
                      )}
                    </span>
                    <span className="hidden text-xs text-muted-foreground md:block">
                      {Math.max(1, Math.round(entry.size / 1024))} Ko
                    </span>
                    <ArrowUpRight className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 md:ml-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>

      <Dialog open={isModalOpen} onOpenChange={(open) => !generating && setIsModalOpen(open)}>
        <DialogContent showCloseButton={false} className="max-w-md gap-0 p-6 shadow-2xl">
          <div className="flex items-center justify-between border-b pb-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex size-8 items-center justify-center rounded-lg ${surface} ${accent}`}
              >
                <Icon className="size-4" />
              </span>
              <div>
                <DialogTitle className="text-base font-semibold">
                  Créer un rapport {label}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Choisissez la date du fichier source à utiliser.
                </DialogDescription>
              </div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Fermer la création du rapport"
              className="size-7"
              disabled={generating}
              onClick={() => setIsModalOpen(false)}
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="report-date-picker"
                className="block text-xs font-medium mb-1.5 text-muted-foreground"
              >
                Date du rapport
              </label>
              <Input
                id="report-date-picker"
                type="date"
                value={selectedDate}
                disabled={generating}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="h-10 text-sm font-mono"
              />
            </div>

            {/* Live Verification Status */}
            <div className="rounded-xl border p-3.5 text-xs bg-muted/30">
              {verifying ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  <span>Recherche du fichier source pour cette date…</span>
                </div>
              ) : matchedFile?.found ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>Fichier source trouvé</span>
                  </div>
                  <p className="text-muted-foreground pl-5.5 font-mono truncate">
                    {matchedFile.fileName}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
                    <AlertCircle className="size-4 shrink-0" />
                    <span>Aucun fichier source pour cette date</span>
                  </div>
                  <p className="text-muted-foreground pl-5.5">
                    Choisissez une autre date ou ajoutez le fichier correspondant dans le dossier
                    source. Exemple :{" "}
                    <code className="font-mono">DailyTransactions_20260301.csv</code>.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <Button
              variant="outline"
              size="sm"
              disabled={generating}
              onClick={() => setIsModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              size="sm"
              disabled={!matchedFile?.found || verifying || generating}
              onClick={handleGenerateReport}
              className="gap-1.5"
            >
              {generating ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Création du rapport…
                </>
              ) : (
                <>
                  <Plus className="size-3.5" />
                  Générer le rapport
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
