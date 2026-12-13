import { type PreviewState, usePreviewRows as useCatalogPreviewRows } from "@dn/data-catalog/ui";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";

export type { PreviewState };

/** Host binding: feeds the DuckDB read-only query path into the portable preview hook. */
export function usePreviewRows(viewName: string | null, limit = 20): PreviewState {
  return useCatalogPreviewRows(runReadOnlyQuery, viewName, limit);
}
