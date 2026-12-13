import { refillArray } from "./live-refill";
import { DEFAULT_TELECOM_SPEC } from "./telecom-spec-default";
import type { TelecomSpec } from "./telecom-spec-schema";
import type { StatusMapping, StatusSemantic } from "./types";

export type ClassifiedStatusSemantic = Exclude<StatusSemantic, "other">;

export const SEMANTIC_TO_CATEGORY: Record<ClassifiedStatusSemantic, string> = {
  success: "SUCCESS",
  declined: "DECLINED",
  refund: "REFUND",
  instance: "INSTANCE",
  submitted: "SUBMITTED",
};

export const STATUS_PRESENTATION: Record<
  StatusSemantic,
  {
    label: string;
    color: string;
    badgeClass: string;
  }
> = {
  success: {
    label: "Réussie",
    color: "#10b981",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  },
  declined: {
    label: "Échec",
    color: "#ef4444",
    badgeClass:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30",
  },
  refund: {
    label: "Annulation",
    color: "#0ea5e9",
    badgeClass:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
  },
  instance: {
    label: "Instance",
    color: "#f97316",
    badgeClass:
      "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30",
  },
  submitted: {
    label: "Confirmé",
    color: "#3b82f6",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  },
  other: {
    label: "Autre",
    color: "#94a3b8",
    badgeClass: "bg-muted/30 text-muted-foreground border-border",
  },
};

export const SEMANTIC_STATUS_OPTIONS: Array<{
  value: StatusSemantic;
  label: string;
  badgeClass: string;
  color: string;
}> = (["success", "declined", "instance", "refund", "submitted", "other"] as StatusSemantic[]).map(
  (value) => ({
    value,
    ...STATUS_PRESENTATION[value],
  }),
);

/** Short hints for status-mapping UI (unknown codes, config panel). */
export const SEMANTIC_STATUS_HINTS: Record<StatusSemantic, string> = {
  success: "Transaction acceptée (PST, …)",
  declined: "Refusée ou erreur métier",
  refund: "Annulation / remboursement",
  instance: "En cours, hold ou doute",
  submitted: "Soumise, en attente de traitement",
  other: "Ne pas rattacher à la taxonomie",
};

/**
 * Authoritative status code taxonomy derived directly from the telecom specification.
 *
 * STATUS groups (rapport journalier) :
 *   HOLD     → part of INSTANCE: HLD TPP TTO PRF RHL RTO STO STP SRV SRV1 SRTO RHD RHD3 RHD4
 *   DOUBT    → part of INSTANCE: DBT DBA RDBT RDBA SDT SRDT
 *   SUCCESS  → PST PST1 PST2 PST7 PST8 PST9
 *   REFUND   → RFD RFD3 RFD4
 *   DECLINED → DCL DCT DCA DCR DCB RDCL RDCT RDCA RDCR SDL1 SDL2 SDL3 SDL4 SDL7 PDL PDL1
 *   SUBMITTED→ SBM
 *
 * Do NOT add extra codes here. Add fallback auto-detection in STATUS_AUTO_SEMANTIC_BY_CODE.
 */
function buildStatusTaxonomy(statuses: TelecomSpec["dailyReport"]["statuses"]) {
  const instance = [...statuses.hold, ...statuses.doubt];
  const codes: Record<ClassifiedStatusSemantic, string[]> = {
    success: [...statuses.success],
    declined: [...statuses.declined],
    refund: [...statuses.refund],
    instance,
    submitted: [...statuses.submitted],
  };
  // All spec codes map directly to their semantic — no extra codes here.
  // Non-spec fallbacks (REJ, CAN, RVS, PND, EXP, …) live in STATUS_AUTO_SEMANTIC_BY_CODE.
  const order: ClassifiedStatusSemantic[] = [
    "success",
    "declined",
    "refund",
    "instance",
    "submitted",
  ];
  const mappings: StatusMapping[] = order.flatMap((semantic) =>
    codes[semantic].map((rawCode) => {
      const presentation = STATUS_PRESENTATION[semantic];
      return {
        rawCode,
        label: presentation.label,
        semantic,
        color: presentation.color,
        badgeClass: presentation.badgeClass,
      };
    }),
  );
  return { hold: [...statuses.hold], doubt: [...statuses.doubt], instance, codes, mappings };
}

const initialTaxonomy = buildStatusTaxonomy(DEFAULT_TELECOM_SPEC.dailyReport.statuses);

export const REPORT_HOLD_STATUS_CODES: string[] = initialTaxonomy.hold;

