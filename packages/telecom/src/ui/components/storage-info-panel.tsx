"use client";

import { Button } from "@dn/ui/button";
import {
  Camera,
  Database,
  FileSpreadsheet,
  FileText,
  HardDrive,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useStorageInfoPanel } from "../hooks/use-storage-info-panel";
import { type TelecomDatasetVersion, telecomRuntimeHost } from "../host-runtime-ports";
import { Section } from "./section";

interface StorageInfoPanelProps {
  tableName?: string | null;
  datasetId?: string | null;
}

export function StorageInfoPanel({ tableName, datasetId }: StorageInfoPanelProps) {
  const { Link, nativeBridges, pickSavePath } = telecomRuntimeHost.get();
  const { clearing, datasetCount, targetDatasetKey, clearDatasetCache } = useStorageInfoPanel(
    tableName,
    datasetId,
  );
  const [versions, setVersions] = useState<TelecomDatasetVersion[]>([]);
  const [snapshotting, setSnapshotting] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingTypst, setExportingTypst] = useState(false);

  const loadVersions = useCallback(async () => {
    const api = nativeBridges().versions;
    if (!api || !targetDatasetKey) return;
    try {
      const list = await api.list(targetDatasetKey);
      setVersions(list);
    } catch {
      setVersions([]);
    }
  }, [targetDatasetKey]);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  const handleSnapshot = async () => {
    const api = nativeBridges().versions;
    if (!api || !targetDatasetKey) return;
    setSnapshotting(true);
    try {
      const v = await api.snapshot(targetDatasetKey);
      toast.success(
        `Snapshot Parquet chiffré v${v.version} créé (${Math.round(v.sizeBytes / 1024)} Ko).`,
      );
      await loadVersions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec du snapshot Parquet");
    } finally {
      setSnapshotting(false);
    }
  };

  const handleNativeExcelExport = async () => {
    const api = nativeBridges().office;
    if (!api || !targetDatasetKey) return;
    const targetPath = await pickSavePath({
      title: "Exporter le dataset en Excel (.xlsx)",
      defaultPath: `${targetDatasetKey}.xlsx`,
      filters: [{ name: "Excel Workbook", extensions: ["xlsx"] }],
    });
    if (!targetPath) return;
    setExportingXlsx(true);
    try {
      const res = await api.exportDatasetToExcel(targetDatasetKey, targetPath);
      toast.success(
        `Export Excel natif terminé (${res.rowsWritten.toLocaleString("fr-FR")} lignes).`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'export Excel natif");
    } finally {
      setExportingXlsx(false);
    }
  };

  const handleTypstPdfExport = async () => {
    const api = nativeBridges().office;
    if (!api?.exportTypstPdf || !targetDatasetKey) return;
    const targetPath = await pickSavePath({
      title: "Exporter le rapport exécutif PDF (Typst)",
      defaultPath: `${targetDatasetKey}-rapport.pdf`,
      filters: [{ name: "PDF Document", extensions: ["pdf"] }],
    });
    if (!targetPath) return;
    setExportingTypst(true);
    try {
      const res = await api.exportTypstPdf({
        title: `Rapport Data Navigator — ${targetDatasetKey}`,
        subtitle: `Généré localement (Typst) · ${new Date().toLocaleDateString("fr-FR")}`,
        sections: [
          {
            heading: "Catalogue DuckDB",
            body: `Dataset actif : ${targetDatasetKey}. Datasets enregistrés : ${datasetCount ?? 0}. Versions archivées : ${versions.length}.`,
          },
        ],
        targetPath,
      });
      toast.success(
        `Rapport PDF Typst généré (${res.pages} page(s), ${Math.round(res.bytes / 1024)} Ko).`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'export PDF Typst");
    } finally {
      setExportingTypst(false);
    }
  };

  const busy = (active: boolean) =>
    active ? <RefreshCw className="size-3.5 animate-spin" /> : null;

  return (
    <Section
      title="Stockage local"
      description="Cache chiffré du jeu de données actif, versions archivées et exports natifs."
      icon={<Database className="size-4" />}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-muted/30 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex size-9 flex-none items-center justify-center rounded-lg bg-primary/10 text-primary"
              aria-hidden
            >
              <HardDrive className="size-4" />
            </span>
            <div className="min-w-0">
              <div
                className="truncate font-mono text-sm font-medium text-foreground"
                title={targetDatasetKey ?? undefined}
              >
                {targetDatasetKey ?? "Aucun jeu de données actif"}
              </div>
              <div className="text-xs text-muted-foreground">
                Parquet chiffré
                {datasetCount !== null &&
                  ` · ${datasetCount} jeu${datasetCount > 1 ? "x" : ""} de données dans le catalogue`}
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearDatasetCache}
            disabled={clearing || !targetDatasetKey}
            className="h-8 gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            {busy(clearing) ?? <Trash2 className="size-3.5" />}
            Supprimer le Cache
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              key: "snapshot",
              icon: Camera,
              title: "Créer une Version",
              hint: "Archive Parquet chiffrée de l'état actuel",
              onClick: handleSnapshot,
              running: snapshotting,
            },
            {
              key: "excel",
              icon: FileSpreadsheet,
              title: "Exporter en Excel",
              hint: "Classeur .xlsx du jeu de données",
              onClick: handleNativeExcelExport,
              running: exportingXlsx,
            },
            {
              key: "pdf",
              icon: FileText,
              title: "Rapport PDF",
              hint: "Synthèse exécutive générée localement",
              onClick: handleTypstPdfExport,
              running: exportingTypst,
            },
          ].map(({ key, icon: Icon, title, hint, onClick, running }) => (
            <button
              key={key}
              type="button"
              onClick={() => void onClick()}
              disabled={running || !targetDatasetKey}
              className="group flex items-start gap-3 rounded-xl border border-border bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 disabled:pointer-events-none disabled:opacity-50"
            >
              <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                {busy(running) ?? <Icon className="size-4" />}
              </span>
              <span className="min-w-0 space-y-0.5">
                <span className="block text-sm font-medium text-foreground">{title}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between px-1">
            <h4 className="text-sm font-medium text-foreground">Versions archivées</h4>
            <span className="text-xs tabular-nums text-muted-foreground">{versions.length}</span>
          </div>
          {versions.length > 0 ? (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {versions.map((v) => (
                <div
                  key={v.version}
                  className="flex items-center justify-between gap-3 bg-card px-4 py-2.5 text-xs"
                >
                  <span className="font-medium text-foreground">Version {v.version}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {Math.max(1, Math.round(v.sizeBytes / 1024)).toLocaleString("fr-FR")} Ko
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-xs text-muted-foreground">
              Aucune version archivée. Créez une version pour conserver l&apos;état actuel.
            </p>
          )}
        </div>

        <p className="px-1 text-xs text-muted-foreground">
          L&apos;espace disque global et le stockage persistant se gèrent dans{" "}
          <Link
            href="/dashboard/settings?tab=storage"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Réglages › Stockage
          </Link>
          .
        </p>
      </div>
    </Section>
  );
}
