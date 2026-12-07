/**
 * Telecom Daily Report Engine
 * Processes DailyTransactions CSV files with pipe-delimited format.
 * All processing done offline via DuckDB — zero network calls.
 *
 * Channel rules, statuses, columns, and voucher length criteria are derived
 * from the declarative Tunisie Télécom V4.4 spec (`telecom-spec.config.yaml` /
 * `DEFAULT_TELECOM_SPEC`) compiled via `telecom-spec-schema.ts`.
 */

import { runReadOnlyQuery } from "./host-port";
import { refillArray, refillRecord } from "./live-refill";
import { TELECOM_TABLE_BASE } from "./names";
import {
  RAW_TRANSACTION_STATUS_EXPR,
  REPORT_DOUBT_STATUS_CODES,
  REPORT_HOLD_STATUS_CODES,
  REPORT_INSTANCE_STATUS_CODES,
  SPEC_STATUS_CODES,
  sqlStatusInList,
  voucherPaymentStatusPredicates,
} from "./status-definitions";
import { DEFAULT_TELECOM_SPEC } from "./telecom-spec-default";
import {
  compileChannelDefs,
  compileVoucherFormatCondition,
  type TelecomSpec,
} from "./telecom-spec-schema";
// ─── Constants ────────────────────────────────────────────────────────────────

export const REPORT_TABLE = TELECOM_TABLE_BASE;

export const TRANSACTION_COLUMNS: string[] = [...DEFAULT_TELECOM_SPEC.dailyReport.columns];

// ─── Status mapping ───────────────────────────────────────────────────────────

export const STATUS_MAP = {
  HOLD: {
    label: "Instance",
    subStatuses: REPORT_HOLD_STATUS_CODES,
  },
  DOUBT: {
    label: "Instance",
    subStatuses: REPORT_DOUBT_STATUS_CODES,
  },
  SUCCESS: {
    label: "Réussie",
    subStatuses: SPEC_STATUS_CODES.success,
  },
  REFUND: {
    label: "Annulation",
    subStatuses: SPEC_STATUS_CODES.refund,
  },
  DECLINED: {
    label: "Échec",
    subStatuses: SPEC_STATUS_CODES.declined,
  },
  SUBMITTED: {
    label: "Confirmé",
    subStatuses: SPEC_STATUS_CODES.submitted,
  },
} as const;

const SUCCESS_STATUSES = STATUS_MAP.SUCCESS.subStatuses;
const INSTANCE_STATUSES = REPORT_INSTANCE_STATUS_CODES;
const REFUND_STATUSES = STATUS_MAP.REFUND.subStatuses;
const DECLINED_STATUSES = STATUS_MAP.DECLINED.subStatuses;

// ─── Channel definitions (compiled from declarative V4.4 spec) ────────────────

export interface ChannelDef {
  name: string;
  condition: string;
  isRevenue?: boolean;
}

export const NON_REVENUE_CHANNELS = new Set([
  "USSD 170",
  "Callcenter/XV",
  "Bonus DTone",
  "Bonus suite recharge DATA",
  "Bonus suite recharge",
  "Credit Transfer Bonus",
  "Credit_Elec_Personnel_TT",
]);

function revenueFlaggedChannels(): ChannelDef[] {
  return REVENUE_KPI_CHANNELS;
}

export function isRevenueChannel(channelName: string): boolean {
  const flagged = revenueFlaggedChannels().filter(
    (channel) => channel.name === channelName && channel.isRevenue !== undefined,
  );
  const first = flagged[0]?.isRevenue;
  if (first !== undefined && flagged.every((channel) => channel.isRevenue === first)) {
    return first;
  }
  return !NON_REVENUE_CHANNELS.has(channelName);
}

function withVoucherSubtype(channels: ChannelDef[], subtypeCond: string): ChannelDef[] {
  return channels.map((c) => ({
    name: c.name,
    condition: `(${c.condition}) AND (${subtypeCond})`,
    ...(c.isRevenue === undefined ? {} : { isRevenue: c.isRevenue }),
  }));
}

