"use client";

import type { DesktopFile, DesktopFileVersion } from "@dn/core";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import type { DesktopWindow, OpenAppOptions, WindowRect } from "../contracts/window.js";
import {
  type CanvasBox,
  clampRectToCanvas,
  defaultRectForCanvas,
  getDesktopCanvas,
  maximizedRect,
} from "../core/layout.js";

/**
 * Durable desktop workspace state.
 *
 * Open windows, their geometry, stacking order and the chosen wallpaper survive
 * reloads through the same write-through SQLite+localStorage adapter the shell
 * uses, so the workspace feels like a real desktop OS session.
 */

export const WALLPAPERS = [
  { id: "dawn", label: "Aube", css: "var(--wp-dawn)" },
  { id: "paper", label: "Papier", css: "var(--wp-paper)" },
  { id: "dusk", label: "Crépuscule", css: "var(--wp-dusk)" },
  { id: "ink", label: "Encre", css: "var(--wp-ink)" },
] as const;

export type WallpaperId = (typeof WALLPAPERS)[number]["id"];

// Glass palette ids are kept (sand/peach/amber) for compatibility with the
// [data-glass] CSS, but all three are now cyan-family (see globals.css).
export const GLASS_PALETTES = [
  { id: "sand", label: "Cyan", swatch: "linear-gradient(135deg,#ebf7fb,#5cbfd6)" },
  { id: "peach", label: "Sarcelle", swatch: "linear-gradient(135deg,#e4f6f5,#2dd4bf)" },
  { id: "amber", label: "Azur", swatch: "linear-gradient(135deg,#e4f0fb,#3b9fe0)" },
] as const;

export type GlassPaletteId = (typeof GLASS_PALETTES)[number]["id"];

export type { DesktopFile, DesktopFileVersion };

/** A pinned snapshot tile living on the desktop canvas (durable). */
export interface DesktopSnapshot {
  id: string;
  title: string;
  kind: "chart" | "table" | "answer" | "image";
  /** App that produced the snapshot (used for the badge / re-open). */
  appId: string;
  /** Rendered HTML payload (chart/table markup). */
  html?: string;
  /** Plain-text payload (answers). */
  text?: string;
  /** Image data URL / object URL payload. */
  image?: string;
  createdAt: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A live desktop widget (KPI tile, sparkline, clock, channel breakdown). */
export interface DesktopWidget {
  id: string;
  type:
    | "kpi"
    | "sparkline"
    | "clock"
    | "channels"
    | "amount"
    | "customers"
    | "status-donut"
    | "hourly-bar"
    | "mini-report"
    | "pinned-chart"
    | "revenue-group"
    | "success-rate"
    | "daily-trend";
  config: Record<string, unknown>;
  x: number;
  y: number;
}

/** A saved workspace: a snapshot of the open windows + look at a point in time. */
interface DesktopWorkspace {
  id: string;
  name: string;
  windows: DesktopWindow[];
  wallpaper: string;
  glassPalette: string;
  createdAt: number;
}

/** A soft-deleted item living in the Recycle Bin until restored or purged. */
interface RecycleItem {
  id: string;
  kind: "folder" | "dataset" | "shortcut" | "file";
  name: string;
  deletedAt: number;
  /** Enough data to restore the item (kind-specific). */
  payload: Record<string, unknown>;
}

export interface StickyNoteItem {
  id: string;
  title: string;
  content: string;
  color: "yellow" | "rose" | "emerald" | "cyan" | "violet" | "orange";
  mode?: "text" | "checklist";
  createdAt: number;
  updatedAt: number;
}

export interface DesktopState {
  windows: DesktopWindow[];
  zCounter: number;
  launcherOpen: boolean;
  /** Centered spotlight (Start search) open state. */
  spotlightOpen: boolean;
  wallpaper: WallpaperId;
  /** macOS glass chrome palette (dock / Launchpad / menu bar). */
  glassPalette: GlassPaletteId;
  /** Spawn cascade offset so new windows don't perfectly overlap. */
  spawnSeed: number;
  /** Free-positioned desktop icon coordinates, keyed by icon id. */
  iconPositions: Record<string, { x: number; y: number }>;
  /** Soft-deleted items (folders/datasets/files) awaiting restore or purge. */
  recycleBin: RecycleItem[];

  /** Virtual files placed on the desktop (exported PDF reports, etc.). */
  desktopFiles: DesktopFile[];
  addDesktopFile: (
    file: Omit<DesktopFile, "id" | "createdAt"> & Partial<Pick<DesktopFile, "id" | "createdAt">>,
  ) => string;
  removeDesktopFile: (id: string) => void;
  moveToTrash: (id: string) => void;
  renameDesktopFile: (id: string, name: string) => void;
  updateDesktopFileContent: (id: string, dataUrl: string, size: number) => void;
  /** Shallow-merges a patch into a stored desktop file (the id is immutable). */
  updateDesktopFile: (id: string, patch: Partial<Omit<DesktopFile, "id">>) => void;
  updateDesktopFileMetadata: (
    id: string,
    metadata: Partial<NonNullable<DesktopFile["metadata"]>>,
  ) => void;
  addDesktopFileVersion: (fileId: string, label?: string) => void;
  restoreDesktopFileVersion: (fileId: string, versionId: string) => boolean;
  addFileTag: (fileId: string, tag: string) => void;
  removeFileTag: (fileId: string, tag: string) => void;
  setFileTags: (fileId: string, tags: string[]) => void;
  renameTagGlobally: (oldTag: string, newTag: string) => void;
  deleteTagGlobally: (tag: string) => void;
  batchSetFileTags: (fileIds: string[], tags: string[]) => void;

