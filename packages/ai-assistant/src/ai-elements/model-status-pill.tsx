"use client";

import { Badge } from "@dn/ui/badge";
import { Button } from "@dn/ui/button";
import { Progress } from "@dn/ui/progress";
import { cn } from "@dn/ui/utils";
import {
  Check,
  ChevronDown,
  Cpu,
  Download,
  Loader2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import { type ComponentType, type ReactNode, useState } from "react";
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorName,
  ModelSelectorSeparator,
  ModelSelectorTrigger,
} from "./model-selector";

/** One probed model as the pill lists it. */
export interface ModelPillRecord {
  key: string;
  label: string;
  family: string;
  lane: string;
  sizeLabel: string;
  downloadMb: number;
  sizeBytes?: number;
  downloadable: boolean;
  state: "present" | "missing" | "unknown";
  capabilities: { tools: boolean; thinking: boolean; vision: boolean };
}

/** Per-model download progress. */
export interface ModelPillDownload {
  percent: number;
  active: boolean;
  error: string | null;
}

/** Local-model status and actions supplied by the host runtime. */
export interface ModelPillStatus {
  kind: "not-ready" | "downloading" | "ready" | "error";
  label: string;
  model: string | null;
  records: ModelPillRecord[];
  chatModels: ModelPillRecord[];
  activeRecord: ModelPillRecord | null;
  downloads: Record<string, ModelPillDownload>;
  loading: boolean;
  download(key: string): Promise<void>;
  cancel(key: string): Promise<void>;
  refresh(): Promise<void>;
  selectModel(fileOrKey: string): void;
}

/** Host-bound pieces: online-only gate and the router anchor to the AI settings tab. */
export interface ModelStatusPillProps {
  status: ModelPillStatus;
  isOnline: boolean;
  OnlineModeGate: ComponentType<{
    children: ReactNode;
    title?: string;
    description?: string;
    compact?: boolean;
    inline?: boolean;
    className?: string;
  }>;
  SettingsLink: ComponentType<{
    href: string;
    className?: string;
    onClick?: () => void;
    children?: ReactNode;
  }>;
  canAccessSettings?: boolean;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1000) return `${(mb / 1024).toFixed(1)} Go`;
  return `${Math.round(mb)} Mo`;
}

/**
 * Interactive local-model status pill & switcher built on shadcn AI Elements ModelSelector.
 */