/** Merge channel rows that share a canal label into one OR condition. */
export function mergeChannelDefsByName(
  ...layers: readonly (readonly ChannelDef[])[]
): ChannelDef[] {
  const byName = new Map<string, ChannelDef[]>();
  for (const group of layers) {
    for (const ch of group) {
      byName.set(ch.name, [...(byName.get(ch.name) ?? []), ch]);
    }
  }
  return [...byName.entries()].map(([name, defs]) => ({
    name,
    condition:
      defs.length === 1 ? defs[0].condition : defs.map((d) => `(${d.condition})`).join(" OR "),
    isRevenue: !defs.every((d) => d.isRevenue === false),
  }));
}

export interface RevenueKpiSlice extends ChannelDef {
  family: string;
  isRevenue: boolean;
}

function revenueSlice(
  family: string,
  channels: readonly ChannelDef[],
  revenue?: boolean,
): RevenueKpiSlice[] {
  return channels.map((channel) => ({
    name: channel.name,
    condition: channel.condition,
    family,
    isRevenue: revenue ?? channel.isRevenue ?? !NON_REVENUE_CHANNELS.has(channel.name),
  }));
}

export interface ReportSection {
  id: string;
  title: string;
  subtitle?: string;
  channels: ChannelDef[];
}

/** Compiles every channel list of the report engine from one telecom spec. */
function compileEngine(spec: TelecomSpec) {
  const { billPayment, creditTransfer, voucherForPayment, voucherForRechargeManagement, recharge } =
    spec.categories;

  const BILL_PAYMENT_CHANNELS: ChannelDef[] = compileChannelDefs(billPayment.channels);

  const RECHARGE_VOICE_FIXED_TTCASH: ChannelDef[] = compileChannelDefs(recharge.voix.fixed.ttcash);

  const RECHARGE_VOICE_FIXED_VOUCHER: ChannelDef[] = compileChannelDefs(
    recharge.voix.fixed.voucher,
  );

  /**
   * Voucher format predicates compiled directly from each V4.4 category:
   * - payment:          voucherForPayment.voucherFormat (code 16, serial 14)
   * - evoucherOnDemand: voucherForRechargeManagement.evoucherOnDemand.voucherFormat (code 12, serial 15)
   * - legacy:           recharge.legacyVoucherFormat ((14/11) OR (13/8–12))
   * - code13Serial8to12: second rule of recharge.legacyVoucherFormat (code 13, serial 8–12)
   * - tbtBatch:         voucherForRechargeManagement.tbtConvergent.voucherFormat (code 15, serial 13)
   */
  const VOUCHER_LEN_CONDITIONS = {
    payment: compileVoucherFormatCondition(voucherForPayment.voucherFormat),
    evoucherOnDemand: compileVoucherFormatCondition(
      voucherForRechargeManagement.evoucherOnDemand.voucherFormat,
    ),
    legacy: compileVoucherFormatCondition(recharge.legacyVoucherFormat),
    code13Serial8to12: compileVoucherFormatCondition(
      recharge.legacyVoucherFormat.filter((rule) => rule.codeLength === 13),
    ),
    tbtBatch: compileVoucherFormatCondition(
      voucherForRechargeManagement.tbtConvergent.voucherFormat,
    ),
  } as const;

  /** Lignes Fixes — Par Evoucher On Demand (code 12, série 15) */
  const RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_FIXED_VOUCHER,
    VOUCHER_LEN_CONDITIONS.evoucherOnDemand,
  );

  /** Lignes Fixes — Par Legacy Voucher (code 14/série 11 ou code 13/série 8–12) */
  const RECHARGE_VOICE_FIXED_VOUCHER_LEGACY: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_FIXED_VOUCHER,
    VOUCHER_LEN_CONDITIONS.legacy,
  );

  /** Lignes Fixes — Par TBT Voucher Convergent (code 15, série 13) */
  const RECHARGE_VOICE_FIXED_VOUCHER_TBT: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_FIXED_VOUCHER,
    VOUCHER_LEN_CONDITIONS.tbtBatch,
  );

  /** Lignes Fixes — voucher code length 13 (serial 8–12), spec p.14 */
  const RECHARGE_VOICE_FIXED_VOUCHER_CODE13: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_FIXED_VOUCHER,
    VOUCHER_LEN_CONDITIONS.code13Serial8to12,
  );

  const RECHARGE_VOICE_MOBILE_TTCASH: ChannelDef[] = compileChannelDefs(
    recharge.voix.mobile.ttcash,
  );

  /**
   * Recharge Voix TTCASH — lignes fixes et mobiles (critères fusionnés pour requêtes agrégées).
   */
  const RECHARGE_SABBA_ALL_LINES: ChannelDef[] = mergeChannelDefsByName(
    RECHARGE_VOICE_FIXED_TTCASH,
    RECHARGE_VOICE_MOBILE_TTCASH,
  );

  const RECHARGE_VOICE_MOBILE_VOUCHER: ChannelDef[] = compileChannelDefs(
    recharge.voix.mobile.voucher,
  );

  /** Lignes Mobiles — Par Legacy Voucher (code 14/série 11 ou code 13/série 8–12) */
  const RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_MOBILE_VOUCHER,
    VOUCHER_LEN_CONDITIONS.legacy,
  );

  /** Lignes Mobiles — Par TBT Voucher Convergent (code 15, série 13) */
  const RECHARGE_VOICE_MOBILE_VOUCHER_TBT: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_MOBILE_VOUCHER,
    VOUCHER_LEN_CONDITIONS.tbtBatch,
  );

  const RECHARGE_VOICE_MOBILE_VOUCHER_CODE13: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_MOBILE_VOUCHER,
    VOUCHER_LEN_CONDITIONS.code13Serial8to12,
  );

  /** Lignes Mobiles — Par Evoucher On Demand (code 12, série 15) */
  const RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER: ChannelDef[] = withVoucherSubtype(
    RECHARGE_VOICE_MOBILE_VOUCHER,
    VOUCHER_LEN_CONDITIONS.evoucherOnDemand,
  );

  const RECHARGE_DATA_SABBA: ChannelDef[] = compileChannelDefs(recharge.data.internetSabba);

  const RECHARGE_DATA_EVOUCHER: ChannelDef[] = compileChannelDefs(recharge.data.evoucherData);

  /**
   * Voucher For Payment (catégorie produit) :
   * - Generation:               Brand_D = 98 AND TRANSACTION_STATUS = SUCCESS
   * - Refund after Generation:   Brand_D = 98 AND TRANSACTION_STATUS = REFUND
   * - Redemption:               Brand_D = 99 AND TRANSACTION_STATUS = SUCCESS
   * - Refund after Redemption:   Brand_D = 100 AND TRANSACTION_STATUS = SUCCESS
   */
  const VOUCHER_FOR_PAYMENT: ChannelDef[] = compileChannelDefs([
    voucherForPayment.generation,
    ...voucherForPayment.redemption,
  ]);

  const voucherPaymentOperations = voucherPaymentStatusPredicates(
    `${RAW_TRANSACTION_STATUS_EXPR} IN (${sqlStatusInList(SPEC_STATUS_CODES.success)})`,
    `${RAW_TRANSACTION_STATUS_EXPR} IN (${sqlStatusInList(SPEC_STATUS_CODES.refund)})`,
  );

  /** Montants Voucher For Payment par type et statut (Réussie / Annulation). */
  const VOUCHER_FOR_PAYMENT_TYPE_ROWS: ChannelDef[] = [
    {
      name: "Voucher For Payment Generation",
      condition: voucherPaymentOperations.generationSuccess,
    },
    {
      name: "Voucher For Payment refund after Generation",
      condition: voucherPaymentOperations.annulationGeneration,
    },
    {
      name: "Voucher For Payment Redemption",
      condition: voucherPaymentOperations.redemptionSuccess,
    },
    {
      name: "Voucher For Payment Refund after Redemption",
      condition: voucherPaymentOperations.annulationRedemption,
    },
  ];

  const CREDIT_TRANSFER: ChannelDef[] = compileChannelDefs(creditTransfer.services);

  const RECHARGE_VOUCHER_ALL_LINES: ChannelDef[] = mergeChannelDefsByName(
    RECHARGE_VOICE_FIXED_VOUCHER,
    RECHARGE_VOICE_MOBILE_VOUCHER,
  );

  const VFP_REDEMPTION_CHANNEL = VOUCHER_FOR_PAYMENT.filter(
    (channel) => channel.isRevenue === true,
  );

  /**
   * KPI Revenu — canaux pour montants sur transactions réussies uniquement.
   * Respects per-channel `isRevenue` from Spec V4.4 (excluding internal TT staff
   * `Credit_Elec_Personnel_TT` and `Credit Transfer Bonus` per §3.c).
   */
  const REVENUE_KPI_CHANNELS: ChannelDef[] = mergeChannelDefsByName(
    RECHARGE_SABBA_ALL_LINES,
    RECHARGE_VOUCHER_ALL_LINES,
    RECHARGE_DATA_SABBA,
    RECHARGE_DATA_EVOUCHER,
    BILL_PAYMENT_CHANNELS,
    CREDIT_TRANSFER,
    VFP_REDEMPTION_CHANNEL,
  );

  /** One row per source line, so a shared canal name is not booked entirely on the first family. */
  const REVENUE_KPI_SLICES: RevenueKpiSlice[] = [
    ...revenueSlice("Fixed by TTCASH", RECHARGE_VOICE_FIXED_TTCASH),
    ...revenueSlice("Mobile by TTCASH", RECHARGE_VOICE_MOBILE_TTCASH),
    ...revenueSlice("Fixed by Voucher", RECHARGE_VOICE_FIXED_VOUCHER),
    ...revenueSlice("Mobile by Voucher", RECHARGE_VOICE_MOBILE_VOUCHER),
    ...revenueSlice("Internet Sabba", RECHARGE_DATA_SABBA),
    ...revenueSlice("Data by Voucher", RECHARGE_DATA_EVOUCHER),
    ...revenueSlice(billPayment.label, BILL_PAYMENT_CHANNELS),
    ...revenueSlice(creditTransfer.label, CREDIT_TRANSFER),
    ...revenueSlice(voucherForPayment.label, VFP_REDEMPTION_CHANNEL),
  ];

  const EVOUCHER_ON_DEMAND_VOIX: ChannelDef[] = compileChannelDefs(
    voucherForRechargeManagement.evoucherOnDemand.voix,
  );

  const EVOUCHER_ON_DEMAND_DATA: ChannelDef[] = compileChannelDefs(
    voucherForRechargeManagement.evoucherOnDemand.data,
  );

  const EVOUCHER_ON_DEMAND_GENERATION: ChannelDef[] = [
    ...EVOUCHER_ON_DEMAND_VOIX,
    ...EVOUCHER_ON_DEMAND_DATA,
  ];

  const VOUCHER_CONVERGENT_CARTE_GENERATION: ChannelDef[] = compileChannelDefs([
    voucherForRechargeManagement.tbtConvergent.generation,
  ]);

  const VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY: ChannelDef[] = compileChannelDefs([
    voucherForRechargeManagement.tbtConvergent.activation,
  ]);

  const VOUCHER_CONVERGENT_CARTE_REFUND: ChannelDef[] = compileChannelDefs([
    voucherForRechargeManagement.tbtConvergent.refund,
  ]);

  const VOUCHER_CONVERGENT_CARTE_ACTIVATION: ChannelDef[] = [
    ...VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
    ...VOUCHER_CONVERGENT_CARTE_REFUND,
  ];

  const VOUCHER_CONVERGENT: ChannelDef[] = [
    ...EVOUCHER_ON_DEMAND_GENERATION,
    ...VOUCHER_CONVERGENT_CARTE_GENERATION,
    ...VOUCHER_CONVERGENT_CARTE_ACTIVATION,
  ];

  // ─── Report section definition ────────────────────────────────────────────────

  const REPORT_SECTIONS: ReportSection[] = [
    {
      id: "bill-payment",
      title: "I. Paiement des factures",
      channels: BILL_PAYMENT_CHANNELS,
    },
    {
      id: "voice-fixed-ttcash",
      title: "II. Recharge Voix — Lignes Fixes — TTCASH",
      channels: RECHARGE_VOICE_FIXED_TTCASH,
    },
    {
      id: "voice-fixed-voucher",
      title: "II. Recharge Voix — Lignes Fixes — Voucher",
      channels: RECHARGE_VOICE_FIXED_VOUCHER,
    },
    {
      id: "voice-mobile-ttcash",
      title: "II. Recharge Voix — Lignes Mobiles — TTCASH",
      channels: RECHARGE_VOICE_MOBILE_TTCASH,
    },
    {
      id: "voice-mobile-voucher",
      title: "II. Recharge Voix — Lignes Mobiles — Voucher",
      channels: RECHARGE_VOICE_MOBILE_VOUCHER,
    },
    {
      id: "data-sabba",
      title: "III. DATA — Internet Sabba (électronique)",
      channels: RECHARGE_DATA_SABBA,
    },
    {
      id: "data-evoucher",
      title: "III. DATA — Evoucher",
      channels: RECHARGE_DATA_EVOUCHER,
    },
    {
      id: "voucher-for-payment",
      title: `IV. ${voucherForPayment.label}`,
      channels: VOUCHER_FOR_PAYMENT,
    },
    {
      id: "credit-transfer",
      title: `V. ${creditTransfer.label}`,
      channels: CREDIT_TRANSFER,
    },
    {
      id: "evoucher-on-demand",
      title: `VI. ${voucherForRechargeManagement.label} — Evoucher on Demand — Génération`,
      channels: EVOUCHER_ON_DEMAND_GENERATION,
    },
    {
      id: "voucher-convergent-carte-generation",
      title: `VI. ${voucherForRechargeManagement.label} — Génération`,
      channels: VOUCHER_CONVERGENT_CARTE_GENERATION,
    },
    {
      id: "voucher-convergent-carte-activation",
      title: `VI. ${voucherForRechargeManagement.label} — Activation`,
      channels: VOUCHER_CONVERGENT_CARTE_ACTIVATION,
    },
  ];

  return {
    BILL_PAYMENT_CHANNELS,
    RECHARGE_VOICE_FIXED_TTCASH,
    RECHARGE_VOICE_FIXED_VOUCHER,
    VOUCHER_LEN_CONDITIONS,
    RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER,
    RECHARGE_VOICE_FIXED_VOUCHER_LEGACY,
    RECHARGE_VOICE_FIXED_VOUCHER_TBT,
    RECHARGE_VOICE_FIXED_VOUCHER_CODE13,
    RECHARGE_VOICE_MOBILE_TTCASH,
    RECHARGE_SABBA_ALL_LINES,
    RECHARGE_VOICE_MOBILE_VOUCHER,
    RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY,
    RECHARGE_VOICE_MOBILE_VOUCHER_TBT,
    RECHARGE_VOICE_MOBILE_VOUCHER_CODE13,
    RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER,
    RECHARGE_DATA_SABBA,
    RECHARGE_DATA_EVOUCHER,
    VOUCHER_FOR_PAYMENT,
    VOUCHER_FOR_PAYMENT_TYPE_ROWS,
    CREDIT_TRANSFER,
    RECHARGE_VOUCHER_ALL_LINES,
    REVENUE_KPI_CHANNELS,
    REVENUE_KPI_SLICES,
    EVOUCHER_ON_DEMAND_VOIX,
    EVOUCHER_ON_DEMAND_DATA,
    EVOUCHER_ON_DEMAND_GENERATION,
    VOUCHER_CONVERGENT_CARTE_GENERATION,
    VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
    VOUCHER_CONVERGENT_CARTE_REFUND,
    VOUCHER_CONVERGENT_CARTE_ACTIVATION,
    VOUCHER_CONVERGENT,
    REPORT_SECTIONS,
  };
}

