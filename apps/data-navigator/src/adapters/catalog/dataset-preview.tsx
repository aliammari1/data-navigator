import {
  DatasetPreview as CatalogDatasetPreview,
  type DatasetPreviewProps as CatalogDatasetPreviewProps,
} from "@dn/data-catalog/ui";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";

export type DatasetPreviewProps = Omit<CatalogDatasetPreviewProps, "runReadOnlyQuery">;

/** Host binding: supplies the DuckDB read-only query port to the portable preview dialog. */
export function DatasetPreview(props: DatasetPreviewProps) {
  return <CatalogDatasetPreview {...props} runReadOnlyQuery={runReadOnlyQuery} />;
}
