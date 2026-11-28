import { describe, expect, it, vi } from "vitest";

// ─── Boundary mocks ───────────────────────────────────────────────────────────
// canal-hierarchy.ts imports from canal-groups.ts and report-engine.ts, both of
// which ultimately import report-engine.ts's four IO boundaries. Mock them so
// the module graph resolves without touching real hardware/network/disk (same
// boundary set as tests/features/telecom/lib/canal-groups.test.ts).

vi.mock("@/platform/duckdb/duckdb", () => ({
  runReadOnlyQuery: vi.fn(),
}));

vi.mock("@/platform/duckdb/duckdb-fs", () => ({
  registerLocalDatasetFile: vi.fn(),
}));

vi.mock("@/platform/electron/electron-fs", () => ({
  localDataPath: vi.fn(),
  writeLocalFile: vi.fn(),
}));

vi.mock("@/features/telecom/lib/queries", () => ({
  createTelecomEnrichedView: vi.fn(),
}));

// ─── Module under test ────────────────────────────────────────────────────────
// Import AFTER vi.mock() calls so Vitest hoists the mocks correctly.
import { ALL_VOICE_FIXED, ALL_VOICE_MOBILE } from "@/features/telecom/lib/canal-groups";
import {
  ALL_CANAL_CHANNELS,
  aggregateCanalStatuses,
  CANAL_HIERARCHY,
  CANAL_NODE_BY_ID,
} from "@/features/telecom/lib/canal-hierarchy";
import {
  BILL_PAYMENT_CHANNELS,
  CREDIT_TRANSFER,
  EVOUCHER_ON_DEMAND_GENERATION,
  RECHARGE_DATA_EVOUCHER,
  RECHARGE_DATA_SABBA,
  VOUCHER_CONVERGENT_CARTE_ACTIVATION,
  VOUCHER_CONVERGENT_CARTE_GENERATION,
} from "@/features/telecom/lib/report-engine";
import { SPEC_REFUND_FILTER, SPEC_SUCCESS_FILTER } from "@/features/telecom/lib/status-definitions";

function byId(id: string) {
  return CANAL_HIERARCHY.find((s) => s.id === id);
}

describe("aggregateCanalStatuses", () => {
  it("keeps distinct channels with the same display name separate", () => {
    const first = { name: "MyTT", condition: "BRAND_D = 1" };
    const second = { name: "MyTT", condition: "BRAND_D = 2" };
    const rows = [
      { canal: "MyTT", réussie: 3, instance: 1, annulation: 0, échec: 0, total: 4 },
      { canal: "MyTT", réussie: 8, instance: 0, annulation: 1, échec: 1, total: 10 },
    ];

    const indexedRows = new Map([[first, rows[0]] as const, [second, rows[1]] as const]);
    const { canal: _firstLabel, ...firstStatus } = rows[0];
    const { canal: _secondLabel, ...secondStatus } = rows[1];
    expect(aggregateCanalStatuses([first], indexedRows)).toEqual({
      ...firstStatus,
      annulationGeneration: 0,
      annulationRedemption: 0,
    });
    expect(aggregateCanalStatuses([second], indexedRows)).toEqual({
      ...secondStatus,
      annulationGeneration: 0,
      annulationRedemption: 0,
    });
    expect(aggregateCanalStatuses([first, second], indexedRows)).toEqual({
      réussie: 11,
      instance: 1,
      annulation: 1,
      annulationGeneration: 0,
      annulationRedemption: 0,
      échec: 1,
      total: 14,
    });
  });

  it("sums the two VFP cancellation classes without changing total annulment", () => {
    const channels = CANAL_HIERARCHY.find((section) => section.id === "vfp")?.channels ?? [];
    const rows = new Map([
      [
        channels[1],
        {
          canal: "Annulation suite génération",
          réussie: 0,
          instance: 0,
          annulation: 3,
          échec: 0,
          total: 3,
          annulationGeneration: 3,
          annulationRedemption: 0,
        },
      ],
      [
        channels[3],
        {
          canal: "Annulation suite Redemption",
          réussie: 0,
          instance: 0,
          annulation: 2,
          échec: 0,
          total: 2,
          annulationGeneration: 0,
          annulationRedemption: 2,
        },
      ],
    ]);
    expect(aggregateCanalStatuses(channels, rows)).toEqual({
      réussie: 0,
      instance: 0,
      annulation: 5,
      échec: 0,
      total: 5,
      annulationGeneration: 3,
      annulationRedemption: 2,
    });
  });
});

