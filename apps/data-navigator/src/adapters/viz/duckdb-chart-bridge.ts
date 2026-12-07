/**
 * Host DuckDB chart query adapter.
 *
 * Delegates pure SQL translation and CSV formatting to `@dn/visualization` and
 * binds the host's read-only DuckDB query executor and desktop file store.
 */

import {
  type ChartQueryExecutor,
  exportQueryResultsToCsv,
  type MoudirQueryResult,
  translateNaturalLanguageToSql,
} from "@dn/visualization";
import { runReadOnlyQuery } from "@/adapters/duckdb/duckdb";
import { useDesktopStore } from "@/core/stores/desktop-store";

export type { MoudirQueryResult };
export { exportQueryResultsToCsv, translateNaturalLanguageToSql };

/** Host read-only DuckDB executor bound to the `ChartQueryExecutor` port. */
export const hostChartQueryExecutor: ChartQueryExecutor = {
  executeQuery: async <TRow = Record<string, unknown>>(sql: string) =>
    (await runReadOnlyQuery(sql)) as unknown as TRow[],
};

/**
 * Executes a natural language query or raw SQL in DuckDB with timing and telemetry.
 */
export async function executeMoudirQuery(
  queryOrSql: string,
  tableName = "transactions",
  executor: ChartQueryExecutor = hostChartQueryExecutor,
): Promise<MoudirQueryResult> {
  const sql = translateNaturalLanguageToSql(queryOrSql, tableName);
  const start = performance.now();

  try {
    const rawRows = await executor.executeQuery(sql);
    const executionTimeMs = Math.round((performance.now() - start) * 10) / 10;

    const rows = Array.isArray(rawRows) ? rawRows : [];
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

    return {
      sql,
      rows,
      columns,
      rowCount: rows.length,
      executionTimeMs,
    };
  } catch (err) {
    const executionTimeMs = Math.round((performance.now() - start) * 10) / 10;
    const error = err instanceof Error ? err.message : String(err);

    return {
      sql,
      rows: [],
      columns: [],
      rowCount: 0,
      executionTimeMs,
      error,
    };
  }
}

/**
 * Saves DuckDB query results directly into Desktop files (`desktopFiles`) for instant reuse.
 */
export function saveQueryResultToDesktop(
  result: MoudirQueryResult,
  queryTitle = "Requete_Moudir",
): string {
  const cleanTitle = queryTitle.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
  const fileName = `${cleanTitle}_${Date.now().toString().slice(-4)}.csv`;
  const csvContent = exportQueryResultsToCsv(result);
  const base64 = typeof btoa !== "undefined" ? btoa(unescape(encodeURIComponent(csvContent))) : "";

  const addDesktopFile = useDesktopStore.getState().addDesktopFile;
  const fileId = addDesktopFile({
    name: fileName,
    kind: "csv",
    size: csvContent.length,
    dataUrl: `data:text/csv;base64,${base64}`,
    tags: ["#Télécom", "#Requête", "#DuckDB"],
  });

  return fileId;
}