const engine = compileEngine(DEFAULT_TELECOM_SPEC);

export const BILL_PAYMENT_CHANNELS = engine.BILL_PAYMENT_CHANNELS;
export const RECHARGE_VOICE_FIXED_TTCASH = engine.RECHARGE_VOICE_FIXED_TTCASH;
export const RECHARGE_VOICE_FIXED_VOUCHER = engine.RECHARGE_VOICE_FIXED_VOUCHER;
export const VOUCHER_LEN_CONDITIONS = engine.VOUCHER_LEN_CONDITIONS;
export const RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER = engine.RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER;
export const RECHARGE_VOICE_FIXED_VOUCHER_LEGACY = engine.RECHARGE_VOICE_FIXED_VOUCHER_LEGACY;
export const RECHARGE_VOICE_FIXED_VOUCHER_TBT = engine.RECHARGE_VOICE_FIXED_VOUCHER_TBT;
export const RECHARGE_VOICE_FIXED_VOUCHER_CODE13 = engine.RECHARGE_VOICE_FIXED_VOUCHER_CODE13;
export const RECHARGE_VOICE_MOBILE_TTCASH = engine.RECHARGE_VOICE_MOBILE_TTCASH;
export const RECHARGE_SABBA_ALL_LINES = engine.RECHARGE_SABBA_ALL_LINES;
export const RECHARGE_VOICE_MOBILE_VOUCHER = engine.RECHARGE_VOICE_MOBILE_VOUCHER;
export const RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY = engine.RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY;
export const RECHARGE_VOICE_MOBILE_VOUCHER_TBT = engine.RECHARGE_VOICE_MOBILE_VOUCHER_TBT;
export const RECHARGE_VOICE_MOBILE_VOUCHER_CODE13 = engine.RECHARGE_VOICE_MOBILE_VOUCHER_CODE13;
export const RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER = engine.RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER;
export const RECHARGE_DATA_SABBA = engine.RECHARGE_DATA_SABBA;
export const RECHARGE_DATA_EVOUCHER = engine.RECHARGE_DATA_EVOUCHER;
export const VOUCHER_FOR_PAYMENT = engine.VOUCHER_FOR_PAYMENT;
export const VOUCHER_FOR_PAYMENT_TYPE_ROWS = engine.VOUCHER_FOR_PAYMENT_TYPE_ROWS;
export const CREDIT_TRANSFER = engine.CREDIT_TRANSFER;
export const RECHARGE_VOUCHER_ALL_LINES = engine.RECHARGE_VOUCHER_ALL_LINES;
export const REVENUE_KPI_CHANNELS = engine.REVENUE_KPI_CHANNELS;
export const REVENUE_KPI_SLICES = engine.REVENUE_KPI_SLICES;
export const EVOUCHER_ON_DEMAND_VOIX = engine.EVOUCHER_ON_DEMAND_VOIX;
export const EVOUCHER_ON_DEMAND_DATA = engine.EVOUCHER_ON_DEMAND_DATA;
export const EVOUCHER_ON_DEMAND_GENERATION = engine.EVOUCHER_ON_DEMAND_GENERATION;
export const VOUCHER_CONVERGENT_CARTE_GENERATION = engine.VOUCHER_CONVERGENT_CARTE_GENERATION;
export const VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY =
  engine.VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY;
