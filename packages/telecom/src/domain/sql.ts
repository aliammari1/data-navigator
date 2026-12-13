import { CHANNEL_REGISTRY } from "./channel-registry";
import { type ChannelDef, VOUCHER_LEN_CONDITIONS } from "./report-engine";
import {
  type ClassifiedStatusSemantic,
  DEFAULT_STATUS_MAPPINGS,
  SEMANTIC_TO_CATEGORY,
  SPEC_STATUS_CODES,
} from "./status-definitions";
import type { CanalKey, ColumnMapping, StatusMapping } from "./types";

export { SEMANTIC_TO_CATEGORY, SPEC_STATUS_CODES };

// ─── Identifier / literal quoting ─────────────────────────────────────────────

/** Safe SQL identifier quoting. Rejects identifiers containing dangerous characters. */
export function qc(col: string): string {
  if (!col || typeof col !== "string") {
    throw new TypeError("Invalid column identifier: must be a non-empty string");
  }
  // Reject identifiers that could be used for SQL injection
  if (/[;\\]|--|\/\*|\*\//.test(col)) {
    throw new Error(`Unsafe column identifier rejected: ${col}`);
  }
  return `"${col.replaceAll('"', '""')}"`;
}

const ALLOWED_SQL_EXPR_RE =
  /^(?:(?:COALESCE|DATEDIFF|CAST|TRY_CAST|TRY_STRPTIME|SPLIT_PART|TRIM|UPPER|LOWER|NULLIF|ROUND|ABS|EXTRACT|DATE_TRUNC)\s*\([\s\S]*\)|CASE\s+[\s\S]+\bEND)$/i;

/** True when `expr` is a single function call whose outer parentheses close at the very end. */
function isSingleFunctionCall(expr: string): boolean {
  const code = expr.replace(/'(?:[^']|'')*'/g, "''");
  let depth = 0;
  for (let index = code.indexOf("("); index >= 0 && index < code.length; index += 1) {
    if (code[index] === "(") {
      depth += 1;
    } else if (code[index] === ")") {
      depth -= 1;
      if (depth <= 0) {
        return depth === 0 && index === code.length - 1;
      }
    }
  }
  return false;
}

/** Returns a SQL expression for col, or NULL literal when col is unmapped (empty string). */
export function colExpr(col: string): string {
  if (!col) return "NULL";
  const trimmed = col.trim();
  if (
    ALLOWED_SQL_EXPR_RE.test(trimmed) &&
    (/^CASE\b/i.test(trimmed) || isSingleFunctionCall(trimmed))
  ) {
    if (/[;\\]|--|\/\*|\*\//.test(trimmed)) {
      throw new Error(`Unsafe SQL expression rejected: ${col}`);
    }
    return trimmed;
  }
  return qc(trimmed);
}

export function sqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * SQL expression for counting distinct subscribers. When CUSTOMER_MSISDN exists on
 * the table, it is preferred over the mapped distributor/account MSISDN column.
 */
export function subscriberDistinctExpr(
  m: ColumnMapping,
  availableCols?: ReadonlySet<string>,
): string {
  const parts: string[] = [];
  if (availableCols?.has("CUSTOMER_MSISDN")) {
    parts.push(`CAST(${qc("CUSTOMER_MSISDN")} AS VARCHAR)`);
  }
  const mapped = m.msisdn?.trim();
  if (mapped) {
    const mappedIsCustomer =
      mapped.toUpperCase() === "CUSTOMER_MSISDN" && availableCols?.has("CUSTOMER_MSISDN");
    if (!mappedIsCustomer) {
      parts.push(`CAST(${colExpr(mapped)} AS VARCHAR)`);
    }
  }
  if (parts.length === 0) return "NULL";
  if (parts.length === 1) return parts[0];
  return `COALESCE(${parts.join(", ")})`;
}

// ─── Status normalisation ─────────────────────────────────────────────────────

export function normalizeStatusCode(
  status: string,
  mapping: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): string {
  const code = status.trim().toUpperCase();
  if (!code) return "";
  const configured = mapping.find((m) => m.rawCode.toUpperCase() === code);
  if (configured) {
    return configured.semantic === "other"
      ? "OTHER"
      : (SEMANTIC_TO_CATEGORY[configured.semantic] ?? "OTHER");
  }
  for (const [semantic, codes] of Object.entries(SPEC_STATUS_CODES) as Array<
    [ClassifiedStatusSemantic, string[]]
  >) {
    if (codes.includes(code)) return SEMANTIC_TO_CATEGORY[semantic];
  }
  return "OTHER";
}

