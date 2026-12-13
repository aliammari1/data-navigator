import {
  Desktop as PackageDesktop,
  DesktopContextMenu as PackageDesktopContextMenu,
  Inspector as PackageInspector,
} from "@dn/desktop/ui";
import { bindFiles } from "./bind-surface";

export const Desktop = bindFiles(PackageDesktop);
export const Inspector = bindFiles(PackageInspector);
export const DesktopContextMenu = bindFiles(PackageDesktopContextMenu);
