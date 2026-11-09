/**
 * Telecom Daily Report Engine
 * Processes DailyTransactions CSV files with pipe-delimited format.
 * All processing done offline via DuckDB WASM — zero network calls.
 *
 * NOTE: Status codes are centralized in @/features/telecom/lib/status-definitions
 * All status-related constants are imported from there.
 */

import { TELECOM_TABLE_BASE } from "@/features/telecom/lib/names";
import {
  RAW_TRANSACTION_STATUS_EXPR,
  REPORT_DOUBT_STATUS_CODES,
  REPORT_HOLD_STATUS_CODES,
  REPORT_INSTANCE_STATUS_CODES,
  SPEC_STATUS_CODES,
  sqlStatusInList,
  voucherPaymentStatusPredicates,
} from "@/features/telecom/lib/status-definitions";

import { runReadOnlyQuery } from "@/platform/duckdb/duckdb";
import { registerLocalDatasetFile } from "@/platform/duckdb/duckdb-fs";
import { localDataPath, writeLocalFile } from "@/platform/electron/electron-fs";
// ─── Constants ────────────────────────────────────────────────────────────────

export const REPORT_TABLE = TELECOM_TABLE_BASE;

export const TRANSACTION_COLUMNS = [
  "ACCOUNT_ID",
  "ACCOUNT_NAME",
  "ACCOUNT_MSISDN",
  "ACCOUNT_GROUP_ID",
  "ACCOUNT_LAYER_ID",
  "CUSTOMER_MSISDN",
  "CUSTOMER_NAME",
  "CUSTOMER_GROUP_NAME",
  "BRAND_D",
  "BRAND_NAME",
  "BRAND_CATEGORY_ID",
  "BRAND_CATEGORY_NAME",
  "SERVICE_CLASS_ID",
  "SERVICE_CLASS_NAME",
  "TRANSACTION_ID",
  "TRANSACTION_DATE",
  "ORIGINAL_AMOUNT",
  "SOURCE_FEE_1_AMOUNT",
  "SOURCE_FEE_2_AMOUNT",
  "SOURCE_FEE_3_AMOUNT",
  "SOURCE_TAX_AMOUNT",
  "NET_DEBIT_AMOUNT_SOURCE",
  "DEST_COMM1_AMOUNT",
  "DEST_COMM2_AMOUNT",
  "DEST_COMM3_AMOUNT",
  "NET_CREDIT_AMOUNT",
  "REQUEST_ID",
  "EXTERNAL_REFERENCE",
  "REMARK",
  "TRANSACTION_STATUS",
  "REQUESTER_ID",
  "APPROVER_ID",
  "REQUEST_DATE",
  "APPROVE_DATE",
  "CHANNEL",
  "BALANCE_BEFORE",
  "BALANCE_AFTER",
  "REFERENCE_ID",
  "CONFIRMATION_ID",
  "SALES_PERSON",
  "ACCOUNT_NUMBER",
  "GENERATION_TRANSACTION_ID",
  "GENERATION_ACCOUNT_NAME",
  "GENERATION_ACCOUNT_MOBILE_NUMBER",
  "VOUCHER_CODE",
  "SERIAL_NUMBER",
  "EXTRA_INFO1",
  "EXTRA_INFO2",
  "EXTRA_INFO3",
  "EXTRA_INFO4",
  "EXTRA_INFO5",
] as const;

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

// ─── Channel definitions ──────────────────────────────────────────────────────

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

export const BILL_PAYMENT_CHANNELS: ChannelDef[] = [
  {
    name: "IZIPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 39 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21619444555'",
  },
  {
    name: "SMT",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 39 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21619777888'",
  },
  {
    name: "ENDATAO",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 39 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692507919'",
  },
  {
    name: "ATB",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 35 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 14 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 152",
  },
  {
    name: "KASHY",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 39 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '2160000111222'",
  },
];

