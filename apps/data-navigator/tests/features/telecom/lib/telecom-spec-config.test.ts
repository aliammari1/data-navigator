import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_TELECOM_SPEC } from "@/features/telecom/lib/telecom-spec-default";
import {
  compileCanalRulesFromSpec,
  compileChannelCondition,
  compileVoucherFormatCondition,
  TelecomChannelSpecSchema,
} from "@/features/telecom/lib/telecom-spec-schema";
import { loadTelecomSpecConfig } from "@/server/telecom-spec-config";

describe("telecom-spec.config.yaml (c12 loader)", () => {
  it("loads telecom-spec.config.yaml via c12 in exact parity with DEFAULT_TELECOM_SPEC", async () => {
    const loaded = await loadTelecomSpecConfig({
      cwd: path.resolve(__dirname, "../../../.."),
    });

    expect(loaded.configFile).toMatch(/telecom-spec\.config\.yaml$/);
    expect(loaded.spec).toEqual(DEFAULT_TELECOM_SPEC);
    expect(loaded.spec.version).toBe("4.4");
    expect(loaded.spec.dailyReport.delimiter).toBe("|");
    expect(loaded.spec.dailyReport.columns).toHaveLength(51);
    expect(loaded.spec.categories.voucherForRechargeManagement.label).toBe(
      "Voucher For Recharge Management",
    );
  });

  it("supports layered YAML overrides via c12 extends", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dn-telecom-spec-"));
    try {
      const baseYaml = path.resolve(__dirname, "../../../../telecom-spec.config.yaml");
      const overridePath = path.join(tmpDir, "telecom-spec.config.yaml");
      fs.writeFileSync(
        overridePath,
        [`extends: "${baseYaml.replaceAll("\\", "/")}"`, 'version: "4.4-custom"'].join("\n"),
        "utf8",
      );

      const loaded = await loadTelecomSpecConfig({ cwd: tmpDir });
      expect(loaded.spec.version).toBe("4.4-custom");
      expect(loaded.spec.categories.billPayment.channels).toEqual(
        DEFAULT_TELECOM_SPEC.categories.billPayment.channels,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("compiles structured predicates safely without raw SQL", () => {
    expect(
      compileChannelCondition({
        name: "RUNPAY",
        brandD: [61, 147],
        accountMsisdn: "21693033354",
        revenue: true,
      }),
    ).toBe(
      "TRY_CAST(BRAND_D AS INT) IN (61, 147) AND TRIM(CAST(ACCOUNT_MSISDN AS VARCHAR)) = '21693033354'",
    );

    const legacyCond = compileVoucherFormatCondition(
      DEFAULT_TELECOM_SPEC.categories.recharge.legacyVoucherFormat,
    );
    expect(legacyCond).toContain("LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 14");
    expect(legacyCond).toContain("LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 13");
    expect(legacyCond).toContain("IN (8, 9, 10, 11, 12)");
  });

  it("compiles UI canal rules directly from the structured V4.4 spec", () => {
    const rules = compileCanalRulesFromSpec(DEFAULT_TELECOM_SPEC);
    expect(rules.length).toBeGreaterThan(70);
    expect(rules.some((r) => r.canalKey === "bill_payment" && r.name === "IZIPAY")).toBe(true);
    expect(rules.some((r) => r.canalKey === "data_evoucher" && r.name === "USSD 227")).toBe(true);
  });

  it("rejects channel filter combinations that cannot compile into a canal rule", () => {
    const base = { name: "X", brandD: [1] };
    const accepted = [
      base,
      { ...base, accountLayerId: 1 },
      { ...base, accountLayerId: 1, accountGroupId: 2 },
      { ...base, accountMsisdn: "216" },
    ].map((channel) => TelecomChannelSpecSchema.safeParse(channel).success);
    const rejected = [
      { ...base, accountGroupId: 2 },
      { ...base, accountLayerId: 1, accountMsisdn: "216" },
    ].map((channel) => TelecomChannelSpecSchema.safeParse(channel).success);

    expect({ accepted, rejected }).toEqual({
      accepted: [true, true, true, true],
      rejected: [false, false],
    });
  });
});
