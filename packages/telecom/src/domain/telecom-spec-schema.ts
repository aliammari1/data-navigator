import { z } from "zod";

export const VoucherFormatRuleSchema = z.object({
  codeLength: z.number().int().positive(),
  serialLength: z.array(z.number().int().positive()).min(1),
});

export type VoucherFormatRule = z.infer<typeof VoucherFormatRuleSchema>;

export const TelecomChannelSpecSchema = z
  .object({
    name: z.string().min(1),
    brandD: z.array(z.number().int().nonnegative()).min(1),
    accountLayerId: z.number().int().nonnegative().optional(),
    accountGroupId: z.number().int().nonnegative().optional(),
    accountMsisdn: z.string().regex(/^\d+$/, "accountMsisdn must contain digits only").optional(),
    revenue: z.boolean().optional(),
  })
  // Canal rules can match brand, brand + layer, brand + layer + group, or brand + MSISDN. Any
  // other combination would silently lose a filter when compiled into a rule.
  .refine(
    ({ accountLayerId, accountGroupId, accountMsisdn }) =>
      (accountGroupId === undefined || accountLayerId !== undefined) &&
      (accountMsisdn === undefined ||
        (accountLayerId === undefined && accountGroupId === undefined)),
    {
      message:
        "accountGroupId requires accountLayerId, and accountMsisdn cannot be combined with accountLayerId or accountGroupId",
    },
  );

export type TelecomChannelSpec = z.infer<typeof TelecomChannelSpecSchema>;

export const TelecomSpecSchema = z.object({
  version: z.string().min(1),
  specDate: z.string().min(1),
  dailyReport: z.object({
    filePattern: z.string().min(1),
    delimiter: z.string().min(1),
    columns: z.array(z.string().min(1)).min(1),
    statuses: z.object({
      hold: z.array(z.string().min(1)).min(1),
      doubt: z.array(z.string().min(1)).min(1),
      success: z.array(z.string().min(1)).min(1),
      refund: z.array(z.string().min(1)).min(1),
      declined: z.array(z.string().min(1)).min(1),
      submitted: z.array(z.string().min(1)).min(1),
    }),
  }),
  categories: z.object({
    billPayment: z.object({
      label: z.string().min(1),
      channels: z.array(TelecomChannelSpecSchema).min(1),
    }),
    creditTransfer: z.object({
      label: z.string().min(1),
      services: z.array(TelecomChannelSpecSchema).min(1),
    }),
    voucherForPayment: z.object({
      label: z.string().min(1),
      voucherFormat: z.array(VoucherFormatRuleSchema).min(1),
      generation: TelecomChannelSpecSchema,
      redemption: z.array(TelecomChannelSpecSchema).min(1),
    }),
    voucherForRechargeManagement: z.object({
      label: z.string().min(1),
      overviewLabel: z.string().min(1),
      evoucherOnDemand: z.object({
        voucherFormat: z.array(VoucherFormatRuleSchema).min(1),
        voix: z.array(TelecomChannelSpecSchema).min(1),
        data: z.array(TelecomChannelSpecSchema).min(1),
      }),
      tbtConvergent: z.object({
        voucherFormat: z.array(VoucherFormatRuleSchema).min(1),
        generation: TelecomChannelSpecSchema,
        activation: TelecomChannelSpecSchema,
        refund: TelecomChannelSpecSchema,
      }),
    }),
    recharge: z.object({
      label: z.string().min(1),
      legacyVoucherFormat: z.array(VoucherFormatRuleSchema).min(1),
      voix: z.object({
        fixed: z.object({
          ttcash: z.array(TelecomChannelSpecSchema).min(1),
          voucher: z.array(TelecomChannelSpecSchema).min(1),
        }),
        mobile: z.object({
          ttcash: z.array(TelecomChannelSpecSchema).min(1),
          voucher: z.array(TelecomChannelSpecSchema).min(1),
        }),
      }),
      data: z.object({
        internetSabba: z.array(TelecomChannelSpecSchema).min(1),
        evoucherData: z.array(TelecomChannelSpecSchema).min(1),
      }),
    }),
  }),
});

export type TelecomSpec = z.infer<typeof TelecomSpecSchema>;

export interface CompiledChannelDef {
  name: string;
  condition: string;
  isRevenue?: boolean;
}

/**
 * Compile a structured channel specification into a safe DuckDB SQL predicate.
 * Never accepts raw SQL from config files.
 */
export function compileChannelCondition(channel: TelecomChannelSpec): string {
  const brandClause =
    channel.brandD.length === 1
      ? `TRY_CAST(BRAND_D AS INT) = ${channel.brandD[0]}`
      : `TRY_CAST(BRAND_D AS INT) IN (${channel.brandD.join(", ")})`;

  const parts = [brandClause];

  if (channel.accountLayerId !== undefined) {
    parts.push(`TRY_CAST(ACCOUNT_LAYER_ID AS INT) = ${channel.accountLayerId}`);
  }
  if (channel.accountGroupId !== undefined) {
    parts.push(`TRY_CAST(ACCOUNT_GROUP_ID AS INT) = ${channel.accountGroupId}`);
  }
  if (channel.accountMsisdn !== undefined) {
    const escaped = channel.accountMsisdn.replace(/'/g, "''");
    parts.push(`TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '${escaped}'`);
  }

  return parts.join(" AND ");
}

/** Compile a list of structured channel specs into `ChannelDef[]`. */
export function compileChannelDefs(channels: readonly TelecomChannelSpec[]): CompiledChannelDef[] {
  return channels.map((channel) => ({
    name: channel.name,
    condition: compileChannelCondition(channel),
    ...(channel.revenue === undefined ? {} : { isRevenue: channel.revenue }),
  }));
}

/** Compile one or more voucher code/serial format rules into a DuckDB SQL predicate. */
export function compileVoucherFormatCondition(rules: readonly VoucherFormatRule[]): string {
  const clauses = rules.map((rule) => {
    const serialCond =
      rule.serialLength.length === 1
        ? `LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = ${rule.serialLength[0]}`
        : `LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) IN (${rule.serialLength.join(", ")})`;
    return `LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = ${rule.codeLength} AND ${serialCond}`;
  });
  return clauses.length === 1 ? clauses[0] : clauses.map((c) => `(${c})`).join(" OR ");
}
