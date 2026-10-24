import { CHANNEL_REGISTRY } from "@/features/telecom/lib/channel-registry";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type {
  CanalKey,
  CanalRule,
  CanalRuleMatch,
  CanalRuleReportGroup,
  NonEmptyArray,
} from "@/features/telecom/types";

const DEFAULT_RULE_TIMESTAMP = "2020-01-01T00:00:00.000Z";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 48);
}

function toNonEmpty(values: string[]): NonEmptyArray<string> | null {
  const [first, ...rest] = values;
  if (first === undefined) return null;
  return [first, ...rest];
}

/** Strip voucher-length predicates; UI rules only model BRAND_D / layer / group / MSISDN. */
function dimensionalSlice(condition: string): string {
  const idx = condition.search(/\s+AND\s+LENGTH\s*\(/i);
  return idx >= 0 ? condition.slice(0, idx) : condition;
}

export function parseChannelConditionToMatch(condition: string): CanalRuleMatch | null {
  const slice = dimensionalSlice(condition);

  const brands: string[] = [];
  const inMatch = slice.match(/TRY_CAST\s*\(\s*BRAND_D\s+AS\s+INT\s*\)\s+IN\s*\(([^)]+)\)/i);
  const eqMatch = slice.match(/TRY_CAST\s*\(\s*BRAND_D\s+AS\s+INT\s*\)\s*=\s*(\d+)/i);
  if (inMatch) {
    for (const part of inMatch[1].split(",")) {
      const n = part.trim();
      if (n) brands.push(n);
    }
  } else if (eqMatch) {
    brands.push(eqMatch[1]);
  } else {
    return null;
  }

  const brandDValues = toNonEmpty(brands);
  if (!brandDValues) return null;

  const layerMatch = slice.match(/TRY_CAST\s*\(\s*ACCOUNT_LAYER_ID\s+AS\s+INT\s*\)\s*=\s*(\d+)/i);
  const groupMatch = slice.match(/TRY_CAST\s*\(\s*ACCOUNT_GROUP_ID\s+AS\s+INT\s*\)\s*=\s*(\d+)/i);
  const msisdnMatch = slice.match(
    /TRIM\s*\(\s*CAST\s*\(\s*ACCOUNT_MSISDN\s+AS\s+VARCHAR\s*\)\s*\)\s*=\s*'([^']*)'/i,
  );

  if (layerMatch && groupMatch) {
    return {
      kind: "brand-layer-group",
      brandDValues,
      accountLayerId: layerMatch[1],
      accountGroupId: groupMatch[1],
    };
  }

  if (layerMatch) {
    return {
      kind: "brand-layer",
      brandDValues,
      accountLayerId: layerMatch[1],
    };
  }

  if (msisdnMatch) {
    return {
      kind: "brand-msisdn",
      brandDValues,
      accountMsisdn: msisdnMatch[1],
    };
  }

  return { kind: "brand", brandDValues };
}

function inferReportGroup(canalKey: CanalKey, channelName: string): CanalRuleReportGroup {
  if (canalKey !== "voucher_for_payment") return null;
  const lower = channelName.toLowerCase();
  if (lower.includes("generation")) return "voucher_for_payment_generation";
  if (lower.includes("redemption") || lower.includes("refund")) {
    return "voucher_for_payment_redemption";
  }
  return null;
}

function channelDefToRule(
  canalKey: CanalKey,
  channel: ChannelDef,
  index: number,
): CanalRule | null {
  const match = parseChannelConditionToMatch(channel.condition);
  if (!match) return null;

  const slug = slugify(channel.name) || `channel-${index}`;
  return {
    id: `pfe:${canalKey}:${String(index).padStart(3, "0")}:${slug}`,
    name: channel.name,
    canalKey,
    match,
    reportGroup: inferReportGroup(canalKey, channel.name),
    origin: "default",
    enabled: true,
    createdAt: DEFAULT_RULE_TIMESTAMP,
    updatedAt: DEFAULT_RULE_TIMESTAMP,
  };
}

export function buildDefaultCanalRules(): CanalRule[] {
  const rules: CanalRule[] = [];
  for (const { key: canalKey, channels } of CHANNEL_REGISTRY) {
    channels.forEach((channel, index) => {
      const rule = channelDefToRule(canalKey, channel, index);
      if (rule) rules.push(rule);
    });
  }
  return rules;
}