export const RECHARGE_VOICE_FIXED_TTCASH: ChannelDef[] = [
  {
    name: "Espaces TT",
    condition: "TRY_CAST(BRAND_D AS INT) = 61 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 12",
    isRevenue: true,
  },
  {
    name: "USSD 136",
    condition: "TRY_CAST(BRAND_D AS INT) = 61 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 9",
    isRevenue: true,
  },
  {
    name: "USSD 170",
    condition: "TRY_CAST(BRAND_D AS INT) = 61 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 6",
    isRevenue: false,
  },
  {
    name: "ATB",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 9 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 14 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 152",
    isRevenue: true,
  },
  {
    name: "SMT",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21619111222'",
    isRevenue: true,
  },
  {
    name: "IZIPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21699270724'",
    isRevenue: true,
  },
  {
    name: "ENDATAO",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692509273'",
    isRevenue: true,
  },
  {
    name: "RUNPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 147) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21693033354'",
    isRevenue: true,
  },
  {
    name: "EDC",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21698276912'",
    isRevenue: true,
  },
  {
    name: "PAYPOS",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692836704'",
    isRevenue: true,
  },
  {
    name: "POSTE MOBIDINAR",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885417'",
    isRevenue: true,
  },
  { name: "MyTT", condition: "TRY_CAST(BRAND_D AS INT) = 118", isRevenue: true },
  { name: "PORTAILTT", condition: "TRY_CAST(BRAND_D AS INT) = 132", isRevenue: true },
  { name: "PO9", condition: "TRY_CAST(BRAND_D AS INT) = 149", isRevenue: true },
  { name: "Eshop", condition: "TRY_CAST(BRAND_D AS INT) = 156", isRevenue: true },
  {
    name: "Callcenter/XV",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 38 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885461'",
    isRevenue: false,
  },
  {
    name: "TARAJI MOBILE",
    condition: "TRY_CAST(BRAND_D AS INT) = 61 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 17",
    isRevenue: true,
  },
  {
    name: "TOPNET",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 5 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 696",
    isRevenue: true,
  },
];

export const RECHARGE_VOICE_FIXED_VOUCHER: ChannelDef[] = [
  {
    name: "USSD 123",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 108 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '2160123456789'",
    isRevenue: true,
  },
  { name: "MyTT", condition: "TRY_CAST(BRAND_D AS INT) = 122", isRevenue: true },
  { name: "PortailTT", condition: "TRY_CAST(BRAND_D AS INT) = 136", isRevenue: true },
  { name: "CallCenter/XV", condition: "TRY_CAST(BRAND_D AS INT) = 162", isRevenue: true },
  { name: "PO9", condition: "TRY_CAST(BRAND_D AS INT) = 153", isRevenue: true },
];

/**
 * Voucher length criteria (VOUCHER_CODE / SERIAL_NUMBER) for recharge voucher subtypes:
 * - Evoucher de Paiement:             LENGTH(VOUCHER_CODE) = 16 AND LENGTH(SERIAL_NUMBER) = 14
 * - Evoucher For Recharge on demand:  LENGTH(VOUCHER_CODE) = 12 AND LENGTH(SERIAL_NUMBER) = 15
 * - Legacy Voucher Mobile or Fixed:   LENGTH(VOUCHER_CODE) = 14 AND LENGTH(SERIAL_NUMBER) = 11
 * - Code length 13 + serial 8–12 (spec p.14)
 * - TBT Voucher Convergent Par Batch: code 15, serial 13
 */
export const VOUCHER_LEN_CONDITIONS = {
  payment:
    "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 16 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 14",
  evoucherOnDemand:
    "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 12 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 15",
  legacy:
    "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 14 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 11",
  code13Serial8to12:
    "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 13 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) IN (8, 9, 10, 11, 12)",
  tbtBatch:
    "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 15 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 13",
} as const;

function withVoucherSubtype(channels: ChannelDef[], subtypeCond: string): ChannelDef[] {
  return channels.map((c) => ({
    name: c.name,
    condition: `(${c.condition}) AND (${subtypeCond})`,
    ...(c.isRevenue === undefined ? {} : { isRevenue: c.isRevenue }),
  }));
}

/** (1.1.1.2.1) Lignes Fixes — Par Evoucher On Demand (Longueur code: 12, série: 15) */
export const RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_FIXED_VOUCHER,
  VOUCHER_LEN_CONDITIONS.evoucherOnDemand,
);

/** (1.1.1.2.2) Lignes Fixes — Par Legacy Voucher (Longueur code: 14, série: 11) */
export const RECHARGE_VOICE_FIXED_VOUCHER_LEGACY: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_FIXED_VOUCHER,
  VOUCHER_LEN_CONDITIONS.legacy,
);

