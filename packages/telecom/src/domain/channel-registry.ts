import type { CanalKey } from "./canal-key";
import {
  BILL_PAYMENT_CHANNELS,
  type ChannelDef,
  CREDIT_TRANSFER,
  RECHARGE_DATA_EVOUCHER,
  RECHARGE_DATA_SABBA,
  RECHARGE_VOICE_FIXED_TTCASH,
  RECHARGE_VOICE_FIXED_VOUCHER,
  RECHARGE_VOICE_MOBILE_TTCASH,
  RECHARGE_VOICE_MOBILE_VOUCHER,
  VOUCHER_CONVERGENT,
  VOUCHER_FOR_PAYMENT,
} from "./report-engine";
import { SPEC_CATEGORY_LABELS } from "./telecom-spec-default";

interface ChannelGroup {
  key: CanalKey;
  label: string;
  channels: readonly ChannelDef[];
  groupId: RevenueGroupId;
}

export type RevenueGroupId =
  | "bill_payment"
  | "recharge"
  | "voucher_for_payment"
  | "credit_transfer"
  | "voucher_convergent";

/** The order is the classification priority when channel conditions overlap. */
export const CHANNEL_REGISTRY = [
  {
    key: "voucher_for_payment",
    label: SPEC_CATEGORY_LABELS.voucherForPayment,
    channels: VOUCHER_FOR_PAYMENT,
    groupId: "voucher_for_payment",
  },
  {
    key: "credit_transfer",
    label: SPEC_CATEGORY_LABELS.creditTransfer,
    channels: CREDIT_TRANSFER,
    groupId: "credit_transfer",
  },
  {
    key: "voucher_convergent",
    label: SPEC_CATEGORY_LABELS.voucherForRechargeManagement,
    channels: VOUCHER_CONVERGENT,
    groupId: "voucher_convergent",
  },
  {
    key: "bill_payment",
    label: SPEC_CATEGORY_LABELS.billPayment,
    channels: BILL_PAYMENT_CHANNELS,
    groupId: "bill_payment",
  },
  {
    key: "voice_fixed_ttcash",
    label: "Fixed by TTCASH",
    channels: RECHARGE_VOICE_FIXED_TTCASH,
    groupId: "recharge",
  },
  {
    key: "voice_fixed_voucher",
    label: "Fixed by Voucher",
    channels: RECHARGE_VOICE_FIXED_VOUCHER,
    groupId: "recharge",
  },
  {
    key: "voice_mobile_ttcash",
    label: "Mobile by TTCASH",
    channels: RECHARGE_VOICE_MOBILE_TTCASH,
    groupId: "recharge",
  },
  {
    key: "data_evoucher",
    label: "Data by Voucher",
    channels: RECHARGE_DATA_EVOUCHER,
    groupId: "recharge",
  },
  {
    key: "data_sabba",
    label: "Internet Sabba",
    channels: RECHARGE_DATA_SABBA,
    groupId: "recharge",
  },
  {
    key: "voice_mobile_voucher",
    label: "Mobile by Voucher",
    channels: RECHARGE_VOICE_MOBILE_VOUCHER,
    groupId: "recharge",
  },
] as const satisfies readonly ChannelGroup[];

export type { CanalKey };

/** Compile-time guard: fails when a `CanalKey` has no registry entry. */
export type RegistryCoversEveryCanalKey = [
  Exclude<CanalKey, (typeof CHANNEL_REGISTRY)[number]["key"]>,
] extends [never]
  ? true
  : never;

export const CHANNEL_LABEL_BY_KEY: Record<CanalKey, string> = Object.fromEntries(
  CHANNEL_REGISTRY.map(({ key, label }) => [key, label]),
) as Record<CanalKey, string>;

export const CHANNEL_KEY_BY_LABEL: ReadonlyMap<string, CanalKey> = new Map(
  CHANNEL_REGISTRY.map(({ key, label }) => [label, key]),
);
