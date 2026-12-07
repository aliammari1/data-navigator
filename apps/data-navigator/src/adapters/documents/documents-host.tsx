import { copyTextToClipboard } from "@dn/collaboration/crdt";
import { useWindowContext } from "@dn/desktop/ui";
import {
  type DocumentFileActions,
  type DocumentFileRecord,
  type DocumentsHost,
  DocumentsHostProvider,
  type NewDocumentFile,
} from "@dn/documents";
import {
  OfficeFileEditor as PackageOfficeFileEditor,
  OfficeReadingView as PackageOfficeReadingView,
  PlainFileViewer as PackagePlainFileViewer,
  PowerPointEditingWorkspace as PackagePowerPointEditingWorkspace,
  WordEditingWorkspace as PackageWordEditingWorkspace,
} from "@dn/documents/ui";
import { type ComponentType, useMemo } from "react";
import { useAI } from "@/adapters/ai/provider/use-ai";
import { askMoudirInDesktop } from "@/adapters/desktop/ask-moudir";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import { hasElectronFS, readLocalFile, writeLocalFile } from "@/adapters/electron/electron-fs";
import { useDataStore } from "@/core/stores/data-store";
import { useDesktopFiles, useDesktopStore } from "@/core/stores/desktop-store";
import { useFoldersStore } from "@/core/stores/folders-store";

function useIsActiveWindow(): boolean {
  const windowContext = useWindowContext();
  return useDesktopStore((state) => {
    if (!windowContext) {
      return true;
    }
    const frontmost = state.windows
      .filter((item) => !item.minimized)
      .reduce<(typeof state.windows)[number] | null>(
        (current, item) => (!current || item.z > current.z ? item : current),
        null,
      );
    return frontmost?.id === windowContext.windowId;
  });
}

function useStoredFile(ref: { id?: string; name?: string }): DocumentFileRecord | undefined {
  return useDesktopStore((state) =>
    ref.id
      ? state.desktopFiles.find((file) => file.id === ref.id)
      : ref.name
        ? state.desktopFiles.find((file) => file.name === ref.name)
        : undefined,
  );
}

function useFileActions(): DocumentFileActions {
  const updateContent = useDesktopStore((state) => state.updateDesktopFileContent);
  const addVersion = useDesktopStore((state) => state.addDesktopFileVersion);
  const restoreVersion = useDesktopStore((state) => state.restoreDesktopFileVersion);
  return useMemo(
    () => ({ updateContent, addVersion, restoreVersion }),
    [updateContent, addVersion, restoreVersion],
  );
}

/** App binding of the `@dn/documents` host port: native file access, clipboard and the desktop stores. */
export const documentsHost: DocumentsHost = {
  readLocalFile,
  writeLocalFile,
  copyText: copyTextToClipboard,
  print: () => window.print(),
  download: (source, name) => {
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (typeof source !== "string") {
      URL.revokeObjectURL(url);
    }
  },
  useWindowId: () => useWindowContext()?.windowId ?? null,
  useIsActiveWindow,
  useStoredFile,
  useFileActions,
  addFile: (file: NewDocumentFile) => useDesktopStore.getState().addDesktopFile(file),
  hasLocalFileAccess: hasElectronFS,
  runReadOnlyQuery,
  openApp: (appId, options) => {
    useDesktopStore.getState().openApp(appId, options);
  },
  askMoudir: askMoudirInDesktop,
  useGenerateText: () => useAI().generate,
  useDesktopFiles,
  useActiveDataset: () =>
    useDataStore(
      (state) =>
        state.datasets.find((item) => item.id === state.activeDatasetId) ?? state.datasets[0],
    ),
  useCatalogExport: (id) =>
    useFoldersStore((state) => state.catalogExports.find((item) => item.id === id)),
  useCatalogExports: () => useFoldersStore((state) => state.catalogExports),
  updateCatalogExport: (id, patch) => useFoldersStore.getState().updateCatalogExport(id, patch),
};

export function bindHost<Props extends object>(Screen: ComponentType<Props>): ComponentType<Props> {
  const Bound = (props: Props) => (
    <DocumentsHostProvider host={documentsHost}>
      <Screen {...props} />
    </DocumentsHostProvider>
  );
  Bound.displayName = `WithDocumentsHost(${Screen.displayName ?? Screen.name ?? "Screen"})`;
  return Bound;
}

/** `@dn/documents` screens with the app host bound; the legacy `@/composition/desktop/screens/*` paths forward here. */
export const OfficeFileEditor = bindHost(PackageOfficeFileEditor);
export const PlainFileViewer = bindHost(PackagePlainFileViewer);
export const PowerPointEditingWorkspace = bindHost(PackagePowerPointEditingWorkspace);
export const WordEditingWorkspace = bindHost(PackageWordEditingWorkspace);

export const OfficeReadingView = bindHost(PackageOfficeReadingView);