/** (1.1.1.2.3) Lignes Fixes — Par TBT Voucher Convergent (code 15, série 13) */
export const RECHARGE_VOICE_FIXED_VOUCHER_TBT: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_FIXED_VOUCHER,
  VOUCHER_LEN_CONDITIONS.tbtBatch,
);

/** Lignes Fixes — voucher code length 13 (serial 8–12), spec p.14 */
export const RECHARGE_VOICE_FIXED_VOUCHER_CODE13: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_FIXED_VOUCHER,
  VOUCHER_LEN_CONDITIONS.code13Serial8to12,
);

export const RECHARGE_VOICE_MOBILE_TTCASH: ChannelDef[] = [
  {
    name: "Espaces TT",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 12",
    isRevenue: true,
  },
  {
    name: "USSD 136",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 9",
    isRevenue: true,
  },
  {
    name: "USSD 170",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 6",
    isRevenue: false,
  },
  {
    name: "ATB",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (8, 31) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 14 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 152",
    isRevenue: true,
  },
  {
    name: "SMT",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21619111222'",
    isRevenue: true,
  },
  {
    name: "IZIPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21699270724'",
    isRevenue: true,
  },
  {
    name: "ENDATAO",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692509273'",
    isRevenue: true,
  },
  {
    name: "RUNPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59, 146) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21693033354'",
    isRevenue: true,
  },
  {
    name: "EDC",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21698276912'",
    isRevenue: true,
  },
  {
    name: "PAYPOS",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692836704'",
    isRevenue: true,
  },
  {
    name: "POSTE MOBIDINAR",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885417'",
    isRevenue: true,
  },
  { name: "MyTT", condition: "TRY_CAST(BRAND_D AS INT) = 117", isRevenue: true },
  { name: "PORTAILTT", condition: "TRY_CAST(BRAND_D AS INT) = 131", isRevenue: true },
  { name: "PO9", condition: "TRY_CAST(BRAND_D AS INT) = 148", isRevenue: true },
  { name: "Eshop", condition: "TRY_CAST(BRAND_D AS INT) = 155", isRevenue: true },
  {
    name: "Callcenter/XV",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (7, 37) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885461'",
    isRevenue: false,
  },
  {
    name: "DTOne",
    condition: "TRY_CAST(BRAND_D AS INT) IN (42, 43, 44, 45, 46, 47)",
    isRevenue: true,
  },
  {
    name: "Bonus DTone",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (48, 51) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885410'",
    isRevenue: false,
  },
  {
    name: "Bonus suite recharge DATA",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 96 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885467'",
    isRevenue: false,
  },
  {
    name: "TARAJI MOBILE",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 17",
    isRevenue: true,
  },
  {
    name: "TOPNET",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 5 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 696",
    isRevenue: true,
  },
];

/**
 * Recharge Voix TTCASH — lignes fixes et mobiles (critères fusionnés pour requêtes agrégées).
 * Type Recharge (Revenu / Non Revenu) porté sur chaque canal.
 */
