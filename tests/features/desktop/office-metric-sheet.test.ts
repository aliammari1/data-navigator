import { describe, expect, it } from "vitest";
import {
  classifyKpiTone,
  isMetricSheet,
  kpiDisplayValue,
} from "@/features/desktop/screens/OfficeFileEditor";

describe("isMetricSheet", () => {
  it("detects the KPIs key/value sheet (mixed counts, %, TND, ms)", () => {
    const headers = ["Métrique", "Valeur"];
    const rows = [
      ["Transactions Totales", "1000000"],
      ["Réussies", "595752"],
      ["Échecs (Refusés)", "226948"],
      ["Instance (En attente)", "141840"],
      ["Annulations (Remboursements)", "31914"],
      ["Confirmés", "3546"],
      ["Taux de Réussite (%)", "59.5%"],
      ["Montant Total (TND)", "10 649 067,000"],
      ["Montant Moyen (TND)", "17,875"],
      ["Temps Moyen de Traitement (ms)", "0"],
    ];
    expect(isMetricSheet(headers, rows)).toBe(true);
  });

  it("keeps plain 2-column tables as bar charts", () => {
    expect(
      isMetricSheet(
        ["Statut", "Nombre"],
        [
          ["Succès", "595752"],
          ["Échec", "226948"],
          ["Instance", "141840"],
        ],
      ),
    ).toBe(false);
  });

  it("keeps single-unit percentage tables as charts", () => {
    expect(
      isMetricSheet(
        ["Canal", "Taux"],
        [
          ["MyTT", "59.5%"],
          ["Web", "61.2%"],
        ],
      ),
    ).toBe(false);
  });

  it("keeps wide tables as charts", () => {
    expect(
      isMetricSheet(
        ["Canal", "Nombre", "Montant"],
        [
          ["MyTT", "100", "500"],
          ["Web", "200", "700"],
        ],
      ),
    ).toBe(false);
  });

  it("rejects degenerate shapes", () => {
    expect(isMetricSheet(["A", "B"], [["x", "1"]])).toBe(false);
    expect(isMetricSheet(["A"], [["x"]])).toBe(false);
    expect(isMetricSheet([], [])).toBe(false);
  });
});

describe("classifyKpiTone", () => {
  const cases: Array<[string, string, string]> = [
    ["Transactions Totales", "1000000", "volume"],
    ["Réussies", "595752", "success"],
    ["Échecs (Refusés)", "226948", "danger"],
    ["Instance (En attente)", "141840", "warning"],
    ["Annulations (Remboursements)", "31914", "refund"],
    ["Confirmés", "3546", "info"],
    ["Taux de Réussite (%)", "59.5%", "success"],
    ["Montant Total (TND)", "10 649 067,000", "money"],
    ["Montant Moyen (TND)", "17,875", "money"],
    ["Temps Moyen de Traitement (ms)", "0", "time"],
  ];
  for (const [label, value, tone] of cases) {
    it(`"${label}" → ${tone}`, () => {
      expect(classifyKpiTone(label, value)).toBe(tone);
    });
  }
});

describe("kpiDisplayValue", () => {
  it("appends the label unit when the value carries none", () => {
    expect(kpiDisplayValue("Montant Total (TND)", "10 649 067,000")).toBe("10 649 067,000 TND");
    expect(kpiDisplayValue("Temps Moyen de Traitement (ms)", "0")).toBe("0 ms");
  });
  it("keeps values that already carry a unit", () => {
    expect(kpiDisplayValue("Taux de Réussite (%)", "59.5%")).toBe("59.5%");
    expect(kpiDisplayValue("Transactions Totales", "1000000")).toBe("1000000");
  });
  it("falls back to an em dash for empty values", () => {
    expect(kpiDisplayValue("X", "")).toBe("—");
    expect(kpiDisplayValue("X", "   ")).toBe("—");
  });
});
