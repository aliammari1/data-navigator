import { describe, expect, it, vi } from "vitest";

vi.mock("@/platform/duckdb/duckdb", () => ({ runReadOnlyQuery: vi.fn() }));
vi.mock("@/platform/duckdb/duckdb-fs", () => ({ registerLocalDatasetFile: vi.fn() }));
vi.mock("@/platform/electron/electron-fs", () => ({
  localDataPath: vi.fn(),
  writeLocalFile: vi.fn(),
}));

import {
  BILL_PAYMENT_CHANNELS,
  type ChannelDef,
  CREDIT_TRANSFER,
  EVOUCHER_ON_DEMAND_DATA,
  EVOUCHER_ON_DEMAND_VOIX,
  RECHARGE_DATA_EVOUCHER,
  RECHARGE_DATA_SABBA,
  RECHARGE_VOICE_FIXED_TTCASH,
  RECHARGE_VOICE_FIXED_VOUCHER,
  RECHARGE_VOICE_MOBILE_TTCASH,
  RECHARGE_VOICE_MOBILE_VOUCHER,
  VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
  VOUCHER_CONVERGENT_CARTE_GENERATION,
  VOUCHER_CONVERGENT_CARTE_REFUND,
  VOUCHER_FOR_PAYMENT,
  VOUCHER_LEN_CONDITIONS,
} from "@/features/telecom/lib/report-engine";
import {
  SPEC_STATUS_CODES,
  voucherPaymentStatusPredicates,
} from "@/features/telecom/lib/status-definitions";

/**
 * PFE specification V4.1 (2026-10-16) — channel identification criteria.
 * Each row: [canal, brands, ACCOUNT_LAYER_ID, ACCOUNT_GROUP_ID, ACCOUNT_MSISDN]
 */
type SpecRow = [string, number[], number?, number?, string?];

function signature(def: ChannelDef): string {
  const c = def.condition;
  const brands = (
    c.match(/BRAND_D AS INT\) IN \(([^)]+)\)/)?.[1] ??
    c.match(/BRAND_D AS INT\) = (\d+)/)?.[1] ??
    ""
  )
    .split(",")
    .map((s) => s.trim())
    .join(",");
  const layer = c.match(/ACCOUNT_LAYER_ID AS INT\) = (\d+)/)?.[1] ?? "";
  const group = c.match(/ACCOUNT_GROUP_ID AS INT\) = (\d+)/)?.[1] ?? "";
  const msisdn = c.match(/ACCOUNT_MSISDN AS VARCHAR\)\) = '(\d+)'/)?.[1] ?? "";
  return `${def.name}|${brands}|${layer}|${group}|${msisdn}`;
}

function specSignature([name, brands, layer, group, msisdn]: SpecRow): string {
  return `${name}|${brands.join(",")}|${layer ?? ""}|${group ?? ""}|${msisdn ?? ""}`;
}

function expectMatchesSpec(actual: ChannelDef[], spec: SpecRow[]) {
  expect(actual.map(signature)).toEqual(spec.map(specSignature));
}

const M4 = [56, 57, 58, 59];