export const RECHARGE_SABBA_ALL_LINES: ChannelDef[] = [
  {
    name: "Espaces TT",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 12",
    isRevenue: true,
  },
  {
    name: "USSD 136",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 9",
    isRevenue: true,
  },
  {
    name: "USSD 170",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 6",
    isRevenue: false,
  },
  {
    name: "ATB",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (9, 8, 31) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 14 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 152",
    isRevenue: true,
  },
  {
    name: "SMT",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21619111222'",
    isRevenue: true,
  },
  {
    name: "IZIPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21699270724'",
    isRevenue: true,
  },
  {
    name: "ENDATAO",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692509273'",
    isRevenue: true,
  },
  {
    name: "RUNPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 147, 56, 57, 58, 59, 146) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21693033354'",
    isRevenue: true,
  },
  {
    name: "EDC",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21698276912'",
    isRevenue: true,
  },
  {
    name: "PAYPOS",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692836704'",
    isRevenue: true,
  },
  {
    name: "POSTE MOBIDINAR",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885417'",
    isRevenue: true,
  },
  {
    name: "MyTT",
    condition: "TRY_CAST(BRAND_D AS INT) IN (118, 117)",
    isRevenue: true,
  },
  {
    name: "PORTAILTT",
    condition: "TRY_CAST(BRAND_D AS INT) IN (132, 131)",
    isRevenue: true,
  },
  {
    name: "PO9",
    condition: "TRY_CAST(BRAND_D AS INT) IN (149, 148)",
    isRevenue: true,
  },
  {
    name: "Eshop",
    condition: "TRY_CAST(BRAND_D AS INT) IN (156, 155)",
    isRevenue: true,
  },
  {
    name: "Callcenter/XV",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (38, 7, 37) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885461'",
    isRevenue: false,
  },
  {
    name: "DTOne",
    condition: "TRY_CAST(BRAND_D AS INT) IN (42, 43, 44, 45, 46, 47)",
    isRevenue: true,
  },
  {
    name: "Bonus DTone",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (48, 51) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885410'",
    isRevenue: false,
  },
  {
    name: "Bonus suite recharge DATA",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 96 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692885467'",
    isRevenue: false,
  },
  {
    name: "TARAJI MOBILE",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 17",
    isRevenue: true,
  },
  {
    name: "TOPNET",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (61, 56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 5 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 696",
    isRevenue: true,
  },
];

export const RECHARGE_VOICE_MOBILE_VOUCHER: ChannelDef[] = [
  {
    name: "USSD 123",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 109 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '2160123456789'",
    isRevenue: true,
  },
  { name: "MyTT", condition: "TRY_CAST(BRAND_D AS INT) = 121", isRevenue: true },
  { name: "PortailTT", condition: "TRY_CAST(BRAND_D AS INT) = 135", isRevenue: true },
  { name: "CallCenter/XV", condition: "TRY_CAST(BRAND_D AS INT) = 161", isRevenue: true },
  { name: "PO9", condition: "TRY_CAST(BRAND_D AS INT) = 152", isRevenue: true },
];

/** (1.1.2.2) Lignes Mobiles — Par Legacy Voucher (Longueur code: 14, série: 11) */
export const RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_MOBILE_VOUCHER,
  VOUCHER_LEN_CONDITIONS.legacy,
);

/** (1.1.2.3) Lignes Mobiles — Par TBT Voucher Convergent (code 15, série 13) */
export const RECHARGE_VOICE_MOBILE_VOUCHER_TBT: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_MOBILE_VOUCHER,
  VOUCHER_LEN_CONDITIONS.tbtBatch,
);

export const RECHARGE_VOICE_MOBILE_VOUCHER_CODE13: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_MOBILE_VOUCHER,
  VOUCHER_LEN_CONDITIONS.code13Serial8to12,
);

/** Lignes Mobiles — Par Evoucher On Demand (Longueur code: 12, série: 15) */
export const RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER: ChannelDef[] = withVoucherSubtype(
  RECHARGE_VOICE_MOBILE_VOUCHER,
  VOUCHER_LEN_CONDITIONS.evoucherOnDemand,
);

export const RECHARGE_DATA_SABBA: ChannelDef[] = [
  {
    name: "USSD 236",
    condition: "TRY_CAST(BRAND_D AS INT) = 95 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 9",
    isRevenue: true,
  },
  {
    name: "USSD 170",
    condition: "TRY_CAST(BRAND_D AS INT) = 95 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 6",
    isRevenue: false,
  },
  {
    name: "ESPACES TT",
    condition: "TRY_CAST(BRAND_D AS INT) = 95 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 12",
    isRevenue: true,
  },
  { name: "PORTAIL TT", condition: "TRY_CAST(BRAND_D AS INT) = 137", isRevenue: true },
  { name: "MYTT", condition: "TRY_CAST(BRAND_D AS INT) = 123", isRevenue: true },
  {
    name: "RUNPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21693033354'",
    isRevenue: true,
  },
  {
    name: "PAYSPOS",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692836704'",
    isRevenue: true,
  },
  {
    name: "EDC",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21698276912'",
    isRevenue: true,
  },
  {
    name: "ENDATAO",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692509273'",
    isRevenue: true,
  },
  {
    name: "IZIPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21699270724'",
    isRevenue: true,
  },
  {
    name: "TOPNET",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 5 AND TRY_CAST(ACCOUNT_GROUP_ID AS INT) = 696",
    isRevenue: true,
  },
  {
    name: "TARAJI MOBILE",
    condition:
      "TRY_CAST(BRAND_D AS INT) = 95 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21690082810'",
    isRevenue: true,
  },
];

