"use client";

import {
  AlertCircle,
  Bot,
  Check,
  FilePenLine,
  Loader2,
  MessageSquare,
  Save,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFoldersStore } from "@/core/stores/folders-store";
import { useWindowContext } from "@/features/desktop/core/menu/window-context";
import { askMoudir } from "@/features/desktop/core/moudir-bridge";
import {
  type EditableExportSource,
  renderEditableExport,
  type TelecomExportSnapshot,
} from "@/features/desktop/lib/editable-export";
import OfficeFileEditor from "@/features/desktop/screens/OfficeFileEditor";
import PlainFileViewer from "@/features/desktop/screens/PlainFileViewer";
import {
  type DesktopFile,
  useDesktopActions,
  useDesktopStore,
} from "@/features/desktop/store/desktop-store";
import { useAI } from "@/platform/ai/provider/use-ai";
import { readLocalFile, writeLocalFile } from "@/platform/electron/electron-fs";
import { formatBytes } from "@/shared/format";

interface DocumentEditorScreenProps {
  exportId?: string;
  fileId?: string;
  file?: DesktopFile;
  onUnsavedChange?: (dirty: boolean) => void;
}

const formatNames = { pdf: "PDF", xlsx: "Excel", docx: "Word", pptx: "PowerPoint" } as const;

const sections = [
  ["assistant", "Assistant métier"],
  ["revenueGroups", "Groupes de revenus"],
  ["status", "Statuts"],
  ["hourly", "Activité horaire"],
  ["canalShare", "Part des canaux"],
  ["canalAmount", "Montants par canal"],
  ["successRate", "Taux de réussite"],
  ["canalTable", "Tableau des canaux"],
  ["dailyTrend", "Tendance quotidienne"],
] as const;

function isEditableSource(
  value: unknown,
  kind: "pdf" | "xlsx" | "docx" | "pptx",
): value is EditableExportSource {
  if (!value || typeof value !== "object") return false;
  const source = value as Partial<EditableExportSource>;
  if (!source.data || typeof source.data !== "object") return false;
  if (source.type === "moudir") {
    const data = source.data as { options?: { title?: unknown }; messages?: unknown };
    return (
      kind === "pptx" && typeof data.options?.title === "string" && Array.isArray(data.messages)
    );
  }
  if (source.type !== "telecom") return false;
  const data = source.data as {
    reportDate?: unknown;
    fileName?: unknown;
    kpiRows?: unknown;
    overviewSections?: unknown;
    deckBrief?: unknown;
  };
  return (
    typeof data.reportDate === "string" &&
    typeof data.fileName === "string" &&
    Array.isArray(data.kpiRows) &&
    data.kpiRows.every(
      (row: unknown) =>
        Array.isArray(row) &&
        typeof row[0] === "string" &&
        (typeof row[1] === "string" || typeof row[1] === "number"),
    ) &&
    Array.isArray(data.overviewSections) &&
    (data.deckBrief == null ||
      (typeof data.deckBrief === "object" &&
        "brief" in data.deckBrief &&
        !!data.deckBrief.brief &&
        typeof data.deckBrief.brief === "object" &&
        "executiveSummary" in data.deckBrief.brief &&
        typeof data.deckBrief.brief.executiveSummary === "string" &&
        "keyFindings" in data.deckBrief.brief &&
        Array.isArray(data.deckBrief.brief.keyFindings) &&
        "recommendedActions" in data.deckBrief.brief &&
        Array.isArray(data.deckBrief.brief.recommendedActions)))
  );
}

function fieldClassName() {
  return "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";
}

