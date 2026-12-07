/**
 * Host document export saver adapter implementing `@dn/visualization`'s
 * `ChartBytesSaver` port over the desktop FS bridge. The single `savedListeners`
 * set lives in `@dn/visualization/ui`; this module registers the native saver
 * once and re-exports the shared `saveBytes` / `onDocumentSaved` identities.
 */

import type { ChartBytesSaver } from "@dn/visualization";
import { registerChartBytesSaver } from "@dn/visualization/ui";
import { hasElectronFS, saveFileDialog, writeLocalFile } from "@/adapters/electron/electron-fs";

export type {
  ExportKind,
  SavedDocumentEvent,
  SavedDocumentListener,
  SaveResult,
} from "@dn/visualization";
export { onDocumentSaved, saveBytes } from "@dn/visualization/ui";

/** Singleton `ChartBytesSaver` host adapter. */
export const chartBytesSaver: ChartBytesSaver = {
  isAvailable: hasElectronFS,
  saveDialog: (options) => saveFileDialog(options),
  writeFile: (filePath, bytes) => writeLocalFile(filePath, bytes),
};

registerChartBytesSaver(chartBytesSaver);
