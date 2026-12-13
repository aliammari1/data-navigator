import { useImportHistory as usePortableHistory } from "@dn/data-import/pipeline";
import { isDesktop } from "@/adapters/desktop/desktop-fs";
import { importIngest } from "@/adapters/import/ingest";

export function useImportHistory() {
  return usePortableHistory(importIngest, isDesktop);
}