  /** Sticky notes on the desktop (durable). */
  stickyNotes: StickyNoteItem[];
  addStickyNote: (note?: Partial<Omit<StickyNoteItem, "id" | "createdAt" | "updatedAt">>) => string;
  updateStickyNote: (id: string, patch: Partial<Omit<StickyNoteItem, "id" | "createdAt">>) => void;
  removeStickyNote: (id: string) => void;

  /** Pinned snapshot tiles on the desktop canvas (durable). */
  snapshots: DesktopSnapshot[];
  /** Live desktop widgets (durable). */
  widgets: DesktopWidget[];
  /** Saved workspaces (durable). */
  workspaces: DesktopWorkspace[];
  /** Window ids forced always-on-top (durable). */
  pinnedOnTop: string[];
  /** Per-app dock progress: 0..1, or -1 for indeterminate. Ephemeral. */
  dockProgress: Record<string, number>;
  /** Global date filter for widgets — ISO date string "YYYY-MM-DD" or null for full dataset. */
  widgetDate: string | null;
  setWidgetDate: (date: string | null) => void;
  updateWidgetConfig: (id: string, config: Record<string, unknown>) => void;

  /** Docking side for the Desktop Inspector ("left" or "right"). Default: "left". */
  inspectorDockSide: "left" | "right";
  setInspectorDockSide: (side: "left" | "right") => void;
  toggleInspectorDockSide: () => void;
  /** Open/collapsed state for the Inspector. */
  inspectorOpen: boolean;
  setInspectorOpen: (open: boolean) => void;
  toggleInspector: () => void;
  /** Realign icons to the default grid by clearing custom offsets. */
  realignIcons: () => void;

  openApp: (appId: string, opts?: OpenAppOptions) => string | undefined;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleMaximize: (id: string, parent?: { w: number; h: number }) => void;
  setRect: (id: string, rect: Partial<WindowRect>) => void;
  setTitle: (id: string, title: string) => void;
  setLauncherOpen: (open: boolean) => void;
  toggleLauncher: () => void;
  setSpotlightOpen: (open: boolean) => void;
  toggleSpotlight: () => void;
  setWallpaper: (id: WallpaperId) => void;
  setGlassPalette: (id: GlassPaletteId) => void;
  closeAll: () => void;
  cascadeArrange: (parent: { w: number; h: number }) => void;
  tileLayout: (
    preset: "split-horizontal" | "split-vertical" | "quad" | "thirds",
    parent?: { w: number; h: number },
  ) => void;
  autoTile: (parent?: { w: number; h: number }) => void;
  showDesktopMinimizedIds: string[];
  minimizeAll: () => void;
  restoreAll: () => void;
  toggleShowDesktop: () => void;
  /** Refit every window to the live canvas after a viewport resize / on mount. */
  reflowWindows: (canvas?: CanvasBox) => void;

  // Desktop icons
  setIconPosition: (id: string, pos: { x: number; y: number }) => void;

  // Recycle bin
  recycle: (item: Omit<RecycleItem, "deletedAt">) => void;
  restoreFromBin: (id: string) => RecycleItem | undefined;
  purgeFromBin: (id: string) => void;
  emptyBin: () => void;

  // Snapshots (pinned tiles)
  pinSnapshot: (
    s: Omit<DesktopSnapshot, "id" | "createdAt"> &
      Partial<Pick<DesktopSnapshot, "id" | "createdAt">>,
  ) => string;
  moveSnapshot: (id: string, x: number, y: number) => void;
  removeSnapshot: (id: string) => void;

  // Widgets
  addWidget: (w: Omit<DesktopWidget, "id"> & Partial<Pick<DesktopWidget, "id">>) => string;
  moveWidget: (id: string, x: number, y: number) => void;
  removeWidget: (id: string) => void;

  // Workspaces
  saveWorkspace: (name: string) => string;
  restoreWorkspace: (id: string) => void;
  deleteWorkspace: (id: string) => void;

  // Always-on-top & Mini-mode
  togglePinOnTop: (id: string) => void;
  toggleMiniMode: (id: string) => void;

  // Dock progress
  setDockProgress: (appId: string, value: number | null) => void;

