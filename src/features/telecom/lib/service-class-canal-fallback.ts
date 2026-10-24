import { CHANNEL_LABEL_BY_KEY } from "@/features/telecom/lib/channel-registry";
import type { ColumnMapping } from "@/features/telecom/types";

function sqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function serviceClassColumnExpr(m: ColumnMapping): string | null {
  const col = m.serviceCode?.trim();
  if (!col) return null;
  if (
    col.includes("(") ||
    col.toUpperCase().startsWith("CASE") ||
    col.toUpperCase().startsWith("COALESCE")
  ) {
    return col;
  }
  return `"${col.replaceAll('"', '""')}"`;
}

/** Coarse canal when PFE BRAND_D / layer / MSISDN rules miss but SERVICE_CLASS_NAME is known. */
export interface ServiceClassCanalRule {
  label: string;
  /** SQL boolean expression; may reference the `svc` placeholder (uppercased service class). */
  match: string;
}

export const SERVICE_CLASS_CANAL_RULES: readonly ServiceClassCanalRule[] = [
  {
    label: CHANNEL_LABEL_BY_KEY.voucher_for_payment,
    match: "svc LIKE 'VOUCHER_PAYMENT%' OR svc = 'VOUCHER_FOR_PAYMENT_SERVICE'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.credit_transfer,
    match: "svc LIKE 'CREDIT_TRANSFER%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.voucher_convergent,
    match: "svc LIKE 'CARTE_CONVERGENTE%' OR svc LIKE 'CARTE_CONVERGENT%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.bill_payment,
    match: "svc LIKE 'BILL_PAYMENT%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.voice_fixed_ttcash,
    match: "svc = 'FIXED_TTCASH' OR svc LIKE 'RECHARGE_FIXE_TTCASH%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.voice_mobile_ttcash,
    match: "svc = 'MOBILE_TTCASH' OR svc LIKE 'RECHARGE_MOBILE_TTCASH%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.data_evoucher,
    match: "svc = 'EVOUCHER_DATA' OR svc LIKE 'EVOUCHER_DATA%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.data_sabba,
    match:
      "svc = 'INTERNET_SADIA' OR svc = 'INTERNET_SABBA' OR svc LIKE 'INTERNET_SABBA%' OR svc LIKE 'SABBA_%' OR svc LIKE '%_SABBA%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.voice_fixed_voucher,
    match:
      "svc LIKE 'EVOUCHER_RECHARGE_REDEMPTION_F%' OR svc LIKE 'RECHARGE_FIXE_VOUCHER%' OR svc LIKE 'RECHARGE_FIXE_EVOUCHER%'",
  },
  {
    label: CHANNEL_LABEL_BY_KEY.voice_mobile_voucher,
    match:
      "svc LIKE 'EVOUCHER_RECHARGE_REDEMPTION_N%' OR svc LIKE 'EVOUCHER_RECHARGE_REDEMPTION_M%' OR svc LIKE 'RECHARGE_MOBILE_VOUCHER%' OR svc LIKE 'RECHARGE_MOBILE_EVOUCHER%'",
  },
];

function serviceClassUpperExpr(m: ColumnMapping): string | null {
  const svcCol = serviceClassColumnExpr(m);
  if (!svcCol) return null;
  return `UPPER(TRIM(CAST(${svcCol} AS VARCHAR)))`;
}

/** WHEN clauses appended after PFE channel predicates inside `canalCaseExpr`. */
export function serviceClassCanalFallbackWhenClauses(m: ColumnMapping): string {
  const svcExpr = serviceClassUpperExpr(m);
  if (!svcExpr) return "";

  return SERVICE_CLASS_CANAL_RULES.map(({ label, match }) => {
    const condition = match.replaceAll(/\bsvc\b/g, svcExpr);
    return `WHEN (${condition}) THEN ${sqlLiteral(label)}`;
  }).join("\n    ");
}
