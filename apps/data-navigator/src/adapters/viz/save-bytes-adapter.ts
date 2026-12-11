/**
 * Host document export saver adapter implementing `@dn/visualization`'s
 * `ChartBytesSaver` port over the desktop FS bridge. The single `savedListeners`
 * set lives in `@dn/visualization/ui`; this module registers the native saver
 * once and re-exports the shared `saveBytes` / `onDocumentSaved` identities.
 */

import type { ChartBytesSaver } from "@dn/visualization";
import { registerChartBytesSaver } from "@dn/visualization/ui";
import { hasDesktopFS, saveFileDialog, writeLocalFile } from "@/adapters/desktop/desktop-fs";

export { onDocumentSaved, saveBytes } from "@dn/visualization/ui";

/** Singleton `ChartBytesSaver` host adapter. */
const chartBytesSaver: ChartBytesSaver = {
  isAvailable: hasDesktopFS,
  saveDialog: (options) => saveFileDialog(options),
  writeFile: (filePath, bytes) => writeLocalFile(filePath, bytes),
};

registerChartBytesSaver(chartBytesSaver);
