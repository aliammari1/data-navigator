import {
  AtomIcon,
  CreditCardIcon,
  DashboardIcon,
  FolderIcon,
  LayoutGridIcon,
  MessageCircleIcon,
  SettingsIcon,
  Trash2Icon,
  UploadIcon,
  UsersIcon,
} from "@animateicons/react/lucide";
import {
  captureSnapshot as capturePackageSnapshot,
  type DesktopChromeHost,
  DesktopChromeProvider,
  Dock as PackageDock,
  DockWindowPreview as PackageDockWindowPreview,
  Explainable as PackageExplainable,
  Launcher as PackageLauncher,
  MenuBar as PackageMenuBar,
  SelectToAsk as PackageSelectToAsk,
  SnapshotsLayer as PackageSnapshotsLayer,
  Spotlight as PackageSpotlight,
  WindowFrame as PackageWindowFrame,
  WindowTabBar as PackageWindowTabBar,
  WorkspacesMenu as PackageWorkspacesMenu,
} from "@dn/desktop/ui";
import { fmtPct } from "@dn/telecom/domain/format";
import { widgetSize } from "@dn/telecom/ui/widgets/widget-registry";
import { type ComponentType } from "react";
import { useAI } from "@/adapters/ai/provider/use-ai";
import { QuickLook } from "@/adapters/desktop/quick-look";
import { WidgetsLayer } from "@/adapters/desktop/widgets-layer";
import { useRuntimeMode } from "@/adapters/runtime-mode";
import { useWidgetTelecomData } from "@/adapters/telecom/use-widget-telecom-data";
import { DockJumpList } from "@/composition/desktop/components/dock-extras";
import { getApp, LAUNCHER_APPS, PINNED_APPS } from "@/composition/desktop/core/app-registry";
import { resolveCommands } from "@/composition/desktop/core/commands";
import { useMenuContext } from "@/composition/desktop/core/menu/use-menu-context";
import { askMoudir } from "@/composition/desktop/core/moudir-bridge";
import { desktopStoreBindings } from "@/core/stores/desktop-store";
import { useShellStore } from "@/core/stores/shell-store";
import { useAppTheme } from "@/hooks/use-app-theme";

/**
 * App binding of the `@dn/desktop` chrome host port: the singleton desktop store, the
 * plugin-aware app registry (disabled plugins are already omitted there), runtime mode,
 * snapshot capture and the app-owned dock jump list and animated glyphs.
 */
export const desktopChromeHost: DesktopChromeHost = {
  desktop: desktopStoreBindings,
  assistant: { useAI, askMoudir },
  QuickLook,
  WidgetsLayer,
  useTheme: useAppTheme,
  useHeadlineMetric: () => {
    const telecom = useWidgetTelecomData();
    return telecom.ready && telecom.kpi
      ? { value: fmtPct(telecom.kpi.successRate), source: telecom.fileName }
      : null;
  },
  useMenuGroups: useMenuContext,
  setDesktopMode: (enabled) => useShellStore.getState().setDesktopMode(enabled),
  widgetSize,
  getApp,
  pinnedApps: PINNED_APPS,
  launcherApps: LAUNCHER_APPS,
  useOnline: () => useRuntimeMode((state) => state.mode === "online"),
  resolveCommands,
  captureSnapshot: (snapshot) => capturePackageSnapshot(desktopStoreBindings, snapshot),
  JumpList: DockJumpList,
  animatedIcons: {
    home: DashboardIcon,
    moudir: AtomIcon,
    "moudir-chat": MessageCircleIcon,
    telecom: CreditCardIcon,
    settings: SettingsIcon,
    upload: UploadIcon,
    folders: FolderIcon,
    collaboration: UsersIcon,
  },
  launchIcon: LayoutGridIcon,
  trashIcon: Trash2Icon,
};

function bindChrome<Props extends object>(Chrome: ComponentType<Props>): ComponentType<Props> {
  const Bound = (props: Props) => (
    <DesktopChromeProvider host={desktopChromeHost}>
      <Chrome {...props} />
    </DesktopChromeProvider>
  );
  Bound.displayName = `WithDesktopChrome(${Chrome.displayName ?? Chrome.name ?? "Chrome"})`;
  return Bound;
}

/** Freezes an artifact onto the desktop as a pinned snapshot through the singleton desktop store. */
export function captureSnapshot(
  snapshot: Parameters<DesktopChromeHost["captureSnapshot"]>[0],
): string {
  return desktopChromeHost.captureSnapshot(snapshot);
}

/** `@dn/desktop` chrome with the app host bound; the legacy `@/composition/desktop/components/*` paths forward here. */
export const Dock = bindChrome(PackageDock);
export const DockWindowPreview = bindChrome(PackageDockWindowPreview);
export const Launcher = bindChrome(PackageLauncher);
export const SnapshotsLayer = bindChrome(PackageSnapshotsLayer);
export const MenuBar = bindChrome(PackageMenuBar);
export const SelectToAsk = bindChrome(PackageSelectToAsk);
export const Spotlight = bindChrome(PackageSpotlight);
export const Explainable = bindChrome(PackageExplainable);
export const WindowFrame = bindChrome(PackageWindowFrame);
export const WindowTabBar = bindChrome(PackageWindowTabBar);
export const WorkspacesMenu = bindChrome(PackageWorkspacesMenu);
