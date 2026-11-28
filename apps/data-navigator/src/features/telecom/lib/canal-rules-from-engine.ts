import { DEFAULT_TELECOM_SPEC } from "@/features/telecom/lib/telecom-spec-default";
import { compileCanalRulesFromSpec } from "@/features/telecom/lib/telecom-spec-schema";
import type { CanalRule, CanalRuleMatch, NonEmptyArray } from "@/features/telecom/types";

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

/** Build default UI canal rules directly from the structured telecom spec (no SQL regex round-trip). */
export function buildDefaultCanalRules(): CanalRule[] {
  return compileCanalRulesFromSpec(DEFAULT_TELECOM_SPEC);
}