describe("PFE V4.1 — channel criteria conformance", () => {
  it("§2 Bill Payment", () => {
    expectMatchesSpec(BILL_PAYMENT_CHANNELS, [
      ["IZIPAY", [39], undefined, undefined, "21619444555"],
      ["SMT", [39], undefined, undefined, "21619777888"],
      ["ENDATAO", [39], undefined, undefined, "21692507919"],
      ["ATB", [35], 14, 152],
      ["KASHY", [39], undefined, undefined, "2160000111222"],
    ]);
  });

  it("§3 Credit Transfer", () => {
    expectMatchesSpec(CREDIT_TRANSFER, [
      ["Credit Transfer", [88]],
      ["Credit Transfer Bonus", [89]],
      ["CreditTransfer_CashOut", [111]],
      ["Credit_Elec_Personnel_TT", [159]],
    ]);
  });

  it("§4 Voucher For Payment brands (98 / 99 / 100)", () => {
    expect(VOUCHER_FOR_PAYMENT.map((c) => signature(c).split("|")[1])).toEqual(["98", "99", "100"]);
  });

  it("§5.1 Evoucher on Demand — VOIX and DATA", () => {
    expectMatchesSpec(EVOUCHER_ON_DEMAND_VOIX, [
      ["MyTT", [119, 120]],
      ["PortailTT", [133, 134]],
      ["PO9", [150, 151]],
      ["AZIZA", [160]],
      ["RUNPAY", [107, 115], undefined, undefined, "21693033354"],
      ["EDC", [107, 115], undefined, undefined, "21698276912"],
      ["PAYPOS", [107, 115], undefined, undefined, "21692836704"],
      ["USSD 170", [107, 115], 6],
    ]);
    expectMatchesSpec(EVOUCHER_ON_DEMAND_DATA, [["AZIZA", [157]]]);
  });

  it("§5.2 Carte & Ticket de recharge convergent (166 / 163 / 167)", () => {
    expect(VOUCHER_CONVERGENT_CARTE_GENERATION.map((c) => signature(c).split("|")[1])).toEqual([
      "166",
    ]);
    expect(VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY.map((c) => signature(c).split("|")[1])).toEqual(
      ["163"],
    );
    expect(VOUCHER_CONVERGENT_CARTE_REFUND.map((c) => signature(c).split("|")[1])).toEqual(["167"]);
  });

  it("§6.1.1.1 Voix — Lignes Fixes — TTCASH", () => {
    expectMatchesSpec(RECHARGE_VOICE_FIXED_TTCASH, [
      ["Espaces TT", [61], 12],
      ["USSD 136", [61], 9],
      ["USSD 170", [61], 6],
      ["ATB", [9], 14, 152],
      ["STB", [9], 14, 162],
      ["SMT", [9], undefined, undefined, "21619111222"],
      ["IZIPAY", [61], undefined, undefined, "21699270724"],
      ["ENDATAO", [61], undefined, undefined, "21692509273"],
      ["RUNPAY", [61, 147], undefined, undefined, "21693033354"],
      ["EDC", [61], undefined, undefined, "21698276912"],
      ["PAYPOS", [61], undefined, undefined, "21692836704"],
      ["MyTT", [118]],
      ["PORTAILTT", [132]],
      ["PO9", [149]],
      ["Eshop", [156]],
      ["Callcenter/XV", [38], undefined, undefined, "21692885461"],
      ["TARAJI MOBILE", [61], 17],
    ]);
  });

  it("§6.1.1.2 Voix — Lignes Fixes — Voucher", () => {
    expectMatchesSpec(RECHARGE_VOICE_FIXED_VOUCHER, [
      ["USSD 123", [108], undefined, undefined, "2160123456789"],
      ["USSD 170", [108], 6],
      ["MyTT", [122]],
      ["PortailTT", [136]],
      ["CallCenter/XV", [162]],
      ["PO9", [153]],
    ]);
  });

  it("§6.1.2.1 Voix — Lignes Mobiles — TTCASH", () => {
    expectMatchesSpec(RECHARGE_VOICE_MOBILE_TTCASH, [
      ["Espaces TT", M4, 12],
      ["USSD 136", M4, 9],
      ["USSD 170", M4, 6],
      ["ATB", [8, 31], 14, 152],
      ["STB", [8, 31], 14, 162],
      ["SMT", M4, undefined, undefined, "21619111222"],
      ["IZIPAY", M4, undefined, undefined, "21699270724"],
      ["ENDATAO", M4, undefined, undefined, "21692509273"],
      ["RUNPAY", [...M4, 146], undefined, undefined, "21693033354"],
      ["EDC", M4, undefined, undefined, "21698276912"],
      ["PAYPOS", M4, undefined, undefined, "21692836704"],
      ["MyTT", [117]],
      ["PORTAILTT", [131]],
      ["PO9", [148]],
      ["Eshop", [155]],
      ["Callcenter/XV", [7, 37], undefined, undefined, "21692885461"],
      ["DTOne", [42, 43, 44, 45, 46, 47]],
      ["Bonus DTone", [48], undefined, undefined, "21692885410"],
      ["Bonus suite recharge DATA", [96], undefined, undefined, "21692885467"],
      ["TARAJI MOBILE", M4, 17],
    ]);
  });

  it("§6.1.2.2 Voix — Lignes Mobiles — Voucher", () => {
    expectMatchesSpec(RECHARGE_VOICE_MOBILE_VOUCHER, [
      ["USSD 123", [109], undefined, undefined, "2160123456789"],
      ["USSD 170", [109], 6],
      ["MyTT", [121]],
      ["PortailTT", [135]],
      ["CallCenter/XV", [161]],
      ["PO9", [152]],
    ]);
  });

  it("§6.2.1 DATA — Internet Sabba", () => {
    expectMatchesSpec(RECHARGE_DATA_SABBA, [
      ["USSD 236", [95], 9],
      ["USSD 170", [95], 6],
      ["ESPACES TT", [95], 12],
      ["PORTAIL TT", [137]],
      ["MYTT", [123]],
      ["RUNPAY", [95], undefined, undefined, "21693033354"],
      ["PAYSPOS", [95], undefined, undefined, "21692836704"],
      ["EDC", [95], undefined, undefined, "21698276912"],
      ["ENDATAO", [95], undefined, undefined, "21692509273"],
      ["IZIPAY", [95], undefined, undefined, "21699270724"],
      ["TOPNET", [95], 5, 696],
      ["TARAJI MOBILE", [95], undefined, undefined, "21690082810"],
    ]);
  });

  it("§6.2.2 DATA — Evoucher (Brand 158, USSD 227)", () => {
    expectMatchesSpec(RECHARGE_DATA_EVOUCHER, [["USSD 227", [158]]]);
  });
});

