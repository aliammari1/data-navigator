import { describe, expect, it } from "vitest";
import {
  fmtAverageTicket as formatAverageTicket,
  fmtCurrencyDinars as formatCurrencyDinars,
} from "@/features/telecom/lib/format";
import { buildDeepHierarchy } from "@/features/telecom/lib/overview-model";
import type * as Types from "@/features/telecom/types";

describe("overview-scorecard calculations & wiring", () => {
  const sampleCanals: Types.CanalSummary[] = [
    {
      key: "bill_payment",
      label: "Paiement Factures",
      total: 1003, // Prime number to test drift handling
      success: 951,
      declined: 40,
      instance: 10,
      refund: 2,
      submitted: 0,
      amount: 125345.67,
      avgAmount: 131.8,
      successRate: 94.8,
      share: 25.0,
      color: "#3b82f6",
      icon: "div",
      bgColor: "#3b82f6",
      borderColor: "#3b82f6",
    },
    {
      key: "voice_fixed_ttcash",
      label: "Fixe TTCash",
      total: 500,
      success: 480,
      declined: 15,
      instance: 5,
      refund: 0,
      submitted: 0,
      amount: 25000.0,
      avgAmount: 52.08,
      successRate: 96.0,
      share: 12.5,
      color: "#a7f3d0",
      icon: "div",
      bgColor: "#a7f3d0",
      borderColor: "#a7f3d0",
    },
    {
      key: "voice_fixed_voucher",
      label: "Fixe Voucher",
      total: 253,
      success: 240,
      declined: 10,
      instance: 3,
      refund: 0,
      submitted: 0,
      amount: 5060.0,
      avgAmount: 21.08,
      successRate: 94.86,
      share: 6.3,
      color: "#f9e2af",
      icon: "div",
      bgColor: "#f9e2af",
      borderColor: "#f9e2af",
    },
    {
      key: "voice_mobile_ttcash",
      label: "Mobile TTCash",
      total: 800,
      success: 760,
      declined: 30,
      instance: 10,
      refund: 0,
      submitted: 0,
      amount: 40000.0,
      avgAmount: 52.63,
      successRate: 95.0,
      share: 20.0,
      color: "#6ee7b7",
      icon: "div",
      bgColor: "#6ee7b7",
      borderColor: "#6ee7b7",
    },
    {
      key: "voice_mobile_voucher",
      label: "Mobile Voucher",
      total: 447,
      success: 410,
      declined: 25,
      instance: 12,
      refund: 0,
      submitted: 0,
      amount: 8940.0,
      avgAmount: 21.8,
      successRate: 91.72,
      share: 11.2,
      color: "#34d399",
      icon: "div",
      bgColor: "#34d399",
      borderColor: "#34d399",
    },
    {
      key: "data_sabba",
      label: "Data Sabba",
      total: 200,
      success: 195,
      declined: 5,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 10000.0,
      avgAmount: 51.28,
      successRate: 97.5,
      share: 5.0,
      color: "#99f6e4",
      icon: "div",
      bgColor: "#99f6e4",
      borderColor: "#99f6e4",
    },
    {
      key: "data_evoucher",
      label: "Data Evoucher",
      total: 100,
      success: 98,
      declined: 2,
      instance: 0,
      refund: 0,
      submitted: 0,
      amount: 5000.0,
      avgAmount: 51.02,
      successRate: 98.0,
      share: 2.5,
      color: "#ccfbf1",
      icon: "div",
      bgColor: "#ccfbf1",
      borderColor: "#ccfbf1",
    },
    {
      key: "voucher_for_payment",
      label: "Voucher For Payment",
      total: 333,
      success: 310,
      declined: 15,
      instance: 8,
      refund: 0,
      submitted: 0,
      amount: 16650.0,
      avgAmount: 53.71,
      successRate: 93.09,
      share: 8.3,
      color: "#06b6d4",
      icon: "div",
      bgColor: "#06b6d4",
      borderColor: "#06b6d4",
    },
    {
      key: "credit_transfer",
      label: "Transfert Crédit",
      total: 777,
      success: 750,
      declined: 20,
      instance: 7,
      refund: 0,
      submitted: 0,
      amount: 3885.0,
      avgAmount: 5.18,
      successRate: 96.53,
      share: 19.4,
      color: "#f97316",
      icon: "div",
      bgColor: "#f97316",
      borderColor: "#f97316",
    },
    {
      key: "voucher_convergent",
      label: "Voucher For Recharge Management",
      total: 555,
      success: 530,
      declined: 18,
      instance: 7,
      refund: 0,
      submitted: 0,
      amount: 27750.0,
      avgAmount: 52.36,
      successRate: 95.5,
      share: 13.8,
      color: "#a855f7",
      icon: "div",
      bgColor: "#a855f7",
      borderColor: "#a855f7",
    },
  ];

  it("buildDeepHierarchy preserves mathematical sums with 0 rounding drift", () => {
    const roots = buildDeepHierarchy(sampleCanals);
    expect(roots).toHaveLength(5);

    // Bill Payment
    const billNode = roots.find((r) => r.id === "bill");
    expect(billNode).toBeDefined();
    expect(billNode?.total).toBe(1003);
    expect(billNode?.success).toBe(951);
    expect(billNode?.declined).toBe(40);
    expect(billNode?.instance).toBe(10);
    expect(billNode?.refund).toBe(2);
    expect(billNode?.amount).toBeCloseTo(125345.67, 2);

    // Sum of bill children must exactly equal billNode
    const sumChildTotal = billNode?.children?.reduce((s, c) => s + c.total, 0);
    const sumChildSuccess = billNode?.children?.reduce((s, c) => s + c.success, 0);
    const sumChildDeclined = billNode?.children?.reduce((s, c) => s + c.declined, 0);
    const sumChildAmount = billNode?.children?.reduce((s, c) => s + c.amount, 0);

    expect(sumChildTotal).toBe(billNode?.total);
    expect(sumChildSuccess).toBe(billNode?.success);
    expect(sumChildDeclined).toBe(billNode?.declined);
    expect(sumChildAmount).toBeCloseTo(billNode?.amount ?? 0, 2);

    // Voucher For Payment
    const vfpNode = roots.find((r) => r.id === "vfp");
    expect(vfpNode).toBeDefined();
    expect(vfpNode?.total).toBe(333);
    expect(vfpNode?.success).toBe(310);
    expect(vfpNode?.amount).toBeCloseTo(16650.0, 2);
    expect(
      vfpNode?.children
        ?.flatMap((child) => child.children ?? [child])
        .map((leaf) => [leaf.id, leaf.name]),
    ).toEqual([
      ["vfp:gen", "Génération"],
      ["vfp:annul-gen", "Annulation suite génération"],
      ["vfp:red", "Rédemption"],
      ["vfp:annul-red", "Annulation suite Redemption"],
      ["vfp:other", "Autres statuts Redemption"],
      ["vfp:unattributed", "Non ventilé"],
    ]);
    expect(vfpNode?.children?.reduce((sum, child) => sum + child.total, 0)).toBe(vfpNode?.total);

    // Credit Transfer
    const ctNode = roots.find((r) => r.id === "credit");
    expect(ctNode).toBeDefined();
    expect(ctNode?.total).toBe(777);
    expect(ctNode?.success).toBe(750);
    expect(ctNode?.amount).toBeCloseTo(3885.0, 2);

    // Voucher For Recharge Management
    const convNode = roots.find((r) => r.id === "conv");
    expect(convNode).toBeDefined();
    expect(convNode?.total).toBe(555);
    expect(convNode?.success).toBe(530);
    expect(convNode?.amount).toBeCloseTo(27750.0, 2);
  });

  it("carries annulation génération and annulation redemption counts through the selected VFP branches", () => {
    const leaf = (
      id: string,
      total: number,
      success: number,
      refund: number,
      annulationGeneration = 0,
      annulationRedemption = 0,
    ): Types.DeepHierarchyLeafStats => ({
      id,
      total,
      success,
      refund,
      annulationGeneration,
      annulationRedemption,
      declined: 0,
      instance: 0,
      submitted: 0,
      amount: success * 10,
      avgAmount: success ? 10 : 0,
      successRate: total ? (success / total) * 100 : 0,
    });
    const roots = buildDeepHierarchy(
      sampleCanals.map((canal) =>
        canal.key === "voucher_for_payment"
          ? { ...canal, total: 23, success: 17, declined: 0, instance: 0, refund: 5, amount: 170 }
          : canal,
      ),
      {
        "vfp:gen": leaf("vfp:gen", 10, 10, 0),
        "vfp:annul-gen": leaf("vfp:annul-gen", 3, 0, 3, 3),
        "vfp:red": leaf("vfp:red", 7, 7, 0),
        "vfp:annul-red": leaf("vfp:annul-red", 2, 0, 2, 0, 2),
        "vfp:other": leaf("vfp:other", 1, 0, 0),
      },
    );
    const vfp = roots.find((root) => root.id === "vfp");
    expect(vfp?.total).toBe(23);
    expect(vfp?.success).toBe(17);
    expect(vfp?.refund).toBe(5);
    expect(vfp?.annulationGeneration).toBe(3);
    expect(vfp?.annulationRedemption).toBe(2);
    expect(vfp?.children?.map((child) => child.total)).toEqual([13, 10]);
  });

  it("calculates avgAmount as amount / success, not amount / total", () => {
    const roots = buildDeepHierarchy(sampleCanals);
    const billNode = roots.find((r) => r.id === "bill");
    expect(billNode).toBeDefined();

    // avgAmount must equal amount / success
    const expectedAvg = (billNode?.amount ?? 0) / (billNode?.success ?? 1);
    expect(billNode?.avgAmount).toBeCloseTo(expectedAvg, 2);

    // Verify each child also has avgAmount = amount / success
    for (const child of billNode?.children ?? []) {
      const childExpectedAvg = child.success > 0 ? child.amount / child.success : 0;
      expect(child.avgAmount).toBeCloseTo(childExpectedAvg, 2);
    }
  });

  it("keeps canal totals unallocated when deep leaf SQL is unavailable", () => {
    const roots = buildDeepHierarchy(sampleCanals);
    const billNode = roots.find((r) => r.id === "bill");
    expect(billNode?.children?.filter((child) => child.id !== "bill:unattributed")).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "bill:izipay", total: 0 })]),
    );
    expect(billNode?.children?.find((child) => child.id === "bill:unattributed")).toMatchObject({
      total: 1003,
      success: 951,
      amount: 125345.67,
    });
  });

  it("uses equal measured leaf rates without replacing them with fabricated distributions", () => {
    const leafStats: Record<string, Types.DeepHierarchyLeafStats> = {};
    for (const id of ["bill:izipay", "bill:smt", "bill:endatao", "bill:atb", "bill:kashy"]) {
      leafStats[id] = {
        id,
        total: 100,
        success: 95,
        declined: 4,
        instance: 1,
        refund: 0,
        submitted: 0,
        amount: 950,
        avgAmount: 10,
        successRate: 95,
      };
    }
    const bill = buildDeepHierarchy(sampleCanals, leafStats).find((root) => root.id === "bill");
    expect(
      bill?.children
        ?.filter((child) => child.id !== "bill:unattributed")
        .map((child) => child.total),
    ).toEqual([100, 100, 100, 100, 100]);
    expect(bill?.children?.find((child) => child.id === "bill:unattributed")?.total).toBe(503);
  });

  it("formatCurrencyDinars and formatAverageTicket format correctly", () => {
    const cur = formatCurrencyDinars(125345.67);
    expect(cur.full).toContain("TND");
    expect(cur.compact).toContain("TND");

    const avg = formatAverageTicket(52.08);
    expect(avg).toContain("TND");
    expect(avg).toContain("52");
  });

  it("ensures all hierarchy leaves have bounded success rates (0-100%) and sum without drift", () => {
    const roots = buildDeepHierarchy(sampleCanals);
    function checkNode(node: (typeof roots)[0]) {
      expect(node.successRate).toBeGreaterThanOrEqual(0);
      expect(node.successRate).toBeLessThanOrEqual(100);
      expect(node.success).toBeGreaterThanOrEqual(0);
      expect(node.total).toBeGreaterThanOrEqual(0);
      if (node.children && node.children.length > 0) {
        for (const child of node.children) {
          checkNode(child);
        }
      }
    }
    for (const root of roots) {
      checkNode(root);
    }

    const billNode = roots.find((r) => r.id === "bill");
    const kashyLeaf = billNode?.children?.find((c) => c.id === "bill:kashy");
    expect(kashyLeaf).toBeDefined();
    expect(kashyLeaf?.successRate).toBeLessThanOrEqual(100);
  });

  it("buildDeepHierarchy uses real leafStats when provided", () => {
    const mockLeafStats: Record<string, Types.DeepHierarchyLeafStats> = {
      "bill:izipay": {
        total: 500,
        success: 480,
        declined: 15,
        instance: 3,
        refund: 2,
        submitted: 0,
        amount: 60000,
        successRate: 96,
        avgAmount: 125,
      },
      "bill:smt": {
        total: 300,
        success: 290,
        declined: 8,
        instance: 2,
        refund: 0,
        submitted: 0,
        amount: 35000,
        successRate: 96.67,
        avgAmount: 120.69,
      },
    };

    const roots = buildDeepHierarchy(sampleCanals, mockLeafStats);
    const billNode = roots.find((r) => r.id === "bill");
    expect(billNode).toBeDefined();

    const izipayLeaf = billNode?.children?.find((c) => c.id === "bill:izipay");
    expect(izipayLeaf).toBeDefined();
    expect(izipayLeaf?.total).toBe(500);
    expect(izipayLeaf?.success).toBe(480);
    expect(izipayLeaf?.amount).toBe(60000);

    const smtLeaf = billNode?.children?.find((c) => c.id === "bill:smt");
    expect(smtLeaf).toBeDefined();
    expect(smtLeaf?.total).toBe(300);
    expect(smtLeaf?.success).toBe(290);
    expect(smtLeaf?.amount).toBe(35000);
    expect(billNode?.children?.find((child) => child.id === "bill:endatao")?.total).toBe(0);
    expect(billNode?.children?.find((child) => child.id === "bill:unattributed")?.total).toBe(203);
  });

  it("OVERVIEW_LEAF_DEFINITIONS defines all canonical leaf keys", async () => {
    const { OVERVIEW_LEAF_DEFINITIONS } = await import("@/features/telecom/lib/queries");
    expect(OVERVIEW_LEAF_DEFINITIONS["bill:izipay"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["recharge:voix:fixe:ttcash"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["recharge:data:sabba"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["vfp:gen"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["vfp:annul-gen"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["vfp:red"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["vfp:annul-red"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["vfp:other"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["credit:88"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["conv:evoucher:voix"]).toBeDefined();
    expect(OVERVIEW_LEAF_DEFINITIONS["conv:batch:gen"]).toBeDefined();
  });
});
