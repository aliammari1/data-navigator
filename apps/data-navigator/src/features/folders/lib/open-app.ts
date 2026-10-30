"use client";

/**
 * App-open contract for the folders catalog.
 *
 * The desktop window manager listens for a `desktop:open-app` CustomEvent and
 * opens the target app in-place (shared live stores, no reload). The folders
 * screen uses this to open the import flow or to open the frozen analytics
 * report (Télécom) for a dataset.
 *
 * Shape: `detail: { appId, route }`, `cancelable: true`. The desktop listener
 * calls `preventDefault()` when it claims the open. We keep a `route` for the
 * classic (non-desktop) fallback even though the folders screen is normally
 * hosted inside the desktop.
 */

import { useDataStore } from "@/core/stores/data-store";
import { askMoudir, type MoudirBridgeFile } from "@/features/desktop/core/moudir-bridge";

export type FolderTargetApp =
  | "upload"
  | "telecom"
  | "moudir"
  | "moudir-chat"
  | "pdf-viewer"
  | "document-editor";

export function getCatalogExportDestination(kind: string, id: string) {
  const isPdf = kind === "pdf";
  return {
    appId: isPdf ? ("pdf-viewer" as const) : ("document-editor" as const),
    route: `/dashboard/${isPdf ? "pdf" : "document"}/${encodeURIComponent(id)}`,
  };
}

export function getDesktopFileApp(kind: string): "pdf-viewer" | "document-editor" {
  return kind === "pdf" ? "pdf-viewer" : "document-editor";
}

export function getDesktopFileRoute(id: string): string {
  return `/dashboard/file/${encodeURIComponent(id)}`;
}

const ROUTE_BY_APP: Record<FolderTargetApp, string> = {
  upload: "/dashboard/upload",
  telecom: "/dashboard/telecom-report/overview",
  moudir: "/dashboard/data-formulator",
  "moudir-chat": "/dashboard/moudir",
  "pdf-viewer": "/dashboard/telecom-report/overview",
  "document-editor": "/dashboard/folders",
};

/**
 * Dispatch the desktop open-app event for the given app id. Returns true when a
 * desktop listener claimed it (called `preventDefault`), false otherwise.
 */
export function openDesktopApp(appId: FolderTargetApp, props?: Record<string, unknown>): boolean {
  if (typeof window === "undefined") return false;
  const event = new CustomEvent("desktop:open-app", {
    detail: { appId, route: ROUTE_BY_APP[appId], props },
    cancelable: true,
  });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

/**
 * Open the Moudir assistant and hand off a question about a dataset via the
 * bulletproof unified Moudir bridge with full attachment support.
 */
export function askMoudirAbout(datasetName: string, datasetId?: string): void {
  let file: MoudirBridgeFile | undefined;
  if (datasetId) {
    const ds = useDataStore.getState().datasets.find((d) => d.id === datasetId);
    const format = ds?.format || "dataset";
    const fileName = datasetName.includes(".")
      ? datasetName
      : `${datasetName}.${format === "dataset" ? "csv" : format}`;
    file = {
      id: datasetId,
      name: fileName,
      format,
      metadata: ds
        ? {
            rowCount: ds.rowCount,
            sizeBytes: ds.sizeBytes,
            columns: ds.columns?.length,
          }
        : undefined,
    };
  }

  askMoudir(
    `Analyse le jeu de données « ${datasetName} » : résume sa structure, sa qualité et les points notables.`,
    { datasetId, file },
  );
}

/**
 * Open Moudir with multiple datasets attached for comparative or bulk analysis.
 */
export function askMoudirAboutDatasets(datasets: Array<{ id: string; name: string }>): void {
  if (datasets.length === 0) return;
  if (datasets.length === 1) {
    askMoudirAbout(datasets[0].name, datasets[0].id);
    return;
  }
  const names = datasets.map((d) => `« ${d.name} »`).join(", ");
  const files: MoudirBridgeFile[] = datasets.map((d) => {
    const ds = useDataStore.getState().datasets.find((item) => item.id === d.id);
    const format = ds?.format || "dataset";
    const fileName = d.name.includes(".")
      ? d.name
      : `${d.name}.${format === "dataset" ? "csv" : format}`;
    return {
      id: d.id,
      name: fileName,
      format,
      metadata: ds
        ? {
            rowCount: ds.rowCount,
            sizeBytes: ds.sizeBytes,
            columns: ds.columns?.length,
          }
        : undefined,
    };
  });
  askMoudir(
    `Analyse comparativement les jeux de données sélectionnés (${names}) : compare leurs structures, volumétries et métriques clés.`,
    { datasetId: datasets[0].id, files },
  );
}