describe("PFE V4.1 — statuses", () => {
  it("maps the 6 status groups to the spec sub-statuses", () => {
    expect(SPEC_STATUS_CODES.success).toEqual(["PST", "PST1", "PST2", "PST7", "PST8", "PST9"]);
    expect(SPEC_STATUS_CODES.refund).toEqual(["RFD", "RFD3", "RFD4"]);
    expect(SPEC_STATUS_CODES.submitted).toEqual(["SBM"]);
    expect(SPEC_STATUS_CODES.declined).toEqual([
      "DCL",
      "DCT",
      "DCA",
      "DCR",
      "DCB",
      "RDCL",
      "RDCT",
      "RDCA",
      "RDCR",
      "SDL1",
      "SDL2",
      "SDL3",
      "SDL4",
      "SDL7",
      "PDL",
      "PDL1",
    ]);
    // Instance = HOLD (14) + DOUBT (6)
    expect(SPEC_STATUS_CODES.instance).toEqual([
      "HLD",
      "TPP",
      "TTO",
      "PRF",
      "RHL",
      "RTO",
      "STO",
      "STP",
      "SRV",
      "SRV1",
      "SRTO",
      "RHD",
      "RHD3",
      "RHD4",
      "DBT",
      "DBA",
      "RDBT",
      "RDBA",
      "SDT",
      "SRDT",
    ]);
  });

  it("§4.a Voucher For Payment cancellations", () => {
    const p = voucherPaymentStatusPredicates("S", "R", "B");
    expect(p.annulationGeneration).toBe("(B = 98 AND (R))");
    expect(p.annulationRedemption).toBe("(B = 100 AND (S))");
    expect(p.generationSuccess).toBe("(B = 98 AND (S))");
    expect(p.redemptionSuccess).toBe("(B = 99 AND (S))");
  });
});

describe("PFE V4.1 — voucher code / serial length criteria", () => {
  it("matches the final-notes table", () => {
    expect(VOUCHER_LEN_CONDITIONS.payment).toBe(
      "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 16 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 14",
    );
    expect(VOUCHER_LEN_CONDITIONS.evoucherOnDemand).toBe(
      "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 12 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 15",
    );
    expect(VOUCHER_LEN_CONDITIONS.legacy).toBe(
      "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 14 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 11",
    );
    expect(VOUCHER_LEN_CONDITIONS.code13Serial8to12).toBe(
      "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 13 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) IN (8, 9, 10, 11, 12)",
    );
    expect(VOUCHER_LEN_CONDITIONS.tbtBatch).toBe(
      "LENGTH(TRIM(CAST(VOUCHER_CODE AS VARCHAR))) = 15 AND LENGTH(TRIM(CAST(SERIAL_NUMBER AS VARCHAR))) = 13",
    );
  });
});
