import { useImportHistory as usePortableHistory } from "@dn/data-import/pipeline";
import { isElectron } from "@/adapters/electron/electron-fs";
import { importIngest } from "@/adapters/import/ingest";

export function useImportHistory() {
  return usePortableHistory(importIngest, isElectron);
}