export default function DocumentEditorScreen({
  exportId,
  fileId,
  file,
  onUnsavedChange,
}: DocumentEditorScreenProps) {
  const storedFile = useDesktopStore((state) =>
    state.desktopFiles.find((item) => item.id === fileId),
  );
  const resolvedFile = file ?? storedFile;
  const catalogExport = useFoldersStore((state) =>
    state.catalogExports.find((item) => item.id === (exportId ?? resolvedFile?.exportId)),
  );
  const updateCatalogExport = useFoldersStore((state) => state.updateCatalogExport);
  const [source, setSource] = useState<EditableExportSource | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "legacy" | "error">("loading");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const editRevision = useRef(0);
  const winCtx = useWindowContext();
  const { openApp } = useDesktopActions();
  const ai = useAI();
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    const handleBeforeClose = (event: Event) => {
      const customEvent = event as CustomEvent<{ windowId: string }>;
      if (customEvent.detail?.windowId !== winCtx?.windowId) return;
      if (!dirty) return;
      const ok = window.confirm("Abandonner les modifications non enregistrées ?");
      if (!ok) {
        customEvent.preventDefault();
      }
    };
    window.addEventListener("desktop:before-close-window", handleBeforeClose);
    return () => {
      window.removeEventListener("desktop:before-close-window", handleBeforeClose);
    };
  }, [dirty, winCtx?.windowId]);

  useEffect(() => {
    void previewRevision;
    if (catalogExport?.kind !== "pdf") {
      setPreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    void readLocalFile(catalogExport.path)
      .then((bytes) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        setPreviewUrl(objectUrl);
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [catalogExport?.kind, catalogExport?.path, previewRevision]);

  useEffect(() => {
    let active = true;
    setSource(null);
    setDirty(false);
    setSaved(false);
    setError(null);
    if (!catalogExport?.sourcePath) {
      setLoadState("legacy");
      return;
    }
    setLoadState("loading");
    void readLocalFile(catalogExport.sourcePath)
      .then((bytes) => {
        if (!active) return;
        const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
        if (!isEditableSource(parsed, catalogExport.kind))
          throw new Error("Source de document invalide.");
        setSource(parsed);
        setLoadState("ready");
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          cause instanceof Error ? cause.message : "Impossible de lire la source du document.",
        );
        setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [catalogExport?.kind, catalogExport?.sourcePath]);

  function edit(next: EditableExportSource) {
    editRevision.current += 1;
    setSource(next);
    setDirty(true);
    setSaved(false);
    setError(null);
  }

  async function save() {
    if (!catalogExport?.sourcePath || !source || saving || !dirty) return;
    setSaving(true);
    setError(null);
    try {
      const revisionAtStart = editRevision.current;
      const [previousDocument, previousSource] = await Promise.all([
        readLocalFile(catalogExport.path),
        readLocalFile(catalogExport.sourcePath),
      ]);
      const bytes = await renderEditableExport(source, catalogExport.kind);
      const sourceBytes = new TextEncoder().encode(JSON.stringify(source));
      let documentWritten = false;
      try {
        await writeLocalFile(catalogExport.path, bytes);
        documentWritten = true;
        await writeLocalFile(catalogExport.sourcePath, sourceBytes.buffer as ArrayBuffer);
      } catch (writeError) {
        if (documentWritten) {
          // The bridge has no atomic multi-file write; restore both managed files.
          await writeLocalFile(catalogExport.sourcePath, previousSource).catch(() => {});
          await writeLocalFile(catalogExport.path, previousDocument).catch(() => {});
        }
        throw writeError;
      }
      updateCatalogExport(catalogExport.id, { size: bytes.byteLength });
      if (editRevision.current === revisionAtStart) {
        setDirty(false);
        setSaved(true);
      }
      setPreviewRevision((revision) => revision + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  const telecom = source?.type === "telecom" ? source.data : null;
  const moudir = source?.type === "moudir" ? source.data : null;

  function editBrief(
    transform: (
      brief: NonNullable<TelecomExportSnapshot["deckBrief"]>["brief"],
    ) => NonNullable<TelecomExportSnapshot["deckBrief"]>["brief"],
  ) {
    if (!telecom?.deckBrief) return;
    edit({
      type: "telecom",
      data: {
        ...telecom,
        deckBrief: { ...telecom.deckBrief, brief: transform(telecom.deckBrief.brief) },
      },
    });
  }

  const handleAskMoudir = useCallback(() => {
    if (!catalogExport) return;
    const contextDesc = telecom
      ? `Rapport Télécom du ${telecom.reportDate} (${telecom.fileName}), avec ${telecom.kpiRows.length} indicateurs.`
      : moudir
        ? `Présentation Moudir "${moudir.options.title || "Sans titre"}" avec ${moudir.messages.length} messages.`
        : `Document ${catalogExport.name}`;

    askMoudir(
      `Je consulte et modifie le document "${catalogExport.name}" (${contextDesc}). Peux-tu m'assister dans l'analyse de ces données et me faire des recommandations pertinentes ?`,
      {
        openApp,
        file: {
          id: catalogExport.id,
          name: catalogExport.name,
          format: catalogExport.kind,
        },
      },
    );
  }, [catalogExport, telecom, moudir, openApp]);

  const handleEnhanceSummaryWithAI = async () => {
    if (!telecom?.deckBrief) return;
    setAiLoading(true);
    try {
      const kpisText = telecom.kpiRows.map(([k, v]) => `${k}: ${v}`).join(", ");
      const findingsText = telecom.deckBrief.brief.keyFindings
        .map((f) => `${f.title}: ${f.summary}`)
        .join("; ");
      const currentSummary = telecom.deckBrief.brief.executiveSummary;

      const res = await ai.generate({
        system:
          "Tu es Moudir, assistant exécutif de haut niveau pour les télécoms et la finance. Rédige un résumé exécutif synthétique, professionnel et percutant en français.",
        prompt: `Améliore et synthétise ce résumé exécutif pour le rapport du ${telecom.reportDate} :
Indicateurs : ${kpisText}
Constats clés : ${findingsText}
Résumé actuel : ${currentSummary}

Rédige uniquement le nouveau résumé exécutif amélioré.`,
      });

      if (res?.text?.trim()) {
        editBrief((b) => ({
          ...b,
          executiveSummary: res.text.trim(),
        }));
        toast.success("Résumé exécutif amélioré avec Moudir IA");
      }
    } catch {
      toast.error("Assistant Moudir IA non disponible");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuggestActionWithAI = async () => {
    if (!telecom?.deckBrief) return;
    setAiLoading(true);
    try {
      const kpisText = telecom.kpiRows.map(([k, v]) => `${k}: ${v}`).join(", ");
      const existing = telecom.deckBrief.brief.recommendedActions.join("; ");

      const res = await ai.generate({
        system:
          "Tu es Moudir, conseiller opérationnel pour les télécoms. Propose une action recommandée concrète, courte et exploitable en une phrase en français.",
        prompt: `Propose une action recommandée pour le rapport du ${telecom.reportDate} :
Indicateurs : ${kpisText}
Actions déjà planifiées : ${existing}

Donne uniquement la phrase de recommandation.`,
      });

      const newAction = res?.text?.trim();
      if (newAction) {
        editBrief((b) => ({
          ...b,
          recommendedActions: [...b.recommendedActions, newAction],
        }));
        toast.success("Nouvelle action recommandée générée par Moudir IA");
      }
    } catch {
      toast.error("Assistant Moudir IA non disponible");
    } finally {
      setAiLoading(false);
    }
  };

  // A desktop file is the exact copy the user opened. The catalog export is a separate snapshot.
  const ordinary = resolvedFile ?? catalogExport;
  const isOfficeFile =
    ordinary &&
    (ordinary.kind === "xlsx" ||
      ordinary.kind === "docx" ||
      ordinary.kind === "pptx" ||
      ordinary.kind === "csv");

  const viewMode: "office" | "form" = (() => {
    if (catalogExport?.sourcePath) return "form";
    if (
      ordinary?.kind === "xlsx" ||
      ordinary?.kind === "docx" ||
      ordinary?.kind === "pptx" ||
      ordinary?.kind === "csv"
    ) {
      if (catalogExport && !resolvedFile) return "form";
      return "office";
    }
    return "form";
  })();

  if (viewMode === "office" && isOfficeFile && ordinary) {
    return (
      <OfficeFileEditor
        file={{
          id: resolvedFile?.id,
          name: ordinary.name,
          kind: ordinary.kind as "xlsx" | "docx" | "pptx" | "csv",
          path: ordinary.path,
          dataUrl: "dataUrl" in ordinary ? ordinary.dataUrl : undefined,
        }}
        onDirtyChange={onUnsavedChange}
      />
    );
  }

  if (
    !catalogExport &&
    resolvedFile &&
    (resolvedFile.kind === "csv" || resolvedFile.kind === "json" || resolvedFile.kind === "report")
  ) {
    return <PlainFileViewer file={resolvedFile} />;
  }

  if (!catalogExport) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Sélectionnez un export du catalogue.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-muted/25 text-foreground">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-5 py-3 shadow-xs">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FilePenLine className="size-4" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight">
              {catalogExport.name}
            </h1>
            <p className="text-xs text-muted-foreground">
              {formatNames[catalogExport.kind]} · {formatBytes(catalogExport.size)} · Copie du
              catalogue
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void handleAskMoudir()}>
            <Sparkles className="mr-1.5 size-3.5 text-primary" />
            Demander à Moudir
          </Button>
          {loadState === "ready" && (
            <Button size="sm" onClick={() => void save()} disabled={!dirty || saving}>
              <Save className="mr-1.5 size-3.5" />
              {saving ? "Enregistrement…" : "Enregistrer dans le catalogue"}
            </Button>
          )}
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="mx-5 mt-4 flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <AlertCircle className="size-4" />
          {error}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-7xl items-start gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <main className="min-w-0 space-y-7 rounded-xl border border-border/70 bg-card px-5 py-6 shadow-xs sm:px-8 sm:py-8">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-primary">
                Modifier le document
              </p>
              <h2 className="text-2xl font-semibold tracking-tight">Contenu de l&apos;export</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Les changements régénèrent la copie conservée dans le catalogue.
              </p>
            </div>
            {loadState === "loading" && (
              <p className="text-sm text-muted-foreground">Chargement de la source…</p>
            )}
            {loadState === "legacy" && (
              <p className="rounded-md border border-border bg-muted/30 p-4 text-sm">
                Cet export n&apos;a pas de source modifiable. Lecture dans l&apos;application.
              </p>
            )}
            {loadState === "error" && (
              <p className="text-sm text-muted-foreground">
                La copie reste disponible dans son format d&apos;origine.
              </p>
            )}
            {telecom && (
              <>
                <section className="space-y-4" aria-label="Informations du rapport">
                  <h3 className="border-b border-border pb-2 text-sm font-semibold">
                    Informations du rapport
                  </h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5 text-xs font-medium">
                      Date du rapport
                      <input
                        className={fieldClassName()}
                        value={telecom.reportDate}
                        onChange={(event) =>
                          edit({
                            type: "telecom",
                            data: { ...telecom, reportDate: event.target.value },
                          })
                        }
                      />
                    </label>
                    <label className="space-y-1.5 text-xs font-medium">
                      Fichier source
                      <input
                        className={fieldClassName()}
                        value={telecom.fileName}
                        onChange={(event) =>
                          edit({
                            type: "telecom",
                            data: { ...telecom, fileName: event.target.value },
                          })
                        }
                      />
                    </label>
                  </div>
                  {telecom.deckBrief && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">
                          Synthèse exécutive
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 gap-1 px-2 text-xs text-primary hover:text-primary"
                          onClick={() => void handleEnhanceSummaryWithAI()}
                          disabled={aiLoading}
                        >
                          {aiLoading ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Sparkles className="size-3" />
                          )}
                          Améliorer avec Moudir IA
                        </Button>
                      </div>
                      <label className="block space-y-1.5 text-xs font-medium">
                        Résumé exécutif
                        <textarea
                          className={`${fieldClassName()} min-h-28 resize-y`}
                          value={telecom.deckBrief.brief.executiveSummary}
                          onChange={(event) =>
                            editBrief((brief) => ({
                              ...brief,
                              executiveSummary: event.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>
                  )}
                  {telecom.deckBrief?.brief.keyFindings.map((finding, index) => (
                    <div key={index} className="space-y-2 border-l-2 border-border pl-3">
                      <label className="block space-y-1.5 text-xs font-medium">
                        Titre du constat {index + 1}
                        <input
                          className={fieldClassName()}
                          value={finding.title}
                          onChange={(event) =>
                            editBrief((brief) => ({
                              ...brief,
                              keyFindings: brief.keyFindings.map((item, i) =>
                                i === index ? { ...item, title: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </label>
                      <label className="block space-y-1.5 text-xs font-medium">
                        Résumé du constat {index + 1}
                        <textarea
                          className={`${fieldClassName()} min-h-20 resize-y`}
                          value={finding.summary}
                          onChange={(event) =>
                            editBrief((brief) => ({
                              ...brief,
                              keyFindings: brief.keyFindings.map((item, i) =>
                                i === index ? { ...item, summary: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </label>
                    </div>
                  ))}
                  {telecom.deckBrief && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">
                          Actions recommandées
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 gap-1 px-2 text-xs text-primary hover:text-primary"
                          onClick={() => void handleSuggestActionWithAI()}
                          disabled={aiLoading}
                        >
                          {aiLoading ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Sparkles className="size-3" />
                          )}
                          Suggérer une action IA
                        </Button>
                      </div>
                      {telecom.deckBrief.brief.recommendedActions.map((action, index) => (
                        <label key={index} className="block space-y-1.5 text-xs font-medium">
                          Action recommandée {index + 1}
                          <input
                            className={fieldClassName()}
                            value={action}
                            onChange={(event) =>
                              editBrief((brief) => ({
                                ...brief,
                                recommendedActions: brief.recommendedActions.map((item, i) =>
                                  i === index ? event.target.value : item,
                                ),
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </section>
                <section className="space-y-3" aria-label="Indicateurs clés">
                  <h3 className="border-b border-border pb-2 text-sm font-semibold">
                    Indicateurs clés
                  </h3>
                  <div className="space-y-2">
                    {telecom.kpiRows.map(([label, value], index) => (
                      <div key={index} className="grid gap-2 sm:grid-cols-2">
                        <label className="text-xs font-medium">
                          Libellé {index + 1}
                          <input
                            className={`${fieldClassName()} mt-1.5`}
                            value={label}
                            onChange={(event) =>
                              edit({
                                type: "telecom",
                                data: {
                                  ...telecom,
                                  kpiRows: telecom.kpiRows.map((row, i) =>
                                    i === index ? [event.target.value, row[1]] : row,
                                  ),
                                },
                              })
                            }
                          />
                        </label>
                        <label className="text-xs font-medium">
                          Valeur de {label}
                          <input
                            className={`${fieldClassName()} mt-1.5`}
                            value={value}
                            onChange={(event) =>
                              edit({
                                type: "telecom",
                                data: {
                                  ...telecom,
                                  kpiRows: telecom.kpiRows.map((row, i) =>
                                    i === index ? [row[0], event.target.value] : row,
                                  ),
                                },
                              })
                            }
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                </section>
                {telecom.statusData && telecom.statusData.length > 0 && (
                  <section className="space-y-3" aria-label="Statuts">
                    <h3 className="border-b border-border pb-2 text-sm font-semibold">Statuts</h3>
                    <div className="space-y-3">
                      {telecom.statusData.map((row, index) => (
                        <div key={index} className="grid gap-2 sm:grid-cols-3">
                          <label className="text-xs font-medium">
                            Statuts {index + 1} · Statut
                            <input
                              className={`${fieldClassName()} mt-1.5`}
                              value={row.status}
                              onChange={(event) =>
                                edit({
                                  type: "telecom",
                                  data: {
                                    ...telecom,
                                    statusData: telecom.statusData.map((r, i) =>
                                      i === index ? { ...r, status: event.target.value } : r,
                                    ),
                                  },
                                })
                              }
                            />
                          </label>
                          <label className="text-xs font-medium">
                            Statuts {index + 1} · Nombre
                            <input
                              className={`${fieldClassName()} mt-1.5`}
                              value={row.count}
                              onChange={(event) => {
                                const val = event.target.value;
                                const parsed = Number(val);
                                edit({
                                  type: "telecom",
                                  data: {
                                    ...telecom,
                                    statusData: telecom.statusData.map((r, i) =>
                                      i === index
                                        ? {
                                            ...r,
                                            count:
                                              Number.isNaN(parsed) || val === ""
                                                ? (val as unknown as number)
                                                : parsed,
                                          }
                                        : r,
                                    ),
                                  },
                                });
                              }}
                            />
                          </label>
                          <label className="text-xs font-medium">
                            Statuts {index + 1} · Montant
                            <input
                              className={`${fieldClassName()} mt-1.5`}
                              value={row.amount}
                              onChange={(event) => {
                                const val = event.target.value;
                                const parsed = Number(val);
                                edit({
                                  type: "telecom",
                                  data: {
                                    ...telecom,
                                    statusData: telecom.statusData.map((r, i) =>
                                      i === index
                                        ? {
                                            ...r,
                                            amount:
                                              Number.isNaN(parsed) || val === ""
                                                ? (val as unknown as number)
                                                : parsed,
                                          }
                                        : r,
                                    ),
                                  },
                                });
                              }}
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                <section className="space-y-3" aria-label="Sections visibles">
                  <h3 className="border-b border-border pb-2 text-sm font-semibold">
                    Sections visibles
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {sections.map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={telecom.overviewSections.includes(key)}
                          onChange={(event) =>
                            edit({
                              type: "telecom",
                              data: {
                                ...telecom,
                                overviewSections: event.target.checked
                                  ? [...telecom.overviewSections, key]
                                  : telecom.overviewSections.filter((item) => item !== key),
                              },
                            })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </section>
              </>
            )}
            {moudir && (
              <>
                <section className="space-y-4" aria-label="Présentation">
                  <h3 className="border-b border-border pb-2 text-sm font-semibold">
                    Présentation
                  </h3>
                  <label className="block space-y-1.5 text-xs font-medium">
                    Titre
                    <input
                      className={fieldClassName()}
                      value={moudir.options.title}
                      onChange={(event) =>
                        edit({
                          type: "moudir",
                          data: {
                            ...moudir,
                            options: { ...moudir.options, title: event.target.value },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="block space-y-1.5 text-xs font-medium">
                    Sous-titre
                    <input
                      className={fieldClassName()}
                      value={moudir.options.subtitle ?? ""}
                      onChange={(event) =>
                        edit({
                          type: "moudir",
                          data: {
                            ...moudir,
                            options: { ...moudir.options, subtitle: event.target.value },
                          },
                        })
                      }
                    />
                  </label>
                </section>
                <section className="space-y-3" aria-label="Messages du rapport">
                  <h3 className="border-b border-border pb-2 text-sm font-semibold">
                    Messages du rapport
                  </h3>
                  {moudir.messages
                    .filter((message) => message.role === "assistant")
                    .map((message) => (
                      <label key={message.id} className="block space-y-1.5 text-xs font-medium">
                        Analyse
                        <textarea
                          className={`${fieldClassName()} min-h-28 resize-y`}
                          value={message.content}
                          onChange={(event) =>
                            edit({
                              type: "moudir",
                              data: {
                                ...moudir,
                                messages: moudir.messages.map((item) =>
                                  item.id === message.id
                                    ? { ...item, content: event.target.value }
                                    : item,
                                ),
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                </section>
              </>
            )}
            {catalogExport.kind === "pdf" && previewUrl && (
              <section className="space-y-3" aria-label="Aperçu PDF">
                <h3 className="border-b border-border pb-2 text-sm font-semibold">Aperçu PDF</h3>
                <iframe
                  title="Aperçu PDF du catalogue"
                  src={previewUrl}
                  className="h-[32rem] w-full rounded-lg border border-border bg-muted shadow-sm"
                />
              </section>
            )}
          </main>
          <aside
            className="h-fit space-y-5 rounded-xl border border-border/70 bg-card p-5 shadow-xs lg:sticky lg:top-5"
            aria-label="Détails de l'export"
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                État
              </p>
              <p className="mt-2 flex items-center gap-2 text-sm">
                {dirty ? (
                  <>
                    <span className="size-2 rounded-full bg-amber-500" />
                    Modifications non enregistrées
                  </>
                ) : saved ? (
                  <>
                    <Check className="size-4 text-emerald-600" />
                    Enregistré dans le catalogue
                  </>
                ) : (
                  "À jour"
                )}
              </p>
            </div>
            <div className="space-y-1 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Aperçu du contenu
              </p>
              <p>
                {telecom
                  ? `${telecom.kpiRows.length} indicateurs · ${telecom.overviewSections.length} sections`
                  : moudir
                    ? `${moudir.messages.length} messages`
                    : formatNames[catalogExport.kind]}
              </p>
            </div>
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                <Bot className="size-3.5 text-primary" />
                <span>Assistant Moudir</span>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Analysez ce document, optimisez la synthèse exécutive ou posez vos questions à
                Moudir.
              </p>
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5 text-xs bg-background/80 hover:bg-background"
                onClick={() => void handleAskMoudir()}
              >
                <MessageSquare className="size-3.5 text-primary" />
                Demander à Moudir
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Le fichier exporté à l&apos;extérieur du catalogue reste indépendant de cette copie.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