export const RECHARGE_DATA_EVOUCHER: ChannelDef[] = [
  { name: "USSD 227", condition: "TRY_CAST(BRAND_D AS INT) = 158", isRevenue: true },
];

/**
 * Voucher For Payment (catégorie produit) :
 * - Generation:               Brand_D = 98 AND TRANSACTION_STATUS = SUCCESS
 * - Refund after Generation:   Brand_D = 98 AND TRANSACTION_STATUS = REFUND
 * - Redemption:               Brand_D = 99 AND TRANSACTION_STATUS = SUCCESS
 * - Refund after Redemption:   Brand_D = 100 AND TRANSACTION_STATUS = SUCCESS
 */
export const VOUCHER_FOR_PAYMENT: ChannelDef[] = [
  {
    name: "Voucher For Payment GENERATION",
    condition: "TRY_CAST(BRAND_D AS INT) = 98",
  },
  {
    name: "Voucher For Payment REDEMPTION",
    condition: "TRY_CAST(BRAND_D AS INT) = 99",
  },
  {
    name: "REFUND OF VOUCHER REDEEMED",
    condition: "TRY_CAST(BRAND_D AS INT) = 100",
  },
];

const voucherPaymentOperations = voucherPaymentStatusPredicates(
  `${RAW_TRANSACTION_STATUS_EXPR} IN (${sqlStatusInList(SPEC_STATUS_CODES.success)})`,
  `${RAW_TRANSACTION_STATUS_EXPR} IN (${sqlStatusInList(SPEC_STATUS_CODES.refund)})`,
);

