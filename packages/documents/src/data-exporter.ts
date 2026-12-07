/**
 * Client-side data export and SQL utilities for the desktop workspace.
 *
 * Provides RFC 4180-compliant CSV and pretty JSON generation directly from
 * DuckDB query results or dataset stores, triggering browser downloads without
 * server round-trips.
 */

import Papa from "papaparse";

/**
 * Escapes a single CSV cell value according to RFC 4180 rules.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (str.includes('"') || str.includes(",") || str.includes("\n") || str.includes("\r")) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Converts an array of row objects into RFC 4180 CSV string with CRLF line endings.
 * Uses PapaParse with JSON object normalization.
 */
export function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const normalized = rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = typeof v === "object" && v !== null ? JSON.stringify(v) : v;
    }
    return out;
  });
  return Papa.unparse(normalized, { newline: "\r\n" });
}

/**
 * Initiates a browser download for a Blob payload.
 */
function triggerFileDownload(blob: Blob, filename: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports row objects directly to a downloadable CSV file.
 */
export function exportRowsToCsv(rows: Record<string, unknown>[], filename = "export.csv"): void {
  const csv = rowsToCsv(rows);
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
  triggerFileDownload(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

/**
 * Exports row objects directly to a downloadable JSON file.
 */
function exportRowsToJson(rows: Record<string, unknown>[], filename = "export.json"): void {
  const json = JSON.stringify(rows, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  triggerFileDownload(blob, filename.endsWith(".json") ? filename : `${filename}.json`);
}

/**
 * Queries DuckDB for all rows of a dataset or view and triggers a CSV export.
 */
export async function exportDatasetToCsv(
  runReadOnlyQuery: (sql: string) => Promise<Record<string, unknown>[]>,
  tableNameOrId: string,
  filename?: string,
): Promise<void> {
  const safeName = tableNameOrId.replaceAll('"', '""');
  const rows = await runReadOnlyQuery(`SELECT * FROM "${safeName}"`);
  exportRowsToCsv(rows, filename || `${tableNameOrId}.csv`);
}

/**
 * Queries DuckDB for all rows of a dataset or view and triggers a JSON export.
 */
export async function exportDatasetToJson(
  runReadOnlyQuery: (sql: string) => Promise<Record<string, unknown>[]>,
  tableNameOrId: string,
  filename?: string,
): Promise<void> {
  const safeName = tableNameOrId.replaceAll('"', '""');
  const rows = await runReadOnlyQuery(`SELECT * FROM "${safeName}"`);
  exportRowsToJson(rows, filename || `${tableNameOrId}.json`);
}

/**
 * Copies a string to clipboard with fallback.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const success = document.execCommand("copy");
      document.body.removeChild(textarea);
      return success;
    } catch {
      return false;
    }
  }

  return false;
}