export const VOUCHER_CONVERGENT_CARTE_REFUND = engine.VOUCHER_CONVERGENT_CARTE_REFUND;
export const VOUCHER_CONVERGENT_CARTE_ACTIVATION = engine.VOUCHER_CONVERGENT_CARTE_ACTIVATION;
export const VOUCHER_CONVERGENT = engine.VOUCHER_CONVERGENT;
export const REPORT_SECTIONS = engine.REPORT_SECTIONS;

/**
 * Recompiles the engine from the active spec in place: every exported list keeps its
 * identity, so canal groups, hierarchy and report sections that hold it follow the spec.
 */
export function applyEngineSpec(spec: TelecomSpec): void {
  const next = compileEngine(spec);
  refillArray(TRANSACTION_COLUMNS, spec.dailyReport.columns);
  refillArray(BILL_PAYMENT_CHANNELS, next.BILL_PAYMENT_CHANNELS);
  refillArray(RECHARGE_VOICE_FIXED_TTCASH, next.RECHARGE_VOICE_FIXED_TTCASH);
  refillArray(RECHARGE_VOICE_FIXED_VOUCHER, next.RECHARGE_VOICE_FIXED_VOUCHER);
  refillRecord(VOUCHER_LEN_CONDITIONS, next.VOUCHER_LEN_CONDITIONS);
  refillArray(RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER, next.RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER);
  refillArray(RECHARGE_VOICE_FIXED_VOUCHER_LEGACY, next.RECHARGE_VOICE_FIXED_VOUCHER_LEGACY);
  refillArray(RECHARGE_VOICE_FIXED_VOUCHER_TBT, next.RECHARGE_VOICE_FIXED_VOUCHER_TBT);
  refillArray(RECHARGE_VOICE_FIXED_VOUCHER_CODE13, next.RECHARGE_VOICE_FIXED_VOUCHER_CODE13);
  refillArray(RECHARGE_VOICE_MOBILE_TTCASH, next.RECHARGE_VOICE_MOBILE_TTCASH);
  refillArray(RECHARGE_SABBA_ALL_LINES, next.RECHARGE_SABBA_ALL_LINES);
  refillArray(RECHARGE_VOICE_MOBILE_VOUCHER, next.RECHARGE_VOICE_MOBILE_VOUCHER);
  refillArray(RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY, next.RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY);
  refillArray(RECHARGE_VOICE_MOBILE_VOUCHER_TBT, next.RECHARGE_VOICE_MOBILE_VOUCHER_TBT);
  refillArray(RECHARGE_VOICE_MOBILE_VOUCHER_CODE13, next.RECHARGE_VOICE_MOBILE_VOUCHER_CODE13);
  refillArray(RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER, next.RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER);
  refillArray(RECHARGE_DATA_SABBA, next.RECHARGE_DATA_SABBA);
  refillArray(RECHARGE_DATA_EVOUCHER, next.RECHARGE_DATA_EVOUCHER);
  refillArray(VOUCHER_FOR_PAYMENT, next.VOUCHER_FOR_PAYMENT);
  refillArray(VOUCHER_FOR_PAYMENT_TYPE_ROWS, next.VOUCHER_FOR_PAYMENT_TYPE_ROWS);
  refillArray(CREDIT_TRANSFER, next.CREDIT_TRANSFER);
  refillArray(RECHARGE_VOUCHER_ALL_LINES, next.RECHARGE_VOUCHER_ALL_LINES);
  refillArray(REVENUE_KPI_CHANNELS, next.REVENUE_KPI_CHANNELS);
  refillArray(REVENUE_KPI_SLICES, next.REVENUE_KPI_SLICES);
  refillArray(EVOUCHER_ON_DEMAND_VOIX, next.EVOUCHER_ON_DEMAND_VOIX);
  refillArray(EVOUCHER_ON_DEMAND_DATA, next.EVOUCHER_ON_DEMAND_DATA);
  refillArray(EVOUCHER_ON_DEMAND_GENERATION, next.EVOUCHER_ON_DEMAND_GENERATION);
  refillArray(VOUCHER_CONVERGENT_CARTE_GENERATION, next.VOUCHER_CONVERGENT_CARTE_GENERATION);
  refillArray(
    VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
    next.VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
  );
  refillArray(VOUCHER_CONVERGENT_CARTE_REFUND, next.VOUCHER_CONVERGENT_CARTE_REFUND);
  refillArray(VOUCHER_CONVERGENT_CARTE_ACTIVATION, next.VOUCHER_CONVERGENT_CARTE_ACTIVATION);
  refillArray(VOUCHER_CONVERGENT, next.VOUCHER_CONVERGENT);
  refillArray(REPORT_SECTIONS, next.REPORT_SECTIONS);
}

