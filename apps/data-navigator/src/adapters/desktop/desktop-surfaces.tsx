import {
  Desktop as PackageDesktop,
  DesktopContextMenu as PackageDesktopContextMenu,
  DesktopIcons as PackageDesktopIcons,
  Inspector as PackageInspector,
} from "@dn/desktop/ui";
import { bindFiles } from "./bind-surface";

export type { ContextMenuState } from "@dn/desktop/ui";

export const DesktopIcons = bindFiles(PackageDesktopIcons);
export const Desktop = bindFiles(PackageDesktop);
export const Inspector = bindFiles(PackageInspector);
export const DesktopContextMenu = bindFiles(PackageDesktopContextMenu);