/** Montants Voucher For Payment par type et statut (Réussie / Annulation). */
export const VOUCHER_FOR_PAYMENT_TYPE_ROWS: ChannelDef[] = [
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

export const CREDIT_TRANSFER: ChannelDef[] = [
  { name: "Credit Transfer", condition: "TRY_CAST(BRAND_D AS INT) = 88" },
  { name: "Credit Transfer Bonus", condition: "TRY_CAST(BRAND_D AS INT) = 89" },
  {
    name: "CreditTransfer_CashOut",
    condition: "TRY_CAST(BRAND_D AS INT) = 111",
  },
  {
    name: "Credit_Elec_Personnel_TT",
    condition: "TRY_CAST(BRAND_D AS INT) = 159",
  },
];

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

export const RECHARGE_VOUCHER_ALL_LINES: ChannelDef[] = mergeChannelDefsByName(
  RECHARGE_VOICE_FIXED_VOUCHER,
  RECHARGE_VOICE_MOBILE_VOUCHER,
);

/**
 * KPI Revenu — canaux pour montants sur transactions réussies uniquement.
 * Bill Payment, Credit Transfer et Voucher For Payment (Rédemption) : revenu intégral ;
 * Recharge : colonne Type Recharge (Revenu / Non Revenu).
 */
export const REVENUE_KPI_CHANNELS: ChannelDef[] = mergeChannelDefsByName(
  RECHARGE_SABBA_ALL_LINES,
  RECHARGE_VOUCHER_ALL_LINES,
  RECHARGE_DATA_SABBA,
  RECHARGE_DATA_EVOUCHER,
  BILL_PAYMENT_CHANNELS.map((c) => ({ ...c, isRevenue: true })),
  CREDIT_TRANSFER.map((c) => ({ ...c, isRevenue: true })),
  [
    {
      name: "Voucher For Payment REDEMPTION",
      condition: "TRY_CAST(BRAND_D AS INT) = 99",
      isRevenue: true,
    },
  ],
);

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

/** One row per source line, so a shared canal name is not booked entirely on the first family. */
export const REVENUE_KPI_SLICES: RevenueKpiSlice[] = [
  ...revenueSlice("Fixed by TTCASH", RECHARGE_VOICE_FIXED_TTCASH),
  ...revenueSlice("Mobile by TTCASH", RECHARGE_VOICE_MOBILE_TTCASH),
  ...revenueSlice("Fixed by Voucher", RECHARGE_VOICE_FIXED_VOUCHER),
  ...revenueSlice("Mobile by Voucher", RECHARGE_VOICE_MOBILE_VOUCHER),
  ...revenueSlice("Internet Sabba", RECHARGE_DATA_SABBA),
  ...revenueSlice("Data by Voucher", RECHARGE_DATA_EVOUCHER),
  ...revenueSlice("Bill Payment", BILL_PAYMENT_CHANNELS, true),
  ...revenueSlice("Credit Transfer", CREDIT_TRANSFER, true),
  ...revenueSlice("Voucher For Payment", [
    {
      name: "Voucher For Payment REDEMPTION",
      condition: "TRY_CAST(BRAND_D AS INT) = 99",
      isRevenue: true,
    },
  ]),
];

export const EVOUCHER_ON_DEMAND_VOIX: ChannelDef[] = [
  {
    name: "MyTT",
    condition: "TRY_CAST(BRAND_D AS INT) IN (119, 120)",
  },
  {
    name: "PortailTT",
    condition: "TRY_CAST(BRAND_D AS INT) IN (133, 134)",
  },
  {
    name: "PO9",
    condition: "TRY_CAST(BRAND_D AS INT) IN (150, 151)",
  },
  {
    name: "AZIZA",
    condition: "TRY_CAST(BRAND_D AS INT) = 160",
  },
  {
    name: "RUNPAY",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (107, 115) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21693033354'",
  },
  {
    name: "EDC",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (107, 115) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21698276912'",
  },
  {
    name: "PAYPOS",
    condition:
      "TRY_CAST(BRAND_D AS INT) IN (107, 115) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21692836704'",
  },
  {
    name: "USSD 170",
    condition: "TRY_CAST(BRAND_D AS INT) IN (107, 115) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 6",
  },
];

export const EVOUCHER_ON_DEMAND_DATA: ChannelDef[] = [
  {
    name: "AZIZA",
    condition: "TRY_CAST(BRAND_D AS INT) = 157",
  },
];

export const EVOUCHER_ON_DEMAND_GENERATION: ChannelDef[] = [
  ...EVOUCHER_ON_DEMAND_VOIX,
  ...EVOUCHER_ON_DEMAND_DATA,
];

export const VOUCHER_CONVERGENT_CARTE_GENERATION: ChannelDef[] = [
  {
    name: "TBT_Carte_Convergante_Batch_Generation",
    condition: "TRY_CAST(BRAND_D AS INT) = 166",
  },
];

export const VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY: ChannelDef[] = [
  {
    name: "Activation des cartes de recharge convergente",
    condition: "TRY_CAST(BRAND_D AS INT) = 163",
  },
];

export const VOUCHER_CONVERGENT_CARTE_REFUND: ChannelDef[] = [
  {
    name: "Annulation de l'activation des cartes de recharge",
    condition: "TRY_CAST(BRAND_D AS INT) = 167",
  },
];

export const VOUCHER_CONVERGENT_CARTE_ACTIVATION: ChannelDef[] = [
  ...VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
  ...VOUCHER_CONVERGENT_CARTE_REFUND,
];

export const VOUCHER_CONVERGENT: ChannelDef[] = [
  ...EVOUCHER_ON_DEMAND_GENERATION,
  ...VOUCHER_CONVERGENT_CARTE_GENERATION,
  ...VOUCHER_CONVERGENT_CARTE_ACTIVATION,
];

// ─── Report section definition ────────────────────────────────────────────────

export interface ReportSection {
  id: string;
  title: string;
  subtitle?: string;
  channels: ChannelDef[];
}

export const REPORT_SECTIONS: ReportSection[] = [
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
    title: "IV. Voucher For Payment",
    channels: VOUCHER_FOR_PAYMENT,
  },
  {
    id: "credit-transfer",
    title: "V. Credit Transfer",
    channels: CREDIT_TRANSFER,
  },
  {
    id: "evoucher-on-demand",
    title: "VI. Voucher Convergent Management — Evoucher on Demand — Génération",
    channels: EVOUCHER_ON_DEMAND_GENERATION,
  },
  {
    id: "voucher-convergent-carte-generation",
    title: "VI. Voucher Convergent Management — Génération",
    channels: VOUCHER_CONVERGENT_CARTE_GENERATION,
  },
  {
    id: "voucher-convergent-carte-activation",
    title: "VI. Voucher Convergent Management — Activation",
    channels: VOUCHER_CONVERGENT_CARTE_ACTIVATION,
  },
];

// ─── Query builders ───────────────────────────────────────────────────────────

