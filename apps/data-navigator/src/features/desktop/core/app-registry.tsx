"use client";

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

import { collaborationPluginDescriptor } from "@dn/collaboration/plugin";
import { catalogPluginDescriptor } from "@dn/data-catalog/plugin";
import { importPluginDescriptor } from "@dn/data-import/plugin";
import type { FeaturePluginDescriptor, ScreenContribution } from "@dn/plugin-sdk";
import { settingsPluginDescriptor } from "@dn/settings/plugin";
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
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { isFeatureAvailable } from "@/features/dashboard-shell/shell/feature-composition";
import { useRuntimeMode } from "@/platform/runtime-mode";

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

const d = (loader: () => Promise<{ default: Screen } | Record<string, Screen>>, name?: string) =>
  dynamic(
    name
      ? () => loader().then((m) => (m as Record<string, Screen>)[name])
      : (loader as () => Promise<{ default: Screen }>),
    { ssr: false, loading },
  );

const collabScreenContribution = collaborationPluginDescriptor.contributions?.screens?.[0];
const catalogScreenContribution = catalogPluginDescriptor.contributions?.screens?.[0];
const settingsScreenContribution = settingsPluginDescriptor.contributions?.screens?.[0];
const importScreenContribution = importPluginDescriptor.contributions?.screens?.[0];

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
    Component: d(() => import("@/features/data-formulator/screens/MoudirChatScreen")),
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
    Component: d(
      () => import("@/features/desktop/screens/TelecomDesktopScreen"),
      "TelecomDesktopScreen",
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
    Component: d(() => import("@/features/data-import/screens/DataImportScreen")),
    pluginDescriptor: importPluginDescriptor,
    screenContribution: importScreenContribution,
  },
  {
    id: "folders",
    title: "Catalogue",
    blurb: "Jeux de données",
    icon: Folders,
    hue: 46,
    defaultSize: { w: 980, h: 720 },
    inLauncher: true,
    Component: d(() => import("@/features/folders/screens/FoldersScreen")),
    pluginDescriptor: catalogPluginDescriptor,
    screenContribution: catalogScreenContribution,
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
    Component: d(() => import("@/features/collaboration/screens/CollaborationHostedScreen")),
    pluginDescriptor: collaborationPluginDescriptor,
    screenContribution: collabScreenContribution,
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
      () => import("@/features/dashboard-shell/screens/shell-overview-screen"),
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
    Component: d(() => import("@/features/desktop/apps/RecycleBinScreen")),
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
    Component: d(() => import("@/features/settings/screens/SettingsScreen")),
    pluginDescriptor: settingsPluginDescriptor,
    screenContribution: settingsScreenContribution,
  },
  {
    id: "pdf-viewer",
    title: "Lecteur PDF",
    blurb: "Visualiseur & Copilot IA",
    icon: FileText,
    hue: 350,
    defaultSize: { w: 1040, h: 760 },
    inLauncher: true,
    Component: d(() => import("@/features/desktop/screens/PdfViewerScreen")),
  },
  {
    id: "document-editor",
    title: "Modifier le document",
    blurb: "Éditeur des exports du catalogue",
    icon: FilePenLine,
    hue: 220,
    defaultSize: { w: 1100, h: 780 },
    inLauncher: false,
    Component: d(() => import("@/features/desktop/screens/DocumentEditorScreen")),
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
      import("@/features/desktop/screens/OfficeAppScreen").then((m) => ({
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
      import("@/features/desktop/screens/OfficeAppScreen").then((m) => ({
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
      import("@/features/desktop/screens/OfficeAppScreen").then((m) => ({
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
    Component: d(() => import("@/features/desktop/screens/FileExplorerScreen")),
  },
  {
    id: "data-explorer",
    title: "Explorateur de données",
    blurb: "Tables DuckDB, schémas & profils",
    icon: Database,
    hue: 190,
    defaultSize: { w: 1040, h: 740 },
    inLauncher: true,
    Component: d(() => import("@/features/desktop/screens/DataExplorerScreen")),
  },
  {
    id: "charts",
    title: "Graphiques",
    blurb: "Visualisation interactive des données",
    icon: BarChart3,
    hue: 275,
    defaultSize: { w: 1080, h: 760 },
    inLauncher: true,
    Component: d(() => import("@/features/desktop/screens/ChartBuilderScreen")),
  },
  {
    id: "sticky-notes",
    title: "Pense-bêtes",
    blurb: "Mémos, notes & listes rapides",
    icon: StickyNote,
    hue: 42,
    defaultSize: { w: 860, h: 620 },
    inLauncher: true,
    Component: d(() => import("@/features/desktop/apps/StickyNotesApp")),
  },
];

const APP_MAP = new Map(DESKTOP_APPS.map((a) => [a.id, a]));
if (collabScreenContribution?.id) {
  APP_MAP.set(collabScreenContribution.id, APP_MAP.get(collaborationPluginDescriptor.id)!);
}
if (catalogScreenContribution?.id) {
  const catalogApp = APP_MAP.get("folders");
  if (catalogApp) APP_MAP.set(catalogScreenContribution.id, catalogApp);
}
if (settingsScreenContribution?.id) {
  const settingsApp = APP_MAP.get("settings");
  if (settingsApp) APP_MAP.set(settingsScreenContribution.id, settingsApp);
}
if (importScreenContribution?.id) {
  const importApp = APP_MAP.get("upload");
  if (importApp) APP_MAP.set(importScreenContribution.id, importApp);
}

export function getApp(appId: string): DesktopApp | undefined {
  if (
    (appId === "collaboration" ||
      appId === "collaboration.workspace" ||
      appId === collabScreenContribution?.id) &&
    (useRuntimeMode.getState().mode !== "online" || !isFeatureAvailable("collaboration"))
  ) {
    return undefined;
  }
  if (
    appId === "collaboration.workspace" ||
    (collabScreenContribution?.id && appId === collabScreenContribution.id)
  ) {
    return APP_MAP.get("collaboration");
  }
  if (
    appId === "catalog.explorer" ||
    (catalogScreenContribution?.id && appId === catalogScreenContribution.id)
  ) {
    return APP_MAP.get("folders");
  }
  if (
    appId === "settings.view" ||
    (settingsScreenContribution?.id && appId === settingsScreenContribution.id)
  ) {
    return APP_MAP.get("settings");
  }
  if (
    appId === "import.wizard" ||
    (importScreenContribution?.id && appId === importScreenContribution.id)
  ) {
    return APP_MAP.get("upload");
  }
  if (appId === "moudir") return APP_MAP.get("moudir-chat");
  return APP_MAP.get(appId);
}

export const LAUNCHER_APPS = DESKTOP_APPS.filter((a) => a.inLauncher !== false);
export const PINNED_APPS = DESKTOP_APPS.filter((a) => a.pinned);
