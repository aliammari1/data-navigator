const FORBIDDEN_SQL =
  /\b(insert|update|delete|drop|alter|create|attach|detach|copy|pragma|truncate|grant|revoke|vacuum|export|import|install|load|call)\b|\breplace\b(?!\s*\()/i;

const SET_CONFIG_SQL = /\bSET\s+(SESSION\s+|GLOBAL\s+|LOCAL\s+)?[A-Za-z_][\w]*\s*(=|TO)(?=\s|'|$)/i;

const SQL_COMMENT = /\/\*|\*\/|--/;

const FROM_STRING_LITERAL = /\b(FROM|JOIN)\s+(?:[eE]\s*)?'/i;

const DANGEROUS_SQL_FUNCTIONS =
  /\b(read_\w+|parquet_\w+|sniff_csv|glob|getenv|duckdb_secrets|current_setting)\s*\(/i;

const DANGEROUS_SQL_FUNCTIONS_ALLOW_READ_PARQUET =
  /\b(read_(?!parquet\b)\w+|parquet_\w+|sniff_csv|glob|getenv|duckdb_secrets|current_setting)\s*\(/i;

const INVISIBLE_CHARS = /[\u200B-\u200D\u2060\uFEFF]/g;

/**
 * Replace single-quoted SQL string literals (including escaped `''`) with `''`.
 * Preserving the `''` sentinel lets callers detect `FROM ''` / `JOIN ''` table
 * sources while ignoring keywords, comments, or semicolons inside string data.
 */
export function stripSqlStringLiterals(sql: string): string {
  return sql.replace(/'(?:[^']|'')*'/g, "''");
}

export function sanitizeSql(sql: string): string {
  let s = sql.replace(INVISIBLE_CHARS, "").trim();
  const fence = s.match(/^```(?:sql)?\s*([\s\S]*?)\s*```$/i);
  if (fence?.[1]) {
    s = fence[1].trim();
  }
  s = s.replace(/^(\s*(?:--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)+/i, "").trim();
  s = s.replace(/;+\s*$/, "").trim();
  return s;
}

export interface ReadOnlySqlFragmentOptions {
  /** Prefix for error messages (default: "Unsafe SQL"). */
  errorPrefix?: string;
  /** Permit `read_parquet(...)` for sandboxed utility-process scans (default: false). */
  allowReadParquet?: boolean;
}

/**
 * Quote-aware safety guard for read-only SQL statements and WHERE fragments.
 */
export function assertReadOnlySqlFragment(
  sql: string,
  options?: ReadOnlySqlFragmentOptions,
): string {
  const prefix = options?.errorPrefix ?? "Unsafe SQL";
  const trimmed = sanitizeSql(sql);
  const withoutStringLiterals = stripSqlStringLiterals(trimmed);

  // Comments can separate a file-reading function from its opening parenthesis,
  // bypassing the dangerous-function check below (e.g. read_text/**/(...)).
  if (SQL_COMMENT.test(withoutStringLiterals)) {
    throw new Error(`${prefix}: comments are not allowed.`);
  }

  if (withoutStringLiterals.includes(";")) {
    throw new Error(`${prefix}: multiple statements are not allowed.`);
  }

  if (SET_CONFIG_SQL.test(withoutStringLiterals)) {
    throw new Error(`${prefix}: SET configuration is not allowed.`);
  }

  if (FORBIDDEN_SQL.test(withoutStringLiterals)) {
    throw new Error(`${prefix}: contains a non-read-only keyword.`);
  }

  if (FROM_STRING_LITERAL.test(withoutStringLiterals)) {
    throw new Error(`${prefix}: string-literal table source is not allowed.`);
  }

  const dangerousFnRegex = options?.allowReadParquet
    ? DANGEROUS_SQL_FUNCTIONS_ALLOW_READ_PARQUET
    : DANGEROUS_SQL_FUNCTIONS;
  // `"read_csv"(...)` invokes the same function as `read_csv(...)`.
  if (dangerousFnRegex.test(withoutStringLiterals.replaceAll('"', ""))) {
    throw new Error(`${prefix}: dangerous file/IO/env function is not allowed.`);
  }

  return trimmed;
}

export function assertReadOnlySql(sql: string): string {
  const trimmed = sanitizeSql(sql);
  const withoutStringLiterals = stripSqlStringLiterals(trimmed);

  if (SET_CONFIG_SQL.test(withoutStringLiterals)) {
    throw new Error("AI SQL rejected: SET configuration is not allowed.");
  }

  if (!/^\s*(select|with)\b/i.test(trimmed)) {
    throw new Error("AI SQL rejected: only SELECT/WITH queries are allowed.");
  }

  return assertReadOnlySqlFragment(trimmed, { errorPrefix: "AI SQL rejected" });
}
