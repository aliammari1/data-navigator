import { createDesktopStore, type DesktopAppDescriptor } from "@dn/desktop";
import { createDrizzleStorage, STORAGE_KEYS } from "@/adapters/storage";
import { onDocumentSaved } from "@/adapters/viz/save-bytes-adapter";
import { getApp } from "@/composition/desktop/core/app-registry";
import { useFoldersStore } from "@/core/stores/folders-store";

export type {
  DesktopFile,
  DesktopFileVersion,
  DesktopSnapshot,
  DesktopState,
  DesktopWidget,
  GlassPaletteId,
  StickyNoteItem,
  WallpaperId,
} from "@dn/desktop";
export { GLASS_PALETTES, WALLPAPERS } from "@dn/desktop";

/**
 * The single desktop store instance. The store logic and persisted shape live in
 * `@dn/desktop`; the app binds the frozen `data-navigator-desktop` key, the
 * write-through storage and the plugin-aware app registry here.
 */
export const desktopStoreBindings = createDesktopStore({
  storageKey: STORAGE_KEYS.desktop,
  storage: createDrizzleStorage({ namespace: "desktop" }),
  getApp: (appId): DesktopAppDescriptor | undefined => getApp(appId),
});

export const {
  useDesktopStore,
  useDesktopWindows,
  useLauncherOpen,
  useSpotlightOpen,
  useWallpaper,
  useGlassPalette,
  useRecycleBin,
  useDesktopFiles,
  useStickyNotes,
  useIconPositions,
  useSnapshots,
  useWidgets,
  useWorkspaces,
  usePinnedOnTop,
  useDockProgress,
  useWidgetDate,
  useInspectorDockSide,
  useInspectorOpen,
  useDesktopActions,
} = desktopStoreBindings;

// Mirror every exported PDF/XLSX/PPTX/DOCX from `saveBytes` onto the Desktop shell
// and catalog exports so exported documents always appear as clickable icons on Bureau.
const MAX_INLINE_DESKTOP_BYTES = 15 * 1024 * 1024;
if (typeof window !== "undefined") {
  onDocumentSaved((event) => {
    const exportId = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    useFoldersStore.getState().addCatalogExport({
      id: exportId,
      name: event.name,
      kind: event.kind,
      path: event.path,
      sourcePath: event.sourcePath,
      size: event.size,
      createdAt: nowIso,
    });

    let inlineDataUrl: string | undefined;
    if (event.size > 0 && event.size <= MAX_INLINE_DESKTOP_BYTES) {
      try {
        const view = new Uint8Array(event.bytes);
        let binary = "";
        for (let offset = 0; offset < view.length; offset += 0x8000) {
          binary += String.fromCharCode(...view.subarray(offset, offset + 0x8000));
        }
        inlineDataUrl = `data:${event.mimeType};base64,${btoa(binary)}`;
      } catch {
        inlineDataUrl = undefined;
      }
    }

    const desktop = useDesktopStore.getState();
    const existing = desktop.desktopFiles.find(
      (f) => f.name === event.name && f.kind === event.kind,
    );
    if (existing) {
      desktop.updateDesktopFile(existing.id, {
        exportId,
        path: event.path,
        size: event.size,
        ...(inlineDataUrl ? { dataUrl: inlineDataUrl } : {}),
      });
    } else {
      desktop.addDesktopFile({
        id: `file-${exportId}`,
        exportId,
        name: event.name,
        kind: event.kind,
        path: event.path,
        size: event.size,
        dataUrl: inlineDataUrl,
        createdAt: Date.now(),
      });
    }
  });
}
