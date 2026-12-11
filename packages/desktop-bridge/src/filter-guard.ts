const STATEMENT_SEPARATOR = /;/;
const SQL_COMMENT = /--|\/\*|\*\//;
const STATEMENT_KEYWORD =
  /\b(CREATE|DROP|ALTER|INSERT|UPDATE|DELETE|COPY|EXPORT|IMPORT|ATTACH|DETACH|INSTALL|LOAD|CALL|PRAGMA|SET|TRUNCATE|GRANT|REVOKE|VACUUM)\b|\bREPLACE\b(?!\s*\()/i;
const FILE_IO_FUNCTION =
  /\b(read_\w+|parquet_\w+|sniff_csv|glob|getenv|duckdb_secrets|current_setting)\s*\(/i;
const FROM_STRING_LITERAL = /\b(FROM|JOIN)\s+(?:[eE]\s*)?'/i;
const SET_CONFIG = /\bSET\s+(SESSION\s+|GLOBAL\s+|LOCAL\s+)?[A-Za-z_][\w]*\s*(=|TO)(?=\s|'|$)/i;

export function stripStringLiterals(sql: string): string {
  return sql.replace(/'(?:[^']|'')*'/g, "''");
}

export function assertSafeFilterFragment(where: string): string {
  const code = stripStringLiterals(where);
  if (STATEMENT_SEPARATOR.test(code)) {
    throw new Error("Unsafe filter: statement separator (;) is not allowed.");
  }
  if (SQL_COMMENT.test(code)) {
    throw new Error("Unsafe filter: SQL comments are not allowed.");
  }
  if (STATEMENT_KEYWORD.test(code)) {
    throw new Error("Unsafe filter: statement keywords are not allowed.");
  }
  if (FROM_STRING_LITERAL.test(code)) {
    throw new Error("Unsafe filter: string-literal table source is not allowed.");
  }
  // `"read_csv"(...)` invokes the same function as `read_csv(...)`.
  if (FILE_IO_FUNCTION.test(code.replaceAll('"', ""))) {
    throw new Error("Unsafe filter: file/IO functions are not allowed.");
  }
  if (SET_CONFIG.test(code)) {
    throw new Error("Unsafe filter: SET configuration is not allowed.");
  }
  return where;
}