const successFilter = `TRIM(TRANSACTION_STATUS) IN (${sqlStatusInList(SUCCESS_STATUSES)})`;
const instanceFilter = `TRIM(TRANSACTION_STATUS) IN (${sqlStatusInList(INSTANCE_STATUSES)})`;
const refundFilter = `TRIM(TRANSACTION_STATUS) IN (${sqlStatusInList(REFUND_STATUSES)})`;
const declinedFilter = `TRIM(TRANSACTION_STATUS) IN (${sqlStatusInList(DECLINED_STATUSES)})`;

export interface StatusSummary {
  reussie: number;
  annulation: number;
  instance: number;
  echec: number;
  total: number;
}

export async function getStatusSummary(): Promise<StatusSummary> {
  const [success, refund, instance, declined, total] = await Promise.all([
    runReadOnlyQuery(`SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${successFilter}`),
    runReadOnlyQuery(`SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${refundFilter}`),
    runReadOnlyQuery(`SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${instanceFilter}`),
    runReadOnlyQuery(`SELECT COUNT(*) as cnt FROM "${REPORT_TABLE}" WHERE ${declinedFilter}`),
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

function buildDateFilter(dateFrom?: string, dateTo?: string): string {
  if (!dateFrom && !dateTo) return "";
  const dateExpr = `TRY_STRPTIME(SPLIT_PART(CAST(TRANSACTION_DATE AS VARCHAR),' ',1),'%d/%m/%Y')`;
  if (dateFrom && dateTo)
    return ` AND ${dateExpr} BETWEEN STRPTIME('${dateFrom}','%Y-%m-%d') AND STRPTIME('${dateTo}','%Y-%m-%d')`;
  if (dateFrom) return ` AND ${dateExpr} >= STRPTIME('${dateFrom}','%Y-%m-%d')`;
  return ` AND ${dateExpr} <= STRPTIME('${dateTo}','%Y-%m-%d')`;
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
      WHERE ${successFilter}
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

function textToArrayBuffer(text: string): ArrayBuffer {
  const bytes = new TextEncoder().encode(text);
  const buffer = new ArrayBuffer(bytes.byteLength);

  new Uint8Array(buffer).set(bytes);

  return buffer;
}

function safeTelecomReportName(): string {
  return `telecom_report_${Date.now()}`;
}

export async function loadReportCSV(
  csvContent: string,
  mapping?: import("@/features/telecom/types").ColumnMapping,
): Promise<{
  datasetId: string;
  tableName: string;
  viewName: string;
  rowCount: number;
  columns: string[];
}> {
  const displayName = safeTelecomReportName();
  const filePath = await localDataPath(`imports/${displayName}.csv`);

  await writeLocalFile(filePath, textToArrayBuffer(csvContent));

  const dataset = await registerLocalDatasetFile({
    filePath,
    displayName,
    hasHeader: true,
    delimiter: ",",
    previewLimit: 100,
  });

  const viewName = dataset.viewName;

  if (mapping) {
    try {
      const { createTelecomEnrichedView } = await import("@/features/telecom/lib/queries");
      await createTelecomEnrichedView(viewName, mapping);
    } catch (error) {
      console.warn("[loadReportCSV] Failed to create enriched view:", error);
    }
  }

  return {
    datasetId: dataset.id,
    tableName: viewName,
    viewName,
    rowCount: dataset.rowCount,
    columns: dataset.columns.map((column) => column.name),
  };
}
export async function getTopTransactionsByAmount(limit = 20): Promise<Record<string, unknown>[]> {
  return runReadOnlyQuery(`
    SELECT TRANSACTION_ID, TRANSACTION_DATE, ORIGINAL_AMOUNT, ACCOUNT_NAME, CUSTOMER_NAME, TRANSACTION_STATUS, BRAND_NAME, CHANNEL
    FROM "${REPORT_TABLE}"
    WHERE ${successFilter}
    ORDER BY TRY_CAST(ORIGINAL_AMOUNT AS DOUBLE) DESC
    LIMIT ${limit}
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
    WHERE ${successFilter}
    GROUP BY 1
    ORDER BY 1
  `);
  return rows.map((r) => ({
    hour: Number(r.hour ?? 0),
    count: Number(r.count ?? 0),
    amount: Number(r.amount ?? 0),
  }));
}
