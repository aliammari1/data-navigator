import { useImportHistory as usePortableHistory } from "@dn/data-import/pipeline";
import { isElectron } from "@/adapters/electron/electron-fs";
import { importIngest } from "@/adapters/import/ingest";

export type { ImportHistoryEntry } from "@dn/data-import/pipeline";
export function useImportHistory() {
  return usePortableHistory(importIngest, isElectron);
}