export function ModelStatusPill({
  status,
  isOnline,
  OnlineModeGate,
  SettingsLink: Link,
  canAccessSettings = true,
}: ModelStatusPillProps) {
  const [open, setOpen] = useState(false);

  const config = {
    ready: {
      Icon: Sparkles,
      tone: "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/15",
      title: "Modèle local prêt — Cliquez pour changer de modèle ou gérer les téléchargements",
    },
    downloading: {
      Icon: Loader2,
      tone: "border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-300 hover:bg-blue-500/15",
      title: "Modèle IA en cours de téléchargement — Cliquez pour voir la progression",
    },
    error: {
      Icon: TriangleAlert,
      tone: "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-300 hover:bg-amber-500/15",
      title: "Erreur modèle IA — repli en mode règles déterministes",
    },
    "not-ready": {
      Icon: Cpu,
      tone: "border-border bg-accent text-muted-foreground hover:bg-accent/80 hover:text-foreground",
      title: "Aucun modèle local détecté — Cliquez pour installer un modèle IA",
    },
  }[status.kind];

  const { Icon } = config;

  const downloadableRecords = status.records.filter(
    (r) => r.lane === "llm" && r.state !== "present",
  );

  return (
    <ModelSelector open={open} onOpenChange={setOpen}>
      <ModelSelectorTrigger asChild>
        <button
          type="button"
          aria-label="État du modèle IA et sélecteur"
          title={config.title}
          className={cn(
            "hidden lg:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer select-none",
            config.tone,
            open && "ring-2 ring-primary/40 border-primary/40",
          )}
        >
          <Icon
            className={cn("h-3.5 w-3.5 flex-none", status.kind === "downloading" && "animate-spin")}
          />
          <span className="truncate max-w-[140px]">{status.label}</span>
          <ChevronDown
            className={cn(
              "h-3 w-3 opacity-60 transition-transform duration-150 flex-none",
              open && "rotate-180",
            )}
          />
        </button>
      </ModelSelectorTrigger>

      <ModelSelectorContent>
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <span>Moteur IA local</span>
              <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px] font-medium">
                <ShieldCheck className="h-2.5 w-2.5 text-emerald-500" />
                Hors-ligne
              </Badge>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              llama.cpp (Rust) · 100 % sur votre machine
            </p>
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {status.chatModels.length} installé(s)
          </span>
        </div>

        {(isOnline || status.chatModels.length > 0) && (
          <ModelSelectorInput placeholder="Rechercher un modèle GGUF…" />
        )}

        <ModelSelectorList>
          <ModelSelectorEmpty>Aucun modèle correspondant.</ModelSelectorEmpty>

          {status.chatModels.length > 0 && (
            <ModelSelectorGroup heading="Modèles installés">
              {status.chatModels.map((record) => {
                const ggufFile = `${record.key}.gguf`;
                const isActive =
                  status.activeRecord?.key === record.key ||
                  status.model === ggufFile ||
                  status.model === record.key;

                return (
                  <ModelSelectorItem
                    key={record.key}
                    value={`${record.label} ${record.family} ${record.key}`}
                    onSelect={() => {
                      status.selectModel(record.key);
                      setOpen(false);
                    }}
                    className="cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <ModelSelectorName>{record.family}</ModelSelectorName>
                        <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-normal">
                          {record.sizeLabel}
                        </Badge>
                        {record.sizeBytes && (
                          <span className="text-[10px] text-muted-foreground tabular-nums">
                            {formatBytes(record.sizeBytes)}
                          </span>
                        )}
                      </div>
                      {(record.capabilities.tools || record.capabilities.thinking) && (
                        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                          {record.capabilities.tools && (
                            <span className="inline-flex items-center gap-0.5">
                              <Wrench className="h-2.5 w-2.5" /> SQL
                            </span>
                          )}
                          {record.capabilities.thinking && (
                            <span className="inline-flex items-center gap-0.5">
                              <Cpu className="h-2.5 w-2.5" /> Raisonnement
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {isActive && <Check className="h-4 w-4 flex-none text-primary" />}
                  </ModelSelectorItem>
                );
              })}
            </ModelSelectorGroup>
          )}

          {status.chatModels.length > 0 && downloadableRecords.length > 0 && (
            <ModelSelectorSeparator />
          )}

          {downloadableRecords.length > 0 && (
            <OnlineModeGate
              compact
              className="m-3"
              title="Téléchargement indisponible en mode Hors-ligne"
              description="Passez en mode En ligne pour télécharger un modèle GGUF. Une fois installé, il fonctionne 100 % hors-ligne."
            >
              <ModelSelectorGroup heading="Modèles disponibles (téléchargement unique)">
                {downloadableRecords.map((record) => {
                  const dl = status.downloads[record.key];
                  const isDownloading = dl?.active ?? false;
                  const pct = dl ? Math.max(0, Math.min(100, dl.percent)) : 0;

                  return (
                    <ModelSelectorItem
                      key={record.key}
                      value={`${record.label} ${record.family} ${record.key}`}
                      onSelect={() => {
                        if (!isDownloading) void status.download(record.key);
                      }}
                      className="items-start py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <ModelSelectorName className="block">{record.label}</ModelSelectorName>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                          <span>~{Math.round(record.downloadMb)} Mo</span>
                          {record.sizeLabel && <span>· {record.sizeLabel}</span>}
                        </div>

                        {isDownloading && (
                          <div className="pt-1 space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                              <span>Téléchargement…</span>
                              <span>{pct}%</span>
                            </div>
                            <Progress value={pct} className="h-1.5" />
                          </div>
                        )}

                        {!isDownloading && dl?.error && (
                          <p className="text-[11px] leading-snug text-destructive">{dl.error}</p>
                        )}
                      </div>

                      <div className="flex-none pt-0.5">
                        {isDownloading ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              void status.cancel(record.key);
                            }}
                          >
                            Annuler
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 gap-1 px-2.5 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              void status.download(record.key);
                            }}
                          >
                            <Download className="h-3 w-3" />
                            Installer
                          </Button>
                        )}
                      </div>
                    </ModelSelectorItem>
                  );
                })}
              </ModelSelectorGroup>
            </OnlineModeGate>
          )}
        </ModelSelectorList>

        <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs">
          <button
            type="button"
            onClick={() => void status.refresh()}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title="Vérifier le disque"
          >
            <RefreshCw className={cn("h-3 w-3", status.loading && "animate-spin")} />
            Actualiser
          </button>

          {canAccessSettings && (
            <Link
              href="/dashboard/settings?tab=ai"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <Settings className="h-3 w-3" />
              Paramètres IA
            </Link>
          )}
        </div>
      </ModelSelectorContent>
    </ModelSelector>
  );
}