// ─── Top-level structure ──────────────────────────────────────────────────────

describe("CANAL_HIERARCHY — top-level sections", () => {
  it("has exactly 5 top-level sections in a fixed order", () => {
    expect(CANAL_HIERARCHY.map((s) => s.id)).toEqual(["bill", "recharge", "vfp", "credit", "conv"]);
  });

  it("gives every section a non-empty label, color, and channels array", () => {
    for (const section of CANAL_HIERARCHY) {
      expect(section.label.length).toBeGreaterThan(0);
      expect(section.color.length).toBeGreaterThan(0);
      expect(section.channels.length).toBeGreaterThan(0);
    }
  });

  it("gives every section at least one child (outer ring)", () => {
    for (const section of CANAL_HIERARCHY) {
      expect(section.children?.length ?? 0).toBeGreaterThan(0);
    }
  });
});

// ─── flatSection() sections: bill, credit ─────────────────────────────────────

describe("CANAL_HIERARCHY — flatSection sections (bill, credit)", () => {
  it("bill's top-level channels is the exact BILL_PAYMENT_CHANNELS reference", () => {
    expect(byId("bill")?.channels).toBe(BILL_PAYMENT_CHANNELS);
  });

  it("credit's top-level channels is the exact CREDIT_TRANSFER reference", () => {
    expect(byId("credit")?.channels).toBe(CREDIT_TRANSFER);
  });

  it("bill has one leaf child per channel, each wrapping that single channel", () => {
    const bill = byId("bill");
    expect(bill?.children).toHaveLength(BILL_PAYMENT_CHANNELS.length);
    bill?.children?.forEach((child, i) => {
      expect(child.id).toBe(`bill:${i}`);
      expect(child.label).toBe(BILL_PAYMENT_CHANNELS[i].name);
      expect(child.channels).toEqual([BILL_PAYMENT_CHANNELS[i]]);
      expect(child.channels[0]).toBe(BILL_PAYMENT_CHANNELS[i]);
    });
  });

  it("credit has one leaf child per channel, each wrapping that single channel", () => {
    const credit = byId("credit");
    expect(credit?.children).toHaveLength(CREDIT_TRANSFER.length);
    credit?.children?.forEach((child, i) => {
      expect(child.id).toBe(`credit:${i}`);
      expect(child.label).toBe(CREDIT_TRANSFER[i].name);
      expect(child.channels[0]).toBe(CREDIT_TRANSFER[i]);
    });
  });
});

// ─── recharge section (hand-built groups) ─────────────────────────────────────

describe("CANAL_HIERARCHY — recharge section", () => {
  const recharge = byId("recharge");

  it("has the 4 expected sub-section ids in order", () => {
    expect(recharge?.children?.map((c) => c.id)).toEqual([
      "recharge:voix-fixe",
      "recharge:voix-mobile",
      "recharge:data-sabba",
      "recharge:data-evoucher",
    ]);
  });

  it("wires each sub-section's channels to the exact matching canal-groups/report-engine array", () => {
    const children = recharge?.children ?? [];
    expect(children[0]?.channels).toBe(ALL_VOICE_FIXED);
    expect(children[1]?.channels).toBe(ALL_VOICE_MOBILE);
    expect(children[2]?.channels).toBe(RECHARGE_DATA_SABBA);
    expect(children[3]?.channels).toBe(RECHARGE_DATA_EVOUCHER);
  });

  it("aggregates its top-level channels as the concatenation of its 4 sub-groups, in order", () => {
    expect(recharge?.channels).toEqual([
      ...ALL_VOICE_FIXED,
      ...ALL_VOICE_MOBILE,
      ...RECHARGE_DATA_SABBA,
      ...RECHARGE_DATA_EVOUCHER,
    ]);
  });
});

// ─── vfp section ───────────────────────────────────────────────────────────────

