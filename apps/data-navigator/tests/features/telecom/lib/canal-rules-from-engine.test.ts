import { describe, expect, it } from "vitest";
import { ALL_CANAL_RULES } from "@/features/telecom/lib/canal-rule-defaults";
import {
  buildDefaultCanalRules,
  parseChannelConditionToMatch,
} from "@/features/telecom/lib/canal-rules-from-engine";

describe("parseChannelConditionToMatch", () => {
  it("parses brand + MSISDN bill payment terminals", () => {
    const match = parseChannelConditionToMatch(
      "TRY_CAST(BRAND_D AS INT) = 39 AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21619444555'",
    );
    expect(match).toEqual({
      kind: "brand-msisdn",
      brandDValues: ["39"],
      accountMsisdn: "21619444555",
    });
  });

  it("parses brand IN list with layer", () => {
    const match = parseChannelConditionToMatch(
      "TRY_CAST(BRAND_D AS INT) IN (56, 57, 58, 59) AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 12",
    );
    expect(match).toEqual({
      kind: "brand-layer",
      brandDValues: ["56", "57", "58", "59"],
      accountLayerId: "12",
    });
  });

  it("ignores voucher length predicates", () => {
    const match = parseChannelConditionToMatch(
      "TRY_CAST(BRAND_D AS INT) = 61 AND TRY_CAST(ACCOUNT_LAYER_ID AS INT) = 9 AND LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 14",
    );
    expect(match).toEqual({
      kind: "brand-layer",
      brandDValues: ["61"],
      accountLayerId: "9",
    });
  });
});

describe("buildDefaultCanalRules", () => {
  it("materializes every CHANNEL_REGISTRY canal as a default rule", () => {
    const rules = buildDefaultCanalRules();
    expect(rules.length).toBeGreaterThan(50);
    expect(rules.every((r) => r.origin === "default" && r.enabled)).toBe(true);
    expect(ALL_CANAL_RULES.length).toBe(rules.length);
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
  });
});
