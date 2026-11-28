import { z } from "zod";
import type {
  CanalKey,
  CanalRule,
  CanalRuleMatch,
  CanalRuleReportGroup,
  NonEmptyArray,
} from "@/features/telecom/types";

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

const DEFAULT_RULE_TIMESTAMP = "2020-01-01T00:00:00.000Z";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 48);
}

function toNonEmptyStrings(values: readonly number[]): NonEmptyArray<string> {
  const mapped = values.map((v) => String(v));
  const [first, ...rest] = mapped;
  return [first, ...rest];
}

function toCanalRuleMatch(channel: TelecomChannelSpec): CanalRuleMatch {
  const brandDValues = toNonEmptyStrings(channel.brandD);
  if (channel.accountLayerId !== undefined && channel.accountGroupId !== undefined) {
    return {
      kind: "brand-layer-group",
      brandDValues,
      accountLayerId: String(channel.accountLayerId),
      accountGroupId: String(channel.accountGroupId),
    };
  }
  if (channel.accountLayerId !== undefined) {
    return {
      kind: "brand-layer",
      brandDValues,
      accountLayerId: String(channel.accountLayerId),
    };
  }
  if (channel.accountMsisdn !== undefined) {
    return {
      kind: "brand-msisdn",
      brandDValues,
      accountMsisdn: channel.accountMsisdn,
    };
  }
  return { kind: "brand", brandDValues };
}

/**
 * Compile UI `CanalRule[]` directly from the V4.4 telecom spec
 * (no SQL regex parsing required).
 */
export function compileCanalRulesFromSpec(spec: TelecomSpec): CanalRule[] {
  const { categories } = spec;
  const groups: ReadonlyArray<{
    canalKey: CanalKey;
    entries: ReadonlyArray<{ channel: TelecomChannelSpec; reportGroup?: CanalRuleReportGroup }>;
  }> = [
    {
      canalKey: "voucher_for_payment",
      entries: [
        {
          channel: categories.voucherForPayment.generation,
          reportGroup: "voucher_for_payment_generation",
        },
        ...categories.voucherForPayment.redemption.map((channel) => ({
          channel,
          reportGroup: "voucher_for_payment_redemption" as const,
        })),
      ],
    },
    {
      canalKey: "credit_transfer",
      entries: categories.creditTransfer.services.map((channel) => ({ channel })),
    },
    {
      canalKey: "voucher_convergent",
      entries: [
        ...categories.voucherForRechargeManagement.evoucherOnDemand.voix,
        ...categories.voucherForRechargeManagement.evoucherOnDemand.data,
        categories.voucherForRechargeManagement.tbtConvergent.generation,
        categories.voucherForRechargeManagement.tbtConvergent.activation,
        categories.voucherForRechargeManagement.tbtConvergent.refund,
      ].map((channel) => ({ channel })),
    },
    {
      canalKey: "bill_payment",
      entries: categories.billPayment.channels.map((channel) => ({ channel })),
    },
    {
      canalKey: "voice_fixed_ttcash",
      entries: categories.recharge.voix.fixed.ttcash.map((channel) => ({ channel })),
    },
    {
      canalKey: "voice_fixed_voucher",
      entries: categories.recharge.voix.fixed.voucher.map((channel) => ({ channel })),
    },
    {
      canalKey: "voice_mobile_ttcash",
      entries: categories.recharge.voix.mobile.ttcash.map((channel) => ({ channel })),
    },
    {
      canalKey: "data_evoucher",
      entries: categories.recharge.data.evoucherData.map((channel) => ({ channel })),
    },
    {
      canalKey: "data_sabba",
      entries: categories.recharge.data.internetSabba.map((channel) => ({ channel })),
    },
    {
      canalKey: "voice_mobile_voucher",
      entries: categories.recharge.voix.mobile.voucher.map((channel) => ({ channel })),
    },
  ];

  const rules: CanalRule[] = [];
  for (const { canalKey, entries } of groups) {
    entries.forEach(({ channel, reportGroup }, index) => {
      const slug = slugify(channel.name) || `channel-${index}`;
      rules.push({
        id: `pfe:${canalKey}:${String(index).padStart(3, "0")}:${slug}`,
        name: channel.name,
        canalKey,
        match: toCanalRuleMatch(channel),
        reportGroup: reportGroup ?? null,
        origin: "default",
        enabled: true,
        createdAt: DEFAULT_RULE_TIMESTAMP,
        updatedAt: DEFAULT_RULE_TIMESTAMP,
      });
    });
  }

  return rules;
}
