/**
 * Host open-app / assistant hand-off for the folders catalog.
 *
 * The desktop window manager listens for a `desktop:open-app` CustomEvent and
 * opens the target app in place (shared live stores, no reload). Routes and the
 * assistant request shapes are portable and live in `@dn/data-catalog/model`;
 * only the window event dispatch and the Moudir bridge call are host wiring.
 *
 * Event shape: `detail: { appId, route, props }`, `cancelable: true`. The desktop
 * listener calls `preventDefault()` when it claims the open.
 */

import {
  buildMoudirDatasetRequest,
  buildMoudirDatasetsRequest,
  CATALOG_ROUTE_BY_APP,
  type CatalogMoudirRequest,
  type CatalogTargetApp,
} from "@dn/data-catalog/model";
import { askMoudir } from "@/composition/desktop/core/moudir-bridge";
import { useDataStore } from "@/core/stores/data-store";

export {
  getCatalogExportDestination,
  getDesktopFileApp,
  getDesktopFileRoute,
} from "@dn/data-catalog/model";

export type FolderTargetApp = CatalogTargetApp;

/**
 * Dispatch the desktop open-app event for the given app id. Returns true when a
 * desktop listener claimed it (called `preventDefault`), false otherwise.
 */
export function openDesktopApp(appId: CatalogTargetApp, props?: Record<string, unknown>): boolean {
  if (typeof window === "undefined") return false;
  const event = new CustomEvent("desktop:open-app", {
    detail: { appId, route: CATALOG_ROUTE_BY_APP[appId], props },
    cancelable: true,
  });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function sendToMoudir({ question, ...attachments }: CatalogMoudirRequest): void {
  askMoudir(question, attachments);
}

function findDataset(id: string) {
  return useDataStore.getState().datasets.find((dataset) => dataset.id === id);
}

/** Open Moudir and hand off a question about a dataset (or folder) with its attachment. */
export function askMoudirAbout(datasetName: string, datasetId?: string): void {
  sendToMoudir(
    buildMoudirDatasetRequest(
      datasetName,
      datasetId,
      datasetId ? findDataset(datasetId) : undefined,
    ),
  );
}

/** Open Moudir with multiple datasets attached for comparative or bulk analysis. */
export function askMoudirAboutDatasets(datasets: Array<{ id: string; name: string }>): void {
  const request = buildMoudirDatasetsRequest(datasets, findDataset);
  if (request) sendToMoudir(request);
}
