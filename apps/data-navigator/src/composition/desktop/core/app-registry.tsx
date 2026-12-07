/**
 * Desktop app registry.
 *
 * Maps an `appId` to its window metadata + a lazy loader for the screen
 * component. Every existing feature screen is hosted as-is (no rewrite) inside
 * a desktop window via `next/dynamic`, so the desktop is a thin window manager
 * over the feature folders rather than a fork of them.
 *
 * Accent hues are warm (Daily-Edition flavoured) so the workspace reads like a
 * friendly desktop OS instead of a dark-SaaS console.
 */

import type { FeaturePluginDescriptor, ScreenContribution } from "@dn/plugin-sdk";
import {
  BarChart3,
  Database,
  FilePenLine,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Folders,
  Gauge,
  type LucideIcon,
  MessageCircle,
  Presentation,
  Receipt,
  Settings,
  StickyNote,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { type ComponentType, lazy, Suspense } from "react";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { isFeatureAvailable } from "@/composition/host-features";
import {
  catalogPluginDescriptor,
  collaborationPluginDescriptor,
  getPluginForAppId,
  HOST_PLUGINS,
  importPluginDescriptor,
  settingsPluginDescriptor,
} from "@/composition/plugins.config";

const loading = () => (
  <div className="grid h-full w-full place-items-center text-sm text-muted-foreground">
    <div className="flex items-center gap-2">
      <span className="size-2 animate-ping rounded-full bg-primary" />
      Chargement…
    </div>
  </div>
);

/** A hosted screen component (props are app-defined). */
// biome-ignore lint/suspicious/noExplicitAny: registry hosts heterogeneous screens
type Screen = ComponentType<any>;

export interface DesktopApp {
  id: string;
  title: string;
  /** Short tag used in the launcher. */
  blurb: string;
  icon: LucideIcon;
  /** Warm accent hue (0-360) for the window chrome + launcher tile. */
  hue: number;
  defaultSize: { w: number; h: number };
  /** Single-instance apps focus the existing window instead of re-opening. */
  singleInstance?: boolean;
  /** Show in the launcher grid (utility apps can be hidden). */
  inLauncher?: boolean;
  /** Pin to the dock by default. */
  pinned?: boolean;
  /** Native hosted screen (preferred — shares live stores, no reload). */
  Component?: Screen;
  /**
   * Route hosted in an in-window iframe. Used for multi-route apps (e.g. the
   * telecom report) that have no single screen component. The dashboard layout
   * renders bare chrome when framed, so the route appears window-native.
   */
  route?: string;
  /** Associated feature plugin descriptor if this app is contributed by or associated with a plugin */
  pluginDescriptor?: FeaturePluginDescriptor;
  /** Screen contribution definition if associated with a plugin screen */
  screenContribution?: ScreenContribution;
}

const d = (loader: () => Promise<{ default: Screen } | Record<string, Screen>>, name?: string) => {
  const LazyScreen = lazy(async () => {
    const mod = await loader();
    return { default: (name ? (mod as Record<string, Screen>)[name] : mod.default) as Screen };
  });
  return function LazyAppScreen(props: Record<string, unknown>) {
    return (
      <Suspense fallback={loading()}>
        <LazyScreen {...props} />
      </Suspense>
    );
  };
};

const collabScreenContribution = collaborationPluginDescriptor.contributions?.screens?.[0];

export const DESKTOP_APPS: DesktopApp[] = [
  {
    id: "moudir-chat",
    title: "Moudir — Assistant IA",
    blurb: "Posez vos questions en langage naturel",
    icon: MessageCircle,
    hue: 268,
    defaultSize: { w: 960, h: 760 },
    singleInstance: true,
    inLauncher: true,
    pinned: true,
    Component: d(() =>
      import("@dn/ai-assistant/components").then((m) => ({ default: m.MoudirChatScreen })),
    ),
  },
  {
    id: "telecom",
    title: "Rapport Télécom",
    blurb: "DailyTransactions",
    icon: Receipt,
    hue: 18,
    defaultSize: { w: 1180, h: 800 },
    singleInstance: true,
    inLauncher: true,
    pinned: true,
    // Native Component (not iframe) so it shares the Electron IPC bridge,
    // Zustand stores, and React Query cache with the rest of the app.
    Component: d(() =>
      import("@dn/telecom/ui/screens/TelecomDesktopScreen").then((m) => ({
        default: m.TelecomDesktopScreen,
      })),
    ),
  },
  {
    id: "upload",
    title: "Importer",
    blurb: "CSV / DailyTransactions",
    icon: Upload,
    hue: 36,
    defaultSize: { w: 820, h: 700 },
    inLauncher: true,
    Component: d(() => import("@/adapters/import/DataImportScreen")),
    pluginDescriptor: getPluginForAppId("upload")?.descriptor,
    screenContribution: getPluginForAppId("upload")?.descriptor.contributions?.screens?.[0],
  },
  {
    id: "folders",
    title: "Catalogue",
    blurb: "Jeux de données",
    icon: Folders,
    hue: 46,
    defaultSize: { w: 980, h: 720 },
    inLauncher: true,
    Component: d(() => import("@/adapters/catalog/folders-screen-host")),
    pluginDescriptor: getPluginForAppId("folders")?.descriptor,
    screenContribution: getPluginForAppId("folders")?.descriptor.contributions?.screens?.[0],
  },
  {
    id: collaborationPluginDescriptor.id,
    title: collabScreenContribution?.title ?? "Collaboration",
    blurb: "Équipe & commentaires",
    icon: Users,
    hue: 258,
    defaultSize: { w: 1020, h: 760 },
    inLauncher: true,
    route: collabScreenContribution?.route ?? "/dashboard/collaborative",
    Component: d(() =>
      import("@dn/collaboration/ui").then((m) => ({ default: m.CollaborationHostedScreen })),
    ),
    pluginDescriptor: getPluginForAppId(collaborationPluginDescriptor.id)?.descriptor,
    screenContribution: getPluginForAppId(collaborationPluginDescriptor.id)?.descriptor
      .contributions?.screens?.[0],
  },
  {
    id: "diagnostics",
    title: "Système",
    blurb: "Moteur, modèle & LAN",
    icon: Gauge,
    hue: 206,
    defaultSize: { w: 980, h: 760 },
    singleInstance: true,
    inLauncher: true,
    Component: d(
      () => import("@/composition/shell/screens/shell-overview-screen"),
      "ShellOverviewScreen",
    ),
  },
  {
    id: "recycle-bin",
    title: "Corbeille",
    blurb: "Éléments supprimés",
    icon: Trash2,
    hue: 210,
    defaultSize: { w: 620, h: 540 },
    singleInstance: true,
    inLauncher: true,
    Component: d(() => import("@/adapters/desktop/desktop-apps"), "RecycleBinScreen"),
  },
  {
    id: "settings",
    title: "Paramètres",
    blurb: "Préférences",
    icon: Settings,
    hue: 30,
    defaultSize: { w: 900, h: 740 },
    singleInstance: true,
    inLauncher: true,
    pinned: true,
    Component: d(() => import("@/adapters/settings/settings-screen")),
    pluginDescriptor: getPluginForAppId("settings")?.descriptor,
    screenContribution: getPluginForAppId("settings")?.descriptor.contributions?.screens?.[0],
  },
  {
    id: "pdf-viewer",
    title: "Lecteur PDF",
    blurb: "Visualiseur & Copilot IA",
    icon: FileText,
    hue: 350,
    defaultSize: { w: 1040, h: 760 },
    inLauncher: true,
    Component: d(() => import("@/adapters/documents/pdf-viewer-screen")),
  },
  {
    id: "document-editor",
    title: "Modifier le document",
    blurb: "Éditeur des exports du catalogue",
    icon: FilePenLine,
    hue: 220,
    defaultSize: { w: 1100, h: 780 },
    inLauncher: false,
    Component: d(() => import("@/adapters/documents/document-editor-screen")),
  },
  {
    id: "excel",
    title: "Excel",
    blurb: "Classeurs & feuilles de calcul",
    icon: FileSpreadsheet,
    hue: 145,
    defaultSize: { w: 1100, h: 780 },
    inLauncher: true,
    Component: d(() =>
      import("@/adapters/documents/office-app-screen").then((m) => ({
        default: () => <m.default kind="xlsx" />,
      })),
    ),
  },
  {
    id: "word",
    title: "Word",
    blurb: "Documents texte",
    icon: FileText,
    hue: 215,
    defaultSize: { w: 1100, h: 780 },
    inLauncher: true,
    Component: d(() =>
      import("@/adapters/documents/office-app-screen").then((m) => ({
        default: () => <m.default kind="docx" />,
      })),
    ),
  },
  {
    id: "powerpoint",
    title: "PowerPoint",
    blurb: "Présentations",
    icon: Presentation,
    hue: 20,
    defaultSize: { w: 1100, h: 780 },
    inLauncher: true,
    Component: d(() =>
      import("@/adapters/documents/office-app-screen").then((m) => ({
        default: () => <m.default kind="pptx" />,
      })),
    ),
  },
  {
    id: "files",
    title: "Fichiers",
    blurb: "Explorateur de documents & dossiers",
    icon: FolderOpen,
    hue: 45,
    defaultSize: { w: 980, h: 680 },
    inLauncher: true,
    Component: d(() => import("@/adapters/desktop/desktop-apps"), "FileExplorerScreen"),
  },
  {
    id: "data-explorer",
    title: "Explorateur de données",
    blurb: "Tables DuckDB, schémas & profils",
    icon: Database,
    hue: 190,
    defaultSize: { w: 1040, h: 740 },
    inLauncher: true,
    Component: d(() => import("@/adapters/catalog/data-explorer-screen")),
  },
  {
    id: "charts",
    title: "Graphiques",
    blurb: "Visualisation interactive des données",
    icon: BarChart3,
    hue: 275,
    defaultSize: { w: 1080, h: 760 },
    inLauncher: true,
    Component: d(() => import("@/adapters/viz/chart-builder-screen")),
  },
  {
    id: "sticky-notes",
    title: "Pense-bêtes",
    blurb: "Mémos, notes & listes rapides",
    icon: StickyNote,
    hue: 42,
    defaultSize: { w: 860, h: 620 },
    inLauncher: true,
    Component: d(() => import("@/adapters/desktop/desktop-apps"), "StickyNotesApp"),
  },
];

const APP_MAP = new Map(DESKTOP_APPS.map((a) => [a.id, a]));

// Dynamically bind all screens from active plugins in HOST_PLUGINS
for (const entry of HOST_PLUGINS) {
  if (entry.enabled === false) continue;
  const targetId = entry.desktopAppId ?? entry.descriptor.id;
  const app = APP_MAP.get(targetId);
  if (!app) continue;

  const screens = entry.descriptor.contributions?.screens ?? [];
  for (const screen of screens) {
    if (screen.id) {
      APP_MAP.set(screen.id, app);
    }
  }
}

export function getApp(appId: string): DesktopApp | undefined {
  // Check if appId corresponds to a plugin screen or plugin ID
  for (const entry of HOST_PLUGINS) {
    const plugin = entry.descriptor;
    const isCollab = plugin.id === "collaboration";
    const matchesScreen = plugin.contributions?.screens?.some((s) => s.id === appId) ?? false;
    const matchesPlugin = appId === plugin.id || matchesScreen;

    if (matchesPlugin) {
      if (entry.enabled === false || !isFeatureAvailable(plugin.id)) {
        return undefined;
      }
      if (isCollab && useRuntimeMode.getState().mode !== "online") {
        return undefined;
      }
      const targetId = entry.desktopAppId ?? plugin.id;
      return APP_MAP.get(targetId);
    }
  }

  if (appId === "moudir") return APP_MAP.get("moudir-chat");
  return APP_MAP.get(appId);
}

export const LAUNCHER_APPS = DESKTOP_APPS.filter((a) => a.inLauncher !== false);
export const PINNED_APPS = DESKTOP_APPS.filter((a) => a.pinned);

// Re-export plugin descriptors for backwards compatibility
export {
  catalogPluginDescriptor,
  collaborationPluginDescriptor,
  importPluginDescriptor,
  settingsPluginDescriptor,
};