export function statusNorm(
  m: ColumnMapping,
  sm: StatusMapping[] = DEFAULT_STATUS_MAPPINGS,
): string {
  const s = qc(m.status);
  const v = `UPPER(TRIM(CAST(${s} AS VARCHAR)))`;
  const configuredCodes = new Set(sm.map((e) => e.rawCode.trim().toUpperCase()));
  const whenClauses = sm
    .filter((e) => e.rawCode.trim())
    .map((e) => {
      const code = e.rawCode.trim().toUpperCase();
      const cat = e.semantic === "other" ? "OTHER" : (SEMANTIC_TO_CATEGORY[e.semantic] ?? "OTHER");
      return `WHEN ${v} = ${sqlLiteral(code)} THEN ${sqlLiteral(cat)}`;
    });

  for (const [semantic, codes] of Object.entries(SPEC_STATUS_CODES) as Array<
    [ClassifiedStatusSemantic, string[]]
  >) {
    const missingCodes = codes.filter((code) => !configuredCodes.has(code));
    if (missingCodes.length === 0) continue;
    whenClauses.push(
      `WHEN ${v} IN (${missingCodes.map(sqlLiteral).join(",")}) THEN ${sqlLiteral(
        SEMANTIC_TO_CATEGORY[semantic],
      )}`,
    );
  }

  if (whenClauses.length > 0) {
    return `CASE
    ${whenClauses.join("\n    ")}
    WHEN ${v} = '' THEN 'OTHER'
    ELSE 'OTHER'
  END`;
  }

  return "'OTHER'";
}

// ─── Hour extraction ──────────────────────────────────────────────────────────

/** Extract hour (0–23) from TRANSACTION_DATE column. Format: "DD/MM/YYYY HH:MM:SS" */
export function hourExpr(m: ColumnMapping): string {
  const d = qc(m.transactionDate);
  return `TRY_CAST(SPLIT_PART(SPLIT_PART(CAST(${d} AS VARCHAR),' ',2),':',1) AS INTEGER)`;
}

// ─── Canal classification ─────────────────────────────────────────────────────

function anyChannel(channels: readonly ChannelDef[], availableCols?: Set<string>): string {
  return `(${channels
    .map((ch) => {
      let cond = ch.condition;
      if (availableCols) {
        cond = cond.replace(
          /\b(ACCOUNT_LAYER_ID|ACCOUNT_GROUP_ID|SERVICE_CLASS_NAME|BRAND_CATEGORY_NAME|CUSTOMER_MSISDN|ACCOUNT_MSISDN|SALES_PERSON)\b/g,
          (col) => (availableCols.has(col.toUpperCase()) ? col : "NULL"),
        );
      } else {
        cond = cond.replace(
          /\b(ACCOUNT_LAYER_ID|ACCOUNT_GROUP_ID|SERVICE_CLASS_NAME|BRAND_CATEGORY_NAME|CUSTOMER_MSISDN|ACCOUNT_MSISDN|SALES_PERSON)\b/g,
          "NULL",
        );
      }
      return `(${cond})`;
    })
    .join(" OR ")})`;
}

export function canalWhere(
  m: ColumnMapping,
  availableCols?: Set<string>,
): Record<CanalKey, string> {
  void m;
  return Object.fromEntries(
    CHANNEL_REGISTRY.map(({ key, channels }) => [key, anyChannel(channels, availableCols)]),
  ) as Record<CanalKey, string>;
}

/**
 * Classifies a row into its report category strictly by the spec criteria
 * (BRAND_D, ACCOUNT_LAYER_ID, ACCOUNT_GROUP_ID, ACCOUNT_MSISDN); rows no spec
 * rule matches stay 'Other' so they surface for classification.
 */
export function canalCaseExpr(m: ColumnMapping, availableCols?: Set<string>): string {
  const w = canalWhere(m, availableCols);
  const cases = CHANNEL_REGISTRY.map(
    ({ key, label }) => `WHEN ${w[key]} THEN ${sqlLiteral(label)}`,
  ).join("\n    ");
  return `CASE
    ${cases}
    ELSE 'Other'
  END`;
}

/**
 * Voucher subtype classification from VOUCHER_CODE and SERIAL_NUMBER lengths.
 */
export function voucherSubtypeCaseExpr(): string {
  return `CASE
    WHEN ${VOUCHER_LEN_CONDITIONS.payment} THEN 'Evoucher de Paiement'
    WHEN ${VOUCHER_LEN_CONDITIONS.evoucherOnDemand} THEN 'Evoucher On Demand'
    WHEN ${VOUCHER_LEN_CONDITIONS.legacy} THEN 'Legacy Voucher'
    WHEN ${VOUCHER_LEN_CONDITIONS.code13Serial8to12} THEN 'Legacy Voucher'
    WHEN ${VOUCHER_LEN_CONDITIONS.tbtBatch} THEN 'TBT Voucher'
    ELSE 'Autre'
  END`;
}