// ─── Query builders ───────────────────────────────────────────────────────────

const statusFilter = (codes: string[]) => `TRIM(TRANSACTION_STATUS) IN (${sqlStatusInList(codes)})`;

export interface StatusSummary {
  reussie: number;
  annulation: number;
  instance: number;
  echec: number;
  total: number;
}

export async function getStatusSummary(): Promise<StatusSummary> {
  const [success, refund, instance, declined, total] = await Promise.all([
    runReadOnlyQuery(
      `SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${statusFilter(SUCCESS_STATUSES)}`,
    ),
    runReadOnlyQuery(
      `SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${statusFilter(REFUND_STATUSES)}`,
    ),
    runReadOnlyQuery(
      `SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${statusFilter(INSTANCE_STATUSES)}`,
    ),
    runReadOnlyQuery(
      `SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${statusFilter(DECLINED_STATUSES)}`,
    ),
    runReadOnlyQuery(`SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}"`),
  ]);
  return {
    reussie: Number(success[0]?.cnt ?? 0),
    annulation: Number(refund[0]?.cnt ?? 0),
    instance: Number(instance[0]?.cnt ?? 0),
    echec: Number(declined[0]?.cnt ?? 0),
    total: Number(total[0]?.cnt ?? 0),
  };
}

export interface ChannelResult {
  canal: string;
  nombre: number;
  montant: number;
}

function quoteSqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function buildDateFilter(dateFrom?: string, dateTo?: string): string {
  if (!dateFrom && !dateTo) return "";
  const dateExpr = `TRY_STRPTIME(SPLIT_PART(CAST(TRANSACTION_DATE AS VARCHAR),' ',1),'%d/%m/%Y')`;
  if (dateFrom && dateTo) {
    return ` AND ${dateExpr} BETWEEN STRPTIME(${quoteSqlLiteral(dateFrom)},'%Y-%m-%d') AND STRPTIME(${quoteSqlLiteral(dateTo)},'%Y-%m-%d')`;
  }
  if (dateFrom) return ` AND ${dateExpr} >= STRPTIME(${quoteSqlLiteral(dateFrom)},'%Y-%m-%d')`;
  return ` AND ${dateExpr} <= STRPTIME(${quoteSqlLiteral(dateTo ?? "")},'%Y-%m-%d')`;
}

export async function getChannelStats(
  channels: ChannelDef[],
  dateFrom?: string,
  dateTo?: string,
): Promise<{
  rows: ChannelResult[];
  totals: { nombre: number; montant: number };
}> {
  const df = buildDateFilter(dateFrom, dateTo);
  const results: ChannelResult[] = [];
  let totalNombre = 0;
  let totalMontant = 0;

  for (const ch of channels) {
    const sql = `
      SELECT
        COUNT(*) as nombre,
        COALESCE(SUM(TRY_CAST(ORIGINAL_AMOUNT AS DOUBLE)), 0) as montant
      FROM "${REPORT_TABLE}"
      WHERE ${statusFilter(SUCCESS_STATUSES)}
        AND (${ch.condition})${df}
    `;
    const rows = await runReadOnlyQuery(sql);
    const nombre = Number(rows[0]?.nombre ?? 0);
    const montant = Number(rows[0]?.montant ?? 0);
    results.push({ canal: ch.name, nombre, montant });
    totalNombre += nombre;
    totalMontant += montant;
  }

  return {
    rows: results,
    totals: { nombre: totalNombre, montant: totalMontant },
  };
}

