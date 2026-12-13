import PackageFileExplorerScreen from "@dn/desktop/file-explorer";
import PackageRecycleBinScreen from "@dn/desktop/recycle-bin";
import PackageStickyNotesApp from "@dn/desktop/sticky-notes";
import { bindFiles } from "./bind-surface";

export const FileExplorerScreen = bindFiles(PackageFileExplorerScreen);
export const RecycleBinScreen = bindFiles(PackageRecycleBinScreen);
export const StickyNotesApp = bindFiles(PackageStickyNotesApp);