describe("CANAL_HIERARCHY — vfp (Voucher For Payment) section", () => {
  const vfp = byId("vfp");

  it("shows annulation génération and annulation activation as separate slices", () => {
    expect(vfp?.children?.map((c) => [c.id, c.label])).toEqual([
      ["vfp:gen", "Génération"],
      ["vfp:annul-gen", "Annulation suite génération"],
      ["vfp:red", "Rédemption"],
      ["vfp:annul-red", "Annulation suite Redemption"],
      ["vfp:other", "Autres statuts Redemption"],
    ]);
  });

  it("partitions Brand 98 and Brand 100 by status without dropping other statuses", () => {
    const children = vfp?.children ?? [];
    expect(children.map((c) => c.channels)).toEqual(vfp?.channels.map((channel) => [channel]));
    expect(children[0]?.channels[0].condition).toContain("= 98");
    expect(children[1]?.channels[0].condition).toContain("= 98");
    expect(children[1]?.channels[0].condition).toContain(SPEC_REFUND_FILTER);
    expect(children[2]?.channels[0].condition).toContain("= 99");
    expect(children[3]?.channels[0].condition).toContain("= 100");
    expect(children[3]?.channels[0].condition).toContain(SPEC_SUCCESS_FILTER);
    expect(children[4]?.channels[0].condition).toContain("= 100");
    expect(children[4]?.channels[0].condition).toContain("NOT");
  });

  it("includes each disjoint leaf in the matrix query and id lookup", () => {
    expect(ALL_CANAL_CHANNELS).toEqual(expect.arrayContaining(vfp?.channels ?? []));
    for (const child of vfp?.children ?? []) {
      expect(CANAL_NODE_BY_ID.get(child.id)).toBe(child);
    }
  });
});

// ─── conv section ──────────────────────────────────────────────────────────────

describe("CANAL_HIERARCHY — conv (Voucher For Recharge Management) section", () => {
  const conv = byId("conv");

  it("has the 3 expected sub-section ids in order", () => {
    expect(conv?.children?.map((c) => c.id)).toEqual([
      "conv:evoucher",
      "conv:carte-gen",
      "conv:carte-act",
    ]);
  });

  it("wires each sub-section's channels to the matching report-engine array", () => {
    const children = conv?.children ?? [];
    expect(children[0]?.channels).toBe(EVOUCHER_ON_DEMAND_GENERATION);
    expect(children[1]?.channels).toBe(VOUCHER_CONVERGENT_CARTE_GENERATION);
    expect(children[2]?.channels).toBe(VOUCHER_CONVERGENT_CARTE_ACTIVATION);
  });

  it("aggregates its top-level channels as evoucher + carte-gen + carte-act, in order", () => {
    expect(conv?.channels).toEqual([
      ...EVOUCHER_ON_DEMAND_GENERATION,
      ...VOUCHER_CONVERGENT_CARTE_GENERATION,
      ...VOUCHER_CONVERGENT_CARTE_ACTIVATION,
    ]);
  });
});

// ─── ALL_CANAL_CHANNELS ────────────────────────────────────────────────────────

describe("ALL_CANAL_CHANNELS", () => {
  it("is the flat concatenation of every section's channels, in section order", () => {
    const expected = CANAL_HIERARCHY.flatMap((s) => s.channels);
    expect(ALL_CANAL_CHANNELS).toEqual(expected);
    expect(ALL_CANAL_CHANNELS).toHaveLength(expected.length);
  });

  it("includes every bill and credit channel", () => {
    for (const c of [...BILL_PAYMENT_CHANNELS, ...CREDIT_TRANSFER]) {
      expect(ALL_CANAL_CHANNELS).toContain(c);
    }
  });
});

// ─── CANAL_NODE_BY_ID ──────────────────────────────────────────────────────────

describe("CANAL_NODE_BY_ID", () => {
  it("maps every top-level section id to that exact section object", () => {
    for (const section of CANAL_HIERARCHY) {
      expect(CANAL_NODE_BY_ID.get(section.id)).toBe(section);
    }
  });

  it("maps every child id to that exact child object", () => {
    for (const section of CANAL_HIERARCHY) {
      for (const child of section.children ?? []) {
        expect(CANAL_NODE_BY_ID.get(child.id)).toBe(child);
      }
    }
  });

  it("has exactly one entry per section plus one per child (no id collisions)", () => {
    const childCount = CANAL_HIERARCHY.reduce((sum, s) => sum + (s.children?.length ?? 0), 0);
    expect(CANAL_NODE_BY_ID.size).toBe(CANAL_HIERARCHY.length + childCount);
  });

  it("returns undefined for an id that does not exist anywhere in the hierarchy", () => {
    expect(CANAL_NODE_BY_ID.get("does-not-exist")).toBeUndefined();
  });
});