export async function getTopTransactionsByAmount(limit = 20): Promise<Record<string, unknown>[]> {
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 20;
  return runReadOnlyQuery(`
    SELECT TRANSACTION_ID, TRANSACTION_DATE, ORIGINAL_AMOUNT, ACCOUNT_NAME, CUSTOMER_NAME, TRANSACTION_STATUS, BRAND_NAME, CHANNEL
    FROM "${REPORT_TABLE}"
    WHERE ${statusFilter(SUCCESS_STATUSES)}
    ORDER BY TRY_CAST(ORIGINAL_AMOUNT AS DOUBLE) DESC
    LIMIT ${safeLimit}
  `);
}

export async function getHourlyDistribution(): Promise<
  { hour: number; count: number; amount: number }[]
> {
  const rows = await runReadOnlyQuery(`
    SELECT
      EXTRACT(HOUR FROM TRY_CAST(TRANSACTION_DATE AS TIMESTAMP)) as hour,
      COUNT(*) as count,
      COALESCE(SUM(TRY_CAST(ORIGINAL_AMOUNT AS DOUBLE)), 0) as amount
    FROM "${REPORT_TABLE}"
    WHERE ${statusFilter(SUCCESS_STATUSES)}
    GROUP BY 1
    ORDER BY 1
  `);
  return rows.map((r) => ({
    hour: Number(r.hour ?? 0),
    count: Number(r.count ?? 0),
    amount: Number(r.amount ?? 0),
  }));
}