export const REPORT_DOUBT_STATUS_CODES: string[] = initialTaxonomy.doubt;

export const REPORT_INSTANCE_STATUS_CODES: string[] = initialTaxonomy.instance;

export const SPEC_STATUS_CODES: Record<ClassifiedStatusSemantic, string[]> = initialTaxonomy.codes;

export const DEFAULT_STATUS_MAPPINGS: StatusMapping[] = initialTaxonomy.mappings;

export const STATUS_AUTO_SEMANTIC_BY_CODE: Record<string, StatusSemantic> = {
  PST: "success",
  PST1: "success",
  PST2: "success",
  PSB: "success",
  SUC: "success",
  OK: "success",
  SUCCESS: "success",
  POSTED: "success",
  SUCC: "success",
  PCN: "refund",
  PEC: "declined",
  PIN: "instance",
  PSU: "submitted",
  REJ: "declined",
  FAIL: "declined",
  FAILED: "declined",
  ERR: "declined",
  FLD: "declined",
  CAN: "declined",
  REJECT: "declined",
  PND: "instance",
  PENDING: "instance",
  WAIT: "instance",
  RVS: "refund",
  RVS_: "refund",
  REVERSED: "refund",
  REVERSAL: "refund",
  EXP: "instance",
  EXPIRED: "instance",
  TIMEOUT: "instance",
};

function sqlLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export function sqlStatusInList(codes: string[]): string {
  return codes.map(sqlLiteral).join(",");
}

export const RAW_TRANSACTION_STATUS_EXPR = "UPPER(TRIM(CAST(TRANSACTION_STATUS AS VARCHAR)))";

export function buildRawStatusFilter(codes: string[]): string {
  return `${RAW_TRANSACTION_STATUS_EXPR} IN (${sqlStatusInList(codes)})`;
}

/** Build a raw-status filter for an arbitrary column expression (e.g. mapped column). */
export function buildRawStatusFilterForColumn(columnExpr: string, codes: string[]): string {
  return `UPPER(TRIM(CAST(${columnExpr} AS VARCHAR))) IN (${sqlStatusInList(codes)})`;
}

// `let` bindings are live: importers always read the filters of the active spec.
export let SPEC_SUCCESS_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.success);
export let SPEC_REFUND_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.refund);
export let SPEC_INSTANCE_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.instance);
export let SPEC_DECLINED_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.declined);
export let SPEC_SUBMITTED_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.submitted);

/**
 * Recompiles the status taxonomy from the active spec in place, so queries,
 * mappings and filters follow the statuses declared in the spec file.
 */
export function applyStatusSpec(statuses: TelecomSpec["dailyReport"]["statuses"]): void {
  const next = buildStatusTaxonomy(statuses);
  refillArray(REPORT_HOLD_STATUS_CODES, next.hold);
  refillArray(REPORT_DOUBT_STATUS_CODES, next.doubt);
  refillArray(REPORT_INSTANCE_STATUS_CODES, next.instance);
  for (const semantic of Object.keys(SPEC_STATUS_CODES) as ClassifiedStatusSemantic[]) {
    refillArray(SPEC_STATUS_CODES[semantic], next.codes[semantic]);
  }
  refillArray(DEFAULT_STATUS_MAPPINGS, next.mappings);
  SPEC_SUCCESS_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.success);
  SPEC_REFUND_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.refund);
  SPEC_INSTANCE_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.instance);
  SPEC_DECLINED_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.declined);
  SPEC_SUBMITTED_FILTER = buildRawStatusFilter(SPEC_STATUS_CODES.submitted);
}

/** Business-facing Voucher For Payment status rules. Monetary operation rows
 * remain separate: a successful Brand 100 operation is a redemption cancellation. */
export function voucherPaymentStatusPredicates(
  success: string,
  refund: string,
  brand = "TRY_CAST(BRAND_D AS INT)",
) {
  const annulationGeneration = `(${brand} = 98 AND (${refund}))`;
  const annulationRedemption = `(${brand} = 100 AND (${success}))`;
  return {
    success: `(${brand} IN (98, 99) AND (${success}))`,
    generationSuccess: `(${brand} = 98 AND (${success}))`,
    redemptionSuccess: `(${brand} = 99 AND (${success}))`,
    annulationGeneration,
    annulationRedemption,
    annulation: `(${annulationGeneration} OR ${annulationRedemption})`,
  };
}

export const VOUCHER_PAYMENT_STATUS_LABELS = {
  success: "Réussie",
  annulationGeneration: "Annulation suite génération",
  annulationRedemption: "Annulation suite Redemption",
} as const;
