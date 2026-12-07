/** Leaf union of every channel registry key; `CHANNEL_REGISTRY` is checked against it. */
export type CanalKey =
  | "voucher_for_payment"
  | "credit_transfer"
  | "voucher_convergent"
  | "bill_payment"
  | "voice_fixed_ttcash"
  | "voice_fixed_voucher"
  | "voice_mobile_ttcash"
  | "data_evoucher"
  | "data_sabba"
  | "voice_mobile_voucher";
