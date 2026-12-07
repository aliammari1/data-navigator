/**
 * Column-stats host adapter.
 *
 * Pure SQL construction and row shaping live in `@dn/data-engine`; this adapter
 * binds `fetchColumnStats` to the app's read-only DuckDB query runner.
 */

import {
  buildColumnStatsSQL,
  type CategoricalColumnStats,
  type ColumnStats,
  fetchColumnStatsWithQuery,
  NUM_BINS,
  type NumericBin,
  type NumericColumnStats,
  type StatColumn,
  shapeCategoricalColumnStats,
  shapeColumnStats,
  shapeNumericColumnStats,
  TOP_K,
} from "@dn/data-engine";
// Transitional import through the compatibility shim so existing test mocks on
// `@/adapters/duckdb/duckdb` continue to intercept calls until Phase 6 cleanup.
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";

export {
  buildColumnStatsSQL,
  type CategoricalColumnStats,
  type ColumnStats,
  fetchColumnStatsWithQuery,
  NUM_BINS,
  type NumericBin,
  type NumericColumnStats,
  type StatColumn,
  shapeCategoricalColumnStats,
  shapeColumnStats,
  shapeNumericColumnStats,
  TOP_K,
};

/**
 * Fetch one column's profile in a single read-only scan. `baseSql` is the
 * statement that yields the table (lineage WITH-chain or `SELECT * FROM
 * "view"`). Throws the DuckDB error message on failure so the caller can show
 * it verbatim.
 */
export async function fetchColumnStats(baseSql: string, column: StatColumn): Promise<ColumnStats> {
  return fetchColumnStatsWithQuery(runReadOnlyQuery, baseSql, column);
}
