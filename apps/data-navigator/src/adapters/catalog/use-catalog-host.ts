import type { CatalogHostPorts } from "@dn/data-catalog";
import { useAppCommands } from "@dn/desktop/app-commands";
import { WINDOW_DROP_EVENT, type WindowDropDetail } from "@dn/desktop/dnd";
import { useWindowId } from "@dn/desktop/ui";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "sonner";
import { useAI } from "@/adapters/ai/provider";
import { deleteLocalFile } from "@/adapters/desktop/desktop-fs";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";
import { askMoudirAbout, askMoudirAboutDatasets, openDesktopApp } from "./open-app";

const notify: CatalogHostPorts["notify"] = {
  success: (message) => {
    toast.success(message);
  },
  error: (message) => {
    toast.error(message);
  },
  info: (message, options) => {
    toast.info(message, options);
  },
};

const subscribeWindowDrop: CatalogHostPorts["subscribeWindowDrop"] = (handler) => {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<WindowDropDetail>).detail;
    if (!detail) return;
    handler({
      windowId: detail.windowId,
      appId: detail.appId,
      payload: detail.payload
        ? {
            kind:
              detail.payload.kind === "dataset" || detail.payload.kind === "file"
                ? detail.payload.kind
                : "folder",
            id: detail.payload.id,
            label: detail.payload.label ?? detail.payload.id,
            meta: detail.payload.meta,
          }
        : undefined,
    });
  };
  window.addEventListener(WINDOW_DROP_EVENT, listener);
  return () => window.removeEventListener(WINDOW_DROP_EVENT, listener);
};

const resolveDesktopFile: CatalogHostPorts["resolveDesktopFile"] = (id) =>
  useDesktopStore.getState().desktopFiles.find((file) => file.id === id);

const setFolderColor: CatalogHostPorts["setFolderColor"] = (id, color) => {
  // folders-store has no setColor; patch through the store's raw setter so
  // persistence stays on the single `data-navigator-folders` store.
  useFoldersStore.setState((state) => ({
    folders: state.folders.map((folder) => (folder.id === id ? { ...folder, color } : folder)),
  }));
};

/**
 * Binds the single app-owned datasets/folders stores and host runtime services
 * (router, toast, DuckDB preview, AI provider, desktop bus) to the portable
 * `@dn/data-catalog/ui` screen ports. No state is duplicated.
 */
export function useCatalogHost(): CatalogHostPorts {
  const routerNavigate = useNavigate();
  const ai = useAI();
  const windowId = useWindowId();

  // Scope menu commands to this window: without windowId every open
  // Catalogue window handles commands targeted at just one of them.
  const useMenuCommands: CatalogHostPorts["useMenuCommands"] = (handlers) => {
    useAppCommands("folders", handlers, { windowId });
  };

  const datasets = useDataStore((state) => state.datasets);
  const removeDataset = useDataStore((state) => state.removeDataset);
  const setActiveDataset = useDataStore((state) => state.setActiveDataset);

  const folders = useFoldersStore((state) => state.folders);
  const datasetFolderMap = useFoldersStore((state) => state.datasetFolderMap);
  const starredDatasets = useFoldersStore((state) => state.starredDatasets);
  const catalogExports = useFoldersStore((state) => state.catalogExports);
  const addFolder = useFoldersStore((state) => state.addFolder);
  const removeFolder = useFoldersStore((state) => state.removeFolder);
  const renameFolder = useFoldersStore((state) => state.renameFolder);
  const starFolder = useFoldersStore((state) => state.starFolder);
  const moveFolder = useFoldersStore((state) => state.moveFolder);
  const moveDataset = useFoldersStore((state) => state.moveDataset);
  const removeDatasetFromMap = useFoldersStore((state) => state.removeDatasetFromMap);
  const starDataset = useFoldersStore((state) => state.starDataset);
  const removeCatalogExport = useFoldersStore((state) => state.removeCatalogExport);

  const navigate = useCallback(
    (route: string) => {
      void routerNavigate({ href: route });
    },
    [routerNavigate],
  );

  return {
    datasets,
    folders,
    datasetFolderMap,
    starredDatasets,
    catalogExports,
    addFolder,
    removeFolder,
    renameFolder,
    starFolder,
    moveFolder,
    setFolderColor,
    moveDataset,
    removeDataset,
    removeDatasetFromMap,
    starDataset,
    setActiveDataset,
    removeCatalogExport,
    runReadOnlyQuery,
    ai,
    openApp: openDesktopApp,
    navigate,
    askMoudir: askMoudirAbout,
    askMoudirMultiple: askMoudirAboutDatasets,
    deleteLocalFile,
    notify,
    windowId,
    subscribeWindowDrop,
    resolveDesktopFile,
    useMenuCommands,
  };
}
