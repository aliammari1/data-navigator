import { useDesktopStore } from "@/features/desktop/store/desktop-store";
import { runReadOnlyQuery } from "@/platform/duckdb/duckdb";

export interface MoudirQueryResult {
  sql: string;
  rows: Record<string, unknown>[];
  columns: string[];
  rowCount: number;
  executionTimeMs: number;
  error?: string;
}

/**
 * Translates natural language questions or telecom query presets into high-performance DuckDB SQL.
 * If input is already raw SQL, normalizes and returns it safely.
 */
export function translateNaturalLanguageToSql(query: string, tableName = "transactions"): string {
  const clean = query.trim();
  const lower = clean.toLowerCase();

  // If already standard SQL, return as-is
  if (
    lower.startsWith("select ") ||
    lower.startsWith("with ") ||
    lower.startsWith("pragma ") ||
    lower.startsWith("explain ")
  ) {
    return clean;
  }

  // 1. Top channels by revenue
  if (
    lower.includes("canal") ||
    lower.includes("canaux") ||
    lower.includes("channel") ||
    lower.includes("revenu") ||
    lower.includes("top 5 canaux")
  ) {
    return `SELECT 
  CANAL, 
  COUNT(*) as volume_tx, 
  ROUND(SUM(MONTANT), 2) as revenu_total_tnd, 
  ROUND(AVG(MONTANT), 2) as montant_moyen_tnd, 
  ROUND(100.0 * COUNT(CASE WHEN STATUT = 'PST' THEN 1 END) / COUNT(*), 2) as taux_succes_pct 
FROM "${tableName}" 
GROUP BY CANAL 
ORDER BY revenu_total_tnd DESC 
LIMIT 5;`;
  }

  // 2. Peak failure hours
  if (
    lower.includes("heure") ||
    lower.includes("peak") ||
    lower.includes("échec") ||
    lower.includes("echec") ||
    lower.includes("pointe")
  ) {
    return `SELECT 
  EXTRACT(HOUR FROM TRY_CAST(DATE_HEURE AS TIMESTAMP)) as heure, 
  COUNT(*) as volume_total, 
  COUNT(CASE WHEN STATUT != 'PST' THEN 1 END) as echecs, 
  ROUND(100.0 * COUNT(CASE WHEN STATUT != 'PST' THEN 1 END) / COUNT(*), 2) as taux_echec_pct 
FROM "${tableName}" 
GROUP BY heure 
ORDER BY echecs DESC 
LIMIT 10;`;
  }

  // 3. Status breakdown & success rate
  if (
    lower.includes("statut") ||
    lower.includes("status") ||
    lower.includes("succès") ||
    lower.includes("succes") ||
    lower.includes("taux de succès")
  ) {
    return `SELECT 
  STATUT, 
  COUNT(*) as total_transactions, 
  ROUND(SUM(MONTANT), 2) as montant_total_tnd, 
  ROUND(AVG(LATENCE_MS), 1) as latence_moyenne_ms 
FROM "${tableName}" 
GROUP BY STATUT 
ORDER BY total_transactions DESC;`;
  }

  // 4. USSD vs Web conversion
  if (
    lower.includes("ussd") ||
    lower.includes("web") ||
    lower.includes("conversion") ||
    lower.includes("comparaison")
  ) {
    return `SELECT 
  CANAL, 
  COUNT(*) as volume_transactions, 
  ROUND(SUM(MONTANT), 2) as chiffre_affaires_tnd, 
  ROUND(100.0 * COUNT(CASE WHEN STATUT = 'PST' THEN 1 END) / COUNT(*), 2) as taux_conversion_pct 
FROM "${tableName}" 
WHERE UPPER(CANAL) IN ('USSD', 'WEB', 'MOBILE_APP', 'APP', 'POS', 'ATM') 
GROUP BY CANAL 
ORDER BY volume_transactions DESC;`;
  }

  // 5. Top errors & anomalies
  if (
    lower.includes("erreur") ||
    lower.includes("error") ||
    lower.includes("anomalie") ||
    lower.includes("code_erreur")
  ) {
    return `SELECT 
  CODE_ERREUR, 
  COUNT(*) as occurrences, 
  ROUND(SUM(MONTANT), 2) as montant_impacte_tnd, 
  ROUND(AVG(LATENCE_MS), 1) as latence_moyenne_ms 
FROM "${tableName}" 
WHERE CODE_ERREUR IS NOT NULL AND CODE_ERREUR != '' AND STATUT != 'PST' 
GROUP BY CODE_ERREUR 
ORDER BY occurrences DESC 
LIMIT 10;`;
  }

  // 6. Regional performance
  if (
    lower.includes("région") ||
    lower.includes("region") ||
    lower.includes("gouvernorat") ||
    lower.includes("sfax") ||
    lower.includes("tunis")
  ) {
    return `SELECT 
  REGION, 
  COUNT(*) as total_tx, 
  ROUND(SUM(MONTANT), 2) as ca_total_tnd, 
  ROUND(100.0 * COUNT(CASE WHEN STATUT = 'PST' THEN 1 END) / COUNT(*), 2) as taux_succes_pct 
FROM "${tableName}" 
GROUP BY REGION 
ORDER BY total_tx DESC 
LIMIT 10;`;
  }

  // Default exploratory sample query
  return `SELECT * FROM "${tableName}" LIMIT 50;`;
}

/**
 * Executes a natural language query or raw SQL directly in DuckDB with timing and telemetry.
 */
export async function executeMoudirQuery(
  queryOrSql: string,
  tableName = "transactions",
): Promise<MoudirQueryResult> {
  const sql = translateNaturalLanguageToSql(queryOrSql, tableName);
  const start = performance.now();

  try {
    const rawRows = await runReadOnlyQuery(sql);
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
 * Converts query result rows and columns to formatted RFC4180 CSV string.
 */
export function exportQueryResultsToCsv(result: MoudirQueryResult): string {
  if (!result.columns.length || !result.rows.length) {
    return result.columns.join(";") + "\n";
  }

  const header = result.columns.join(";");
  const lines = result.rows.map((row) =>
    result.columns
      .map((col) => {
        const val = row[col];
        if (val === null || val === undefined) return "";
        const str = String(val);
        if (str.includes(";") || str.includes('"') || str.includes("\n")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      })
      .join(";"),
  );

  return [header, ...lines].join("\n");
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