  // Window tab grouping
  setWindowGroup: (id: string, groupId: string | undefined) => void;
}

let idSeq = 0;
const nextId = () => `win-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;
const nextSnapshotId = () => `snap-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;
const nextWidgetId = () => `wgt-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;
const nextWorkspaceId = () => `ws-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;
const nextFileId = () => `file-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;

function defaultRect(getApp: DesktopStoreHost["getApp"], appId: string, seed: number): WindowRect {
  const app = getApp(appId);
  const w = app?.defaultSize.w ?? 880;
  const h = app?.defaultSize.h ?? 640;
  // Shrink the app's preferred size to the live canvas and cascade-place it, so
  // a 1180×820 app never opens off-screen on a small / resized display.
  return defaultRectForCanvas({ w, h }, seed);
}

/** Minimal app facts the store needs to size and de-duplicate windows. */
export interface DesktopAppDescriptor {
  /** Default window title. */
  title: string;
  defaultSize: { w: number; h: number };
  /** Single-instance apps focus the existing window instead of re-opening. */
  singleInstance?: boolean;
}

/** Host bindings for the desktop store, supplied once by the app. */
export interface DesktopStoreHost {
  /** Persist key (frozen: `data-navigator-desktop`). */
  storageKey: string;
  /** Write-through persistence adapter for the `desktop` namespace. */
  storage: StateStorage;
  /** Resolves a registered app by id; plugin enablement lives in the host registry. */
  getApp(appId: string): DesktopAppDescriptor | undefined;
}

/** Builds the desktop store. The app calls this once and owns the singleton. */
export function createDesktopStore(host: DesktopStoreHost) {
  const { getApp } = host;

  const useDesktopStore = create<DesktopState>()(
    persist(
      (set, get) => ({
        windows: [],
        zCounter: 10,
        launcherOpen: false,
        spotlightOpen: false,
        wallpaper: "dawn",
        glassPalette: "sand",
        spawnSeed: 0,
        iconPositions: {},
        recycleBin: [],
        desktopFiles: [],
        stickyNotes: [
          {
            id: "note-welcome",
            title: "Bienvenue sur Data Navigator",
            content:
              "💡 Astuces rapides :\n• Utilisez Ctrl+K pour basculer instantanément entre fenêtres et fichiers.\n• Utilisez Alt+Flèches pour ancrer les fenêtres à gauche ou à droite.\n• Cliquez sur Copilot Moudir pour analyser les 1M de transactions télécom.",
            color: "yellow",
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        ],
        snapshots: [],
        widgets: [],
        workspaces: [],
        pinnedOnTop: [],
        dockProgress: {},
        widgetDate: null,
        inspectorDockSide: "left",
        inspectorOpen: false,
        showDesktopMinimizedIds: [],

        openApp: (appId, opts) => {
          const app = getApp(appId);
          if (!app) return undefined;
          const state = get();

          if (app.singleInstance && !opts?.forceNew) {
            const existing = state.windows.find(
              (w) =>
                w.appId === appId &&
                (appId !== "telecom" || w.props?.datasetId === opts?.props?.datasetId),
            );
            if (existing) {
              get().restoreWindow(existing.id);
              get().focusWindow(existing.id);
              if (opts?.props || opts?.title) {
                set((s) => ({
                  windows: s.windows.map((w) =>
                    w.id === existing.id
                      ? {
                          ...w,
                          title: opts.title ?? w.title,
                          props: opts.props ? { ...w.props, ...opts.props } : w.props,
                        }
                      : w,
                  ),
                }));
              }
              set({ launcherOpen: false });
              return existing.id;
            }
          }

          const id = nextId();
          const z = state.zCounter + 1;
          const rect = defaultRect(getApp, appId, state.spawnSeed);
          const win: DesktopWindow = {
            id,
            appId,
            title: opts?.title ?? app.title,
            ...rect,
            z,
            minimized: false,
            maximized: Boolean(opts?.maximized),
            props: opts?.props,
          };
          set({
            windows: [...state.windows, win],
            zCounter: z,
            spawnSeed: state.spawnSeed + 1,
            launcherOpen: false,
          });
          return id;
        },

        closeWindow: (id) => {
          if (typeof window !== "undefined") {
            const ev = new CustomEvent("desktop:before-close-window", {
              cancelable: true,
              detail: { windowId: id },
            });
            const allowed = window.dispatchEvent(ev);
            if (!allowed || ev.defaultPrevented) return;
          }
          set((s) => ({
            windows: s.windows.filter((w) => w.id !== id),
            pinnedOnTop: s.pinnedOnTop.filter((p) => p !== id),
          }));
        },

        focusWindow: (id) =>
          set((s) => {
            const z = s.zCounter + 1;
            return {
              zCounter: z,
              windows: s.windows.map((w) => (w.id === id ? { ...w, z, minimized: false } : w)),
            };
          }),

        minimizeWindow: (id) =>
          set((s) => ({
            windows: s.windows.map((w) => (w.id === id ? { ...w, minimized: true } : w)),
          })),

        restoreWindow: (id) =>
          set((s) => ({
            windows: s.windows.map((w) => (w.id === id ? { ...w, minimized: false } : w)),
          })),

        toggleMaximize: (id, parent) =>
          set((s) => ({
            windows: s.windows.map((w) => {
              if (w.id !== id) return w;
              if (w.maximized && w.restore) {
                return { ...w, maximized: false, ...w.restore, restore: undefined };
              }
              // `parent`, when passed, is the desktop CANVAS box — it already
              // excludes the menu bar + dock, so the window fills it with a small
              // inset and NO extra chrome subtraction. Only the raw-window fallback
              // still reserves ~64px for the dock.
              const pad = 8;
              const hasParent = Boolean(parent);
              const pw = parent?.w ?? (typeof window !== "undefined" ? window.innerWidth : 1280);
              const ph = parent?.h ?? (typeof window !== "undefined" ? window.innerHeight : 800);
              const dockReserve = hasParent ? 0 : 64;
              return {
                ...w,
                maximized: true,
                restore: { x: w.x, y: w.y, w: w.w, h: w.h },
                x: pad,
                y: pad,
                w: pw - pad * 2,
                h: ph - pad * 2 - dockReserve,
              };
            }),
          })),

        setRect: (id, rect) =>
          set((s) => ({
            windows: s.windows.map((w) => (w.id === id ? { ...w, ...rect } : w)),
          })),

        setTitle: (id, title) =>
          set((s) => ({
            windows: s.windows.map((w) => (w.id === id ? { ...w, title } : w)),
          })),

        setLauncherOpen: (launcherOpen) => set({ launcherOpen, spotlightOpen: false }),
        toggleLauncher: () => set((s) => ({ launcherOpen: !s.launcherOpen, spotlightOpen: false })),
        setSpotlightOpen: (spotlightOpen) => set({ spotlightOpen, launcherOpen: false }),
        toggleSpotlight: () =>
          set((s) => ({ spotlightOpen: !s.spotlightOpen, launcherOpen: false })),
        setWallpaper: (wallpaper) => set({ wallpaper }),
        setGlassPalette: (glassPalette) => set({ glassPalette }),
        closeAll: () => {
          const windows = get().windows;
          const toClose: string[] = [];
          for (const w of windows) {
            if (typeof window !== "undefined") {
              const ev = new CustomEvent("desktop:before-close-window", {
                cancelable: true,
                detail: { windowId: w.id },
              });
              const allowed = window.dispatchEvent(ev);
              if (!allowed || ev.defaultPrevented) continue;
            }
            toClose.push(w.id);
          }
          set((s) => ({
            windows: s.windows.filter((w) => !toClose.includes(w.id)),
            pinnedOnTop: s.pinnedOnTop.filter((p) => !toClose.includes(p)),
          }));
        },

        setInspectorDockSide: (inspectorDockSide) => set({ inspectorDockSide }),
        toggleInspectorDockSide: () =>
          set((s) => ({
            inspectorDockSide: s.inspectorDockSide === "left" ? "right" : "left",
          })),
        setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
        toggleInspector: () => set((s) => ({ inspectorOpen: !s.inspectorOpen })),

        setIconPosition: (id, pos) =>
          set((s) => ({ iconPositions: { ...s.iconPositions, [id]: pos } })),
        realignIcons: () => set({ iconPositions: {} }),

        // Desktop files
        addDesktopFile: (file) => {
          const id = file.id ?? nextFileId();
          const full: DesktopFile = {
            ...file,
            id,
            createdAt: file.createdAt ?? Date.now(),
          };
          set((s) => ({
            desktopFiles: [full, ...s.desktopFiles.filter((f) => f.id !== id)],
          }));
          return id;
        },
        removeDesktopFile: (id) =>
          set((s) => {
            const file = s.desktopFiles.find((f) => f.id === id);
            if (!file) return { desktopFiles: s.desktopFiles.filter((f) => f.id !== id) };
            const alreadyRecycled = s.recycleBin.some(
              (r) => r.kind === "file" && (r.payload?.file as DesktopFile | undefined)?.id === id,
            );
            return {
              desktopFiles: s.desktopFiles.filter((f) => f.id !== id),
              recycleBin: alreadyRecycled
                ? s.recycleBin
                : [
                    {
                      id: `rb-file-${file.id}`,
                      kind: "file",
                      name: file.name,
                      deletedAt: Date.now(),
                      payload: { file },
                    },
                    ...s.recycleBin,
                  ],
            };
          }),
        moveToTrash: (id) => {
          const file = get().desktopFiles.find((f) => f.id === id);
          if (!file) return;
          set((s) => ({
            desktopFiles: s.desktopFiles.filter((f) => f.id !== id),
            recycleBin: [
              {
                id: `rb-file-${file.id}`,
                kind: "file",
                name: file.name,
                deletedAt: Date.now(),
                payload: { file },
              },
              ...s.recycleBin.filter((r) => r.id !== `rb-file-${file.id}`),
            ],
          }));
        },
        renameDesktopFile: (id, name) =>
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => (f.id === id ? { ...f, name } : f)),
          })),
        updateDesktopFileContent: (id, dataUrl, size) =>
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (f.id !== id) return f;
              const history =
                f.dataUrl && f.dataUrl !== dataUrl
                  ? [
                      {
                        id: `ver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                        timestamp: Date.now(),
                        label: `Sauvegarde auto (${new Date().toLocaleTimeString("fr-FR")})`,
                        size: f.size,
                        dataUrl: f.dataUrl,
                      },
                      ...(f.versionHistory ?? []),
                    ].slice(0, 20)
                  : f.versionHistory;
              return { ...f, dataUrl, size, versionHistory: history };
            }),
          })),
        updateDesktopFile: (id, patch) =>
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => (f.id === id ? { ...f, ...patch } : f)),
          })),
        updateDesktopFileMetadata: (id, metadata) =>
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) =>
              f.id === id ? { ...f, metadata: { ...f.metadata, ...metadata } } : f,
            ),
          })),
        addDesktopFileVersion: (fileId, label) =>
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (f.id !== fileId) return f;
              const newVer: DesktopFileVersion = {
                id: `ver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                timestamp: Date.now(),
                label: label || `Version du ${new Date().toLocaleTimeString("fr-FR")}`,
                size: f.size,
                dataUrl: f.dataUrl,
              };
              const history = [newVer, ...(f.versionHistory ?? [])].slice(0, 20);
              return { ...f, versionHistory: history };
            }),
          })),
        restoreDesktopFileVersion: (fileId, versionId) => {
          let restored = false;
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (f.id !== fileId) return f;
              const target = f.versionHistory?.find((v) => v.id === versionId);
              if (!target || !target.dataUrl) return f;
              restored = true;
              return {
                ...f,
                dataUrl: target.dataUrl,
                size: target.size,
              };
            }),
          }));
          return restored;
        },
        addFileTag: (fileId, rawTag) => {
          const clean = rawTag.trim().replace(/^#+/, "");
          if (!clean) return;
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (f.id !== fileId) return f;
              const currentTags = f.tags ?? [];
              if (currentTags.some((t) => t.toLowerCase() === clean.toLowerCase())) return f;
              return { ...f, tags: [...currentTags, clean] };
            }),
          }));
        },
        removeFileTag: (fileId, tagToRemove) => {
          const cleanTarget = tagToRemove.trim().replace(/^#+/, "").toLowerCase();
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (f.id !== fileId) return f;
              return {
                ...f,
                tags: (f.tags ?? []).filter(
                  (t) => t.trim().replace(/^#+/, "").toLowerCase() !== cleanTarget,
                ),
              };
            }),
          }));
        },
        setFileTags: (fileId, tags) => {
          const seen = new Set<string>();
          const cleanTags: string[] = [];
          for (const raw of tags) {
            const clean = raw.trim().replace(/^#+/, "");
            if (clean && !seen.has(clean.toLowerCase())) {
              seen.add(clean.toLowerCase());
              cleanTags.push(clean);
            }
          }
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) =>
              f.id === fileId ? { ...f, tags: cleanTags } : f,
            ),
          }));
        },
        renameTagGlobally: (oldTag, newTag) => {
          const cleanOld = oldTag.trim().replace(/^#+/, "").toLowerCase();
          const cleanNew = newTag.trim().replace(/^#+/, "");
          if (!cleanOld || !cleanNew) return;
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (!f.tags || !f.tags.some((t) => t.toLowerCase() === cleanOld)) return f;
              const updated = f.tags.map((t) => (t.toLowerCase() === cleanOld ? cleanNew : t));
              const seen = new Set<string>();
              const cleanTags: string[] = [];
              for (const t of updated) {
                if (!seen.has(t.toLowerCase())) {
                  seen.add(t.toLowerCase());
                  cleanTags.push(t);
                }
              }
              return { ...f, tags: cleanTags };
            }),
          }));
        },
        deleteTagGlobally: (tagToDelete) => {
          const cleanTarget = tagToDelete.trim().replace(/^#+/, "").toLowerCase();
          if (!cleanTarget) return;
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) => {
              if (!f.tags) return f;
              return {
                ...f,
                tags: f.tags.filter(
                  (t) => t.trim().replace(/^#+/, "").toLowerCase() !== cleanTarget,
                ),
              };
            }),
          }));
        },
        batchSetFileTags: (fileIds, rawTags) => {
          const seen = new Set<string>();
          const cleanTags: string[] = [];
          for (const raw of rawTags) {
            const clean = raw.trim().replace(/^#+/, "");
            if (clean && !seen.has(clean.toLowerCase())) {
              seen.add(clean.toLowerCase());
              cleanTags.push(clean);
            }
          }
          set((s) => ({
            desktopFiles: s.desktopFiles.map((f) =>
              fileIds.includes(f.id) ? { ...f, tags: cleanTags } : f,
            ),
          }));
        },

        // Sticky notes
        addStickyNote: (note) => {
          const id = `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
          const full: StickyNoteItem = {
            id,
            title: note?.title ?? "Pense-bête",
            content: note?.content ?? "",
            color: note?.color ?? "yellow",
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          set((s) => ({ stickyNotes: [full, ...(s.stickyNotes ?? [])] }));
          return id;
        },
        updateStickyNote: (id, patch) =>
          set((s) => ({
            stickyNotes: (s.stickyNotes ?? []).map((n) =>
              n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n,
            ),
          })),
        removeStickyNote: (id) =>
          set((s) => ({
            stickyNotes: (s.stickyNotes ?? []).filter((n) => n.id !== id),
          })),

        // Recycle bin
        recycle: (item) =>
          set((s) => ({
            recycleBin: [{ ...item, deletedAt: Date.now() }, ...s.recycleBin],
          })),

        restoreFromBin: (id) => {
          const item = get().recycleBin.find((r) => r.id === id);
          if (item?.kind === "file" && item.payload?.file) {
            set((s) => ({
              desktopFiles: [item.payload.file as DesktopFile, ...s.desktopFiles],
              recycleBin: s.recycleBin.filter((r) => r.id !== id),
            }));
            return item;
          }
          set((s) => ({ recycleBin: s.recycleBin.filter((r) => r.id !== id) }));
          return item;
        },

        purgeFromBin: (id) => set((s) => ({ recycleBin: s.recycleBin.filter((r) => r.id !== id) })),

        emptyBin: () => set({ recycleBin: [] }),

        pinSnapshot: (snap) => {
          const id = snap.id ?? nextSnapshotId();
          const full: DesktopSnapshot = {
            ...snap,
            id,
            createdAt: snap.createdAt ?? Date.now(),
          };
          set((s) => ({ snapshots: [full, ...s.snapshots] }));
          return id;
        },

        moveSnapshot: (id, x, y) =>
          set((s) => ({
            snapshots: s.snapshots.map((sn) => (sn.id === id ? { ...sn, x, y } : sn)),
          })),

        removeSnapshot: (id) =>
          set((s) => ({ snapshots: s.snapshots.filter((sn) => sn.id !== id) })),

        addWidget: (widget) => {
          const id = widget.id ?? nextWidgetId();
          const full: DesktopWidget = { ...widget, id };
          set((s) => ({ widgets: [...s.widgets, full] }));
          return id;
        },

        moveWidget: (id, x, y) =>
          set((s) => ({
            widgets: s.widgets.map((w) => (w.id === id ? { ...w, x, y } : w)),
          })),

        removeWidget: (id) => set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),

        saveWorkspace: (name) => {
          const s = get();
          const id = nextWorkspaceId();
          const ws: DesktopWorkspace = {
            id,
            name,
            // Deep-ish copy so later mutations don't bleed into the saved snapshot.
            windows: s.windows.map((w) => ({ ...w })),
            wallpaper: s.wallpaper,
            glassPalette: s.glassPalette,
            createdAt: Date.now(),
          };
          set((st) => ({ workspaces: [ws, ...st.workspaces] }));
          return id;
        },

        restoreWorkspace: (id) =>
          set((s) => {
            const ws = s.workspaces.find((w) => w.id === id);
            if (!ws) return s;
            // Re-stack the restored windows above whatever is open and keep zCounter ahead.
            let z = s.zCounter;
            const windows = ws.windows.map((w) => {
              z += 1;
              return { ...w, z, minimized: false };
            });
            return {
              windows,
              zCounter: z,
              wallpaper: (ws.wallpaper as WallpaperId) ?? s.wallpaper,
              glassPalette: (ws.glassPalette as GlassPaletteId) ?? s.glassPalette,
              pinnedOnTop: s.pinnedOnTop.filter((p) => windows.some((w) => w.id === p)),
            };
          }),

        deleteWorkspace: (id) =>
          set((s) => ({ workspaces: s.workspaces.filter((w) => w.id !== id) })),

        togglePinOnTop: (id) =>
          set((s) => ({
            pinnedOnTop: s.pinnedOnTop.includes(id)
              ? s.pinnedOnTop.filter((p) => p !== id)
              : [...s.pinnedOnTop, id],
          })),

        toggleMiniMode: (id) =>
          set((s) => {
            const target = s.windows.find((w) => w.id === id);
            if (!target) return s;

            const isMini = Boolean(target.miniMode);
            if (isMini) {
              const restored = target.preMiniRect || { x: target.x, y: target.y, w: 720, h: 480 };
              return {
                windows: s.windows.map((w) =>
                  w.id === id
                    ? {
                        ...w,
                        ...restored,
                        miniMode: false,
                        preMiniRect: undefined,
                      }
                    : w,
                ),
              };
            } else {
              const preMiniRect = { x: target.x, y: target.y, w: target.w, h: target.h };
              const nextPinned = s.pinnedOnTop.includes(id)
                ? s.pinnedOnTop
                : [...s.pinnedOnTop, id];
              return {
                pinnedOnTop: nextPinned,
                windows: s.windows.map((w) =>
                  w.id === id
                    ? {
                        ...w,
                        w: 320,
                        h: 240,
                        maximized: false,
                        miniMode: true,
                        preMiniRect,
                      }
                    : w,
                ),
              };
            }
          }),

        setDockProgress: (appId, value) =>
          set((s) => {
            const next = { ...s.dockProgress };
            if (value === null) {
              delete next[appId];
            } else {
              next[appId] = value;
            }
            return { dockProgress: next };
          }),

        setWidgetDate: (date) => set({ widgetDate: date }),
        updateWidgetConfig: (id, config) =>
          set((s) => ({
            widgets: s.widgets.map((w) => (w.id === id ? { ...w, config } : w)),
          })),

        setWindowGroup: (id, groupId) =>
          set((s) => ({
            windows: s.windows.map((w) => (w.id === id ? { ...w, groupId } : w)),
          })),

        reflowWindows: (canvas) =>
          set((s) => {
            const box = canvas ?? getDesktopCanvas();
            const max = maximizedRect(box);
            let changed = false;
            const windows = s.windows.map((w) => {
              // Maximised windows always refill the (possibly new) usable canvas.
              if (w.maximized) {
                if (w.x === max.x && w.y === max.y && w.w === max.w && w.h === max.h) return w;
                changed = true;
                return { ...w, ...max };
              }
              const fit = clampRectToCanvas({ x: w.x, y: w.y, w: w.w, h: w.h }, box);
              if (fit.x === w.x && fit.y === w.y && fit.w === w.w && fit.h === w.h) return w;
              changed = true;
              return { ...w, ...fit };
            });
            // Avoid a needless state write (and re-render) when nothing moved.
            return changed ? { windows } : s;
          }),

        cascadeArrange: (parent) =>
          set((s) => {
            const visible = s.windows.filter((w) => !w.minimized);
            let z = s.zCounter;
            const windows = s.windows.map((w) => {
              const idx = visible.findIndex((v) => v.id === w.id);
              if (idx === -1) return w;
              const off = idx * 36;
              z += 1;
              return {
                ...w,
                maximized: false,
                x: 60 + off,
                y: 56 + off,
                w: Math.min(w.w, parent.w - 120 - off),
                h: Math.min(w.h, parent.h - 140 - off),
                z,
              };
            });
            return { windows, zCounter: z };
          }),

        tileLayout: (preset, parent) =>
          set((s) => {
            const visible = s.windows.filter((w) => !w.minimized);
            if (visible.length === 0) return s;
            const canvas = parent ?? getDesktopCanvas();
            const pw = canvas.w ?? (typeof window !== "undefined" ? window.innerWidth : 1280);
            const ph =
              (canvas as any).usableH ??
              canvas.h ??
              (typeof window !== "undefined" ? window.innerHeight : 800);
            const pad = 8;
            let z = s.zCounter;

            const windows = s.windows.map((w) => {
              const idx = visible.findIndex((v) => v.id === w.id);
              if (idx === -1) return w;
              z += 1;

              if (preset === "split-horizontal") {
                const halfW = Math.floor((pw - pad * 3) / 2);
                const isLeft = idx % 2 === 0;
                return {
                  ...w,
                  maximized: false,
                  x: isLeft ? pad : pad * 2 + halfW,
                  y: pad,
                  w: halfW,
                  h: ph - pad * 2,
                  z,
                };
              }

              if (preset === "split-vertical") {
                const halfH = Math.floor((ph - pad * 3) / 2);
                const isTop = idx % 2 === 0;
                return {
                  ...w,
                  maximized: false,
                  x: pad,
                  y: isTop ? pad : pad * 2 + halfH,
                  w: pw - pad * 2,
                  h: halfH,
                  z,
                };
              }

              if (preset === "quad") {
                const halfW = Math.floor((pw - pad * 3) / 2);
                const halfH = Math.floor((ph - pad * 3) / 2);
                const quadIdx = idx % 4;
                const isLeft = quadIdx === 0 || quadIdx === 2;
                const isTop = quadIdx === 0 || quadIdx === 1;
                return {
                  ...w,
                  maximized: false,
                  x: isLeft ? pad : pad * 2 + halfW,
                  y: isTop ? pad : pad * 2 + halfH,
                  w: halfW,
                  h: halfH,
                  z,
                };
              }

              if (preset === "thirds") {
                const thirdW = Math.floor((pw - pad * 4) / 3);
                const colIdx = idx % 3;
                return {
                  ...w,
                  maximized: false,
                  x: pad + colIdx * (thirdW + pad),
                  y: pad,
                  w: thirdW,
                  h: ph - pad * 2,
                  z,
                };
              }

              return w;
            });

            return { windows, zCounter: z };
          }),

        autoTile: (parent) =>
          set((s) => {
            const visible = s.windows.filter((w) => !w.minimized);
            if (visible.length === 0) return s;
            const canvas = parent ?? getDesktopCanvas();
            const pw = canvas.w ?? (typeof window !== "undefined" ? window.innerWidth : 1280);
            const ph =
              (canvas as any).usableH ??
              canvas.h ??
              (typeof window !== "undefined" ? window.innerHeight : 800);
            const pad = 8;
            let z = s.zCounter;

            const n = visible.length;
            let cols = 1;
            let rows = 1;
            if (n === 2) {
              cols = 2;
              rows = 1;
            } else if (n === 3) {
              cols = 3;
              rows = 1;
            } else if (n === 4) {
              cols = 2;
              rows = 2;
            } else if (n <= 6) {
              cols = 3;
              rows = 2;
            } else {
              cols = Math.ceil(Math.sqrt(n));
              rows = Math.ceil(n / cols);
            }

            const cellW = Math.floor((pw - pad * (cols + 1)) / cols);
            const cellH = Math.floor((ph - pad * (rows + 1)) / rows);

            const windows = s.windows.map((w) => {
              const idx = visible.findIndex((v) => v.id === w.id);
              if (idx === -1) return w;
              z += 1;
              const c = idx % cols;
              const r = Math.floor(idx / cols);

              return {
                ...w,
                maximized: false,
                miniMode: false,
                x: pad + c * (cellW + pad),
                y: pad + r * (cellH + pad),
                w: cellW,
                h: cellH,
                z,
              };
            });

            return { windows, zCounter: z };
          }),

        minimizeAll: () =>
          set((s) => {
            const visibleIds = s.windows.filter((w) => !w.minimized).map((w) => w.id);
            if (visibleIds.length === 0) return s;
            return {
              showDesktopMinimizedIds: visibleIds,
              windows: s.windows.map((w) => ({ ...w, minimized: true })),
            };
          }),

        restoreAll: () =>
          set((s) => {
            const toRestore = s.showDesktopMinimizedIds?.length
              ? new Set(s.showDesktopMinimizedIds)
              : null;
            return {
              showDesktopMinimizedIds: [],
              windows: s.windows.map((w) => {
                if (!w.minimized) return w;
                if (toRestore && !toRestore.has(w.id)) return w;
                return { ...w, minimized: false };
              }),
            };
          }),

        toggleShowDesktop: () => {
          const state = get();
          const hasVisible = state.windows.some((w) => !w.minimized);
          if (hasVisible) {
            state.minimizeAll();
          } else {
            state.restoreAll();
          }
        },
      }),
      {
        name: host.storageKey,
        version: 2,
        storage: createJSONStorage(() => host.storage),
        partialize: (s) => ({
          windows: s.windows.map((w) => ({ ...w, minimized: false })),
          zCounter: s.zCounter,
          wallpaper: s.wallpaper,
          glassPalette: s.glassPalette,
          spawnSeed: s.spawnSeed,
          iconPositions: s.iconPositions,
          recycleBin: s.recycleBin,
          desktopFiles: s.desktopFiles,
          stickyNotes: s.stickyNotes,
          snapshots: s.snapshots,
          widgets: s.widgets,
          workspaces: s.workspaces,
          pinnedOnTop: s.pinnedOnTop,
          inspectorDockSide: s.inspectorDockSide,
          inspectorOpen: s.inspectorOpen,
        }),
      },
    ),
  );

  const useDesktopWindows = () => useDesktopStore((s) => s.windows);
  const useLauncherOpen = () => useDesktopStore((s) => s.launcherOpen);
  const useSpotlightOpen = () => useDesktopStore((s) => s.spotlightOpen);
  const useWallpaper = () => useDesktopStore((s) => s.wallpaper);
  const useGlassPalette = () => useDesktopStore((s) => s.glassPalette);
  const useRecycleBin = () => useDesktopStore((s) => s.recycleBin);
  const useDesktopFiles = () => useDesktopStore((s) => s.desktopFiles);
  const useStickyNotes = () => useDesktopStore((s) => s.stickyNotes ?? []);
  const useIconPositions = () => useDesktopStore((s) => s.iconPositions);
  const useSnapshots = () => useDesktopStore((s) => s.snapshots);
  const useWidgets = () => useDesktopStore((s) => s.widgets);
  const useWorkspaces = () => useDesktopStore((s) => s.workspaces);
  const usePinnedOnTop = () => useDesktopStore((s) => s.pinnedOnTop);
  const useDockProgress = () => useDesktopStore((s) => s.dockProgress);
  const useWidgetDate = () => useDesktopStore((s) => s.widgetDate);
  const useInspectorDockSide = () => useDesktopStore((s) => s.inspectorDockSide);
  const useInspectorOpen = () => useDesktopStore((s) => s.inspectorOpen);

  const useDesktopActions = () =>
    useDesktopStore(
      useShallow((s) => ({
        openApp: s.openApp,
        closeWindow: s.closeWindow,
        focusWindow: s.focusWindow,
        minimizeWindow: s.minimizeWindow,
        restoreWindow: s.restoreWindow,
        toggleMaximize: s.toggleMaximize,
        setRect: s.setRect,
        setTitle: s.setTitle,
        setLauncherOpen: s.setLauncherOpen,
        toggleLauncher: s.toggleLauncher,
        setSpotlightOpen: s.setSpotlightOpen,
        toggleSpotlight: s.toggleSpotlight,
        setWallpaper: s.setWallpaper,
        setGlassPalette: s.setGlassPalette,
        closeAll: s.closeAll,
        cascadeArrange: s.cascadeArrange,
        tileLayout: s.tileLayout,
        autoTile: s.autoTile,
        minimizeAll: s.minimizeAll,
        restoreAll: s.restoreAll,
        toggleShowDesktop: s.toggleShowDesktop,
        reflowWindows: s.reflowWindows,
        // Inspector
        setInspectorDockSide: s.setInspectorDockSide,
        toggleInspectorDockSide: s.toggleInspectorDockSide,
        setInspectorOpen: s.setInspectorOpen,
        toggleInspector: s.toggleInspector,
        // Desktop icons & files
        setIconPosition: s.setIconPosition,
        realignIcons: s.realignIcons,
        addDesktopFile: s.addDesktopFile,
        removeDesktopFile: s.removeDesktopFile,
        moveToTrash: s.moveToTrash,
        renameDesktopFile: s.renameDesktopFile,
        updateDesktopFileContent: s.updateDesktopFileContent,
        updateDesktopFileMetadata: s.updateDesktopFileMetadata,
        addDesktopFileVersion: s.addDesktopFileVersion,
        restoreDesktopFileVersion: s.restoreDesktopFileVersion,
        addFileTag: s.addFileTag,
        removeFileTag: s.removeFileTag,
        setFileTags: s.setFileTags,
        renameTagGlobally: s.renameTagGlobally,
        deleteTagGlobally: s.deleteTagGlobally,
        batchSetFileTags: s.batchSetFileTags,
        // Sticky notes
        addStickyNote: s.addStickyNote,
        updateStickyNote: s.updateStickyNote,
        removeStickyNote: s.removeStickyNote,
        // Recycle bin
        recycle: s.recycle,
        restoreFromBin: s.restoreFromBin,
        purgeFromBin: s.purgeFromBin,
        emptyBin: s.emptyBin,
        // Snapshots
        pinSnapshot: s.pinSnapshot,
        moveSnapshot: s.moveSnapshot,
        removeSnapshot: s.removeSnapshot,
        // Widgets
        addWidget: s.addWidget,
        moveWidget: s.moveWidget,
        removeWidget: s.removeWidget,
        // Workspaces
        saveWorkspace: s.saveWorkspace,
        restoreWorkspace: s.restoreWorkspace,
        deleteWorkspace: s.deleteWorkspace,
        // Always-on-top & Mini-mode
        togglePinOnTop: s.togglePinOnTop,
        toggleMiniMode: s.toggleMiniMode,
        // Dock progress
        setDockProgress: s.setDockProgress,
        // Widget date filter + config
        setWidgetDate: s.setWidgetDate,
        updateWidgetConfig: s.updateWidgetConfig,
        // Window tabs
        setWindowGroup: s.setWindowGroup,
      })),
    );

  return {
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
  };
}
