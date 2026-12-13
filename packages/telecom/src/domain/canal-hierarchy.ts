/**
 * Canal hierarchy for the interactive sunburst explorer.
 *
 * Mirrors the CL1 → CL2/CL3 structure rendered in the Canaux tab as a two-level
 * tree the sunburst can draw and drill: the inner ring is the five top-level
 * sections (Bill Payment, Recharge, …), the outer ring their sub-sections. Every
 * node carries the exact `ChannelDef[]` it covers, so clicking a slice can query
 * that node's status breakdown (Réussie / Instance / Annulation / Échec) without
 * re-deriving which channels belong to it.
 */

import { ALL_VOICE_FIXED, ALL_VOICE_MOBILE } from "./canal-groups";
import { refillArray } from "./live-refill";
import {
  BILL_PAYMENT_CHANNELS,
  type ChannelDef,
  CREDIT_TRANSFER,
  EVOUCHER_ON_DEMAND_DATA,
  EVOUCHER_ON_DEMAND_GENERATION,
  EVOUCHER_ON_DEMAND_VOIX,
  RECHARGE_DATA_EVOUCHER,
  RECHARGE_DATA_SABBA,
  RECHARGE_VOICE_FIXED_TTCASH,
  RECHARGE_VOICE_FIXED_VOUCHER,
  RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER,
  RECHARGE_VOICE_FIXED_VOUCHER_LEGACY,
  RECHARGE_VOICE_FIXED_VOUCHER_TBT,
  RECHARGE_VOICE_MOBILE_TTCASH,
  RECHARGE_VOICE_MOBILE_VOUCHER,
  RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER,
  RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY,
  RECHARGE_VOICE_MOBILE_VOUCHER_TBT,
  VOUCHER_CONVERGENT_CARTE_ACTIVATION,
  VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
  VOUCHER_CONVERGENT_CARTE_GENERATION,
  VOUCHER_CONVERGENT_CARTE_REFUND,
  VOUCHER_FOR_PAYMENT,
} from "./report-engine";
import {
  SPEC_REFUND_FILTER,
  SPEC_SUCCESS_FILTER,
  VOUCHER_PAYMENT_STATUS_LABELS,
  voucherPaymentStatusPredicates,
} from "./status-definitions";
import { SPEC_CATEGORY_LABELS } from "./telecom-spec-default";
import type { SpecChStatusRow } from "./types";

export interface CanalNode {
  /** Stable id used for selection + lookup. */
  id: string;
  label: string;
  /** Slice colour (vivid for sections, lighter for sub-sections). */
  color: string;
  /** Every channel covered by this node (used for the status query). */
  channels: ChannelDef[];
  children?: CanalNode[];
}

const leafNode = (id: string, label: string, color: string, channels: ChannelDef[]): CanalNode => ({
  id,
  label,
  color,
  channels,
});

/** Aggregate by channel definition identity: display names recur across sections. */
export function aggregateCanalStatuses(
  channels: ChannelDef[],
  statusByChannel: ReadonlyMap<ChannelDef, SpecChStatusRow>,
) {
  const total = {
    réussie: 0,
    instance: 0,
    annulation: 0,
    annulationGeneration: 0,
    annulationRedemption: 0,
    échec: 0,
    total: 0,
  };
  for (const channel of channels) {
    const row = statusByChannel.get(channel);
    if (!row) continue;
    total.réussie += row.réussie;
    total.instance += row.instance;
    total.annulation += row.annulation;
    total.échec += row.échec;
    total.total += row.total;
    total.annulationGeneration += row.annulationGeneration ?? 0;
    total.annulationRedemption += row.annulationRedemption ?? 0;
  }
  return total;
}

/** Builds the sunburst and drill-down trees from the engine channel lists. */
function buildHierarchy() {
  // Voucher For Payment cancellation slices are status-specific. Keep all source statuses in
  // one of these disjoint channels so the sunburst total still matches VFP volume.
  const vfpRefund = `COALESCE(${SPEC_REFUND_FILTER}, FALSE)`;
  const vfpSuccess = `COALESCE(${SPEC_SUCCESS_FILTER}, FALSE)`;
  const voucherStatus = voucherPaymentStatusPredicates(vfpSuccess, vfpRefund);
  const VFP_STATUS_CHANNELS: ChannelDef[] = [
    {
      name: `${SPEC_CATEGORY_LABELS.voucherForPayment} Génération`,
      condition: `${VOUCHER_FOR_PAYMENT[0]?.condition ?? "FALSE"} AND NOT (${vfpRefund})`,
    },
    {
      name: VOUCHER_PAYMENT_STATUS_LABELS.annulationGeneration,
      condition: voucherStatus.annulationGeneration,
    },
    ...VOUCHER_FOR_PAYMENT.slice(1, 2),
    {
      name: VOUCHER_PAYMENT_STATUS_LABELS.annulationRedemption,
      condition: voucherStatus.annulationRedemption,
    },
    {
      name: "Autres statuts Redemption",
      condition: `${VOUCHER_FOR_PAYMENT[2]?.condition ?? "FALSE"} AND NOT (${vfpSuccess})`,
    },
  ];

  const VFP_STATUS_LEAVES = [
    leafNode("vfp:gen", "Génération", "#22d3ee", [VFP_STATUS_CHANNELS[0]]),
    leafNode("vfp:annul-gen", VOUCHER_PAYMENT_STATUS_LABELS.annulationGeneration, "#38bdf8", [
      VFP_STATUS_CHANNELS[1],
    ]),
    leafNode("vfp:red", "Rédemption", "#a5f3fc", [VFP_STATUS_CHANNELS[2]]),
    leafNode("vfp:annul-red", VOUCHER_PAYMENT_STATUS_LABELS.annulationRedemption, "#cffafe", [
      VFP_STATUS_CHANNELS[3],
    ]),
    leafNode("vfp:other", "Autres statuts Redemption", "#e0faff", [VFP_STATUS_CHANNELS[4]]),
  ];

  /** Build a flat section (no sub-groups) whose outer ring is its individual canals. */
  function flatSection(
    id: string,
    label: string,
    color: string,
    lighter: string,
    channels: ChannelDef[],
  ): CanalNode {
    return {
      id,
      label,
      color,
      channels,
      children: channels.map((c, i) => leafNode(`${id}:${i}`, c.name, lighter, [c])),
    };
  }

  const CANAL_HIERARCHY: CanalNode[] = [
    flatSection(
      "bill",
      SPEC_CATEGORY_LABELS.billPayment,
      "#3b82f6",
      "#93c5fd",
      BILL_PAYMENT_CHANNELS,
    ),
    {
      id: "recharge",
      label: SPEC_CATEGORY_LABELS.recharge,
      color: "#10b981",
      channels: [
        ...ALL_VOICE_FIXED,
        ...ALL_VOICE_MOBILE,
        ...RECHARGE_DATA_SABBA,
        ...RECHARGE_DATA_EVOUCHER,
      ],
      children: [
        leafNode("recharge:voix-fixe", "Voix Fixe", "#34d399", ALL_VOICE_FIXED),
        leafNode("recharge:voix-mobile", "Voix Mobile", "#6ee7b7", ALL_VOICE_MOBILE),
        leafNode("recharge:data-sabba", "DATA Sabba", "#5eead4", RECHARGE_DATA_SABBA),
        leafNode("recharge:data-evoucher", "DATA Evoucher", "#99f6e4", RECHARGE_DATA_EVOUCHER),
      ],
    },
    {
      id: "vfp",
      label: SPEC_CATEGORY_LABELS.voucherForPayment,
      color: "#06b6d4",
      channels: VFP_STATUS_CHANNELS,
      children: VFP_STATUS_LEAVES,
    },
    flatSection(
      "credit",
      SPEC_CATEGORY_LABELS.creditTransfer,
      "#f97316",
      "#fdba74",
      CREDIT_TRANSFER,
    ),
    {
      id: "conv",
      label: SPEC_CATEGORY_LABELS.voucherForRechargeManagement,
      color: "#a855f7",
      channels: [
        ...EVOUCHER_ON_DEMAND_GENERATION,
        ...VOUCHER_CONVERGENT_CARTE_GENERATION,
        ...VOUCHER_CONVERGENT_CARTE_ACTIVATION,
      ],
      children: [
        leafNode("conv:evoucher", "Evoucher Génération", "#c084fc", EVOUCHER_ON_DEMAND_GENERATION),
        leafNode(
          "conv:carte-gen",
          "Carte Génération",
          "#d8b4fe",
          VOUCHER_CONVERGENT_CARTE_GENERATION,
        ),
        leafNode(
          "conv:carte-act",
          "Carte Activation",
          "#e9d5ff",
          VOUCHER_CONVERGENT_CARTE_ACTIVATION,
        ),
      ],
    },
  ];

  /** Every channel across the whole hierarchy (for the "Tous les canaux" root view). */
  const ALL_CANAL_CHANNELS: ChannelDef[] = CANAL_HIERARCHY.flatMap((s) => s.channels);

  /** Flat id → node lookup for both rings. */
  const CANAL_NODE_BY_ID: Map<string, CanalNode> = (() => {
    const map = new Map<string, CanalNode>();
    for (const section of CANAL_HIERARCHY) {
      map.set(section.id, section);
      for (const child of section.children ?? []) map.set(child.id, child);
    }
    return map;
  })();

  /**
   * Multi-level canal hierarchy by product category (Bill Payment, Recharge, Voucher, etc.).
   * Supports arbitrary nested drill-down:
   *   Niveau 2 (Catégorie) → Niveau 3 (Sous-canal) → Niveau 4 (Sous-sous-canal)
   *   → Niveau 5 (Sous-sous-sous-canal) → Niveau Détail (Canaux individuels).
   */
  const DEEP_CANAL_HIERARCHY: CanalNode[] = [
    flatSection(
      "bill",
      SPEC_CATEGORY_LABELS.billPayment,
      "#3b82f6",
      "#93c5fd",
      BILL_PAYMENT_CHANNELS,
    ),
    {
      id: "recharge",
      label: SPEC_CATEGORY_LABELS.recharge,
      color: "#10b981",
      channels: [
        ...ALL_VOICE_FIXED,
        ...ALL_VOICE_MOBILE,
        ...RECHARGE_DATA_SABBA,
        ...RECHARGE_DATA_EVOUCHER,
      ],
      children: [
        {
          id: "recharge:voix",
          label: "Voix",
          color: "#34d399",
          channels: [...ALL_VOICE_FIXED, ...ALL_VOICE_MOBILE],
          children: [
            {
              id: "recharge:voix:fixe",
              label: "Lignes Fixes",
              color: "#6ee7b7",
              channels: ALL_VOICE_FIXED,
              children: [
                leafNode(
                  "recharge:voix:fixe:ttcash",
                  "Par TTCASH (etopup)",
                  "#a7f3d0",
                  RECHARGE_VOICE_FIXED_TTCASH,
                ),
                leafNode(
                  "recharge:voix:fixe:voucher",
                  "Par Voucher",
                  "#d1fae5",
                  RECHARGE_VOICE_FIXED_VOUCHER,
                ),
                leafNode(
                  "recharge:voix:fixe:voucher:evoucher",
                  "Evoucher On Demand",
                  "#a6e3a1",
                  RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER,
                ),
                leafNode(
                  "recharge:voix:fixe:voucher:legacy",
                  "Legacy Voucher",
                  "#f9e2af",
                  RECHARGE_VOICE_FIXED_VOUCHER_LEGACY,
                ),
                leafNode(
                  "recharge:voix:fixe:voucher:tbt",
                  "TBT Voucher",
                  "#cba6f7",
                  RECHARGE_VOICE_FIXED_VOUCHER_TBT,
                ),
              ],
            },
            {
              id: "recharge:voix:mobile",
              label: "Lignes Mobiles",
              color: "#a7f3d0",
              channels: ALL_VOICE_MOBILE,
              children: [
                leafNode(
                  "recharge:voix:mobile:ttcash",
                  "Par TTCASH (etopup)",
                  "#6ee7b7",
                  RECHARGE_VOICE_MOBILE_TTCASH,
                ),
                leafNode(
                  "recharge:voix:mobile:voucher",
                  "Par Voucher",
                  "#34d399",
                  RECHARGE_VOICE_MOBILE_VOUCHER,
                ),
                leafNode(
                  "recharge:voix:mobile:voucher:legacy",
                  "Legacy Voucher",
                  "#f9e2af",
                  RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY,
                ),
                leafNode(
                  "recharge:voix:mobile:voucher:tbt",
                  "TBT Voucher",
                  "#cba6f7",
                  RECHARGE_VOICE_MOBILE_VOUCHER_TBT,
                ),
                leafNode(
                  "recharge:voix:mobile:voucher:evoucher",
                  "Evoucher On Demand",
                  "#a6e3a1",
                  RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER,
                ),
              ],
            },
          ],
        },
        {
          id: "recharge:data",
          label: "DATA",
          color: "#5eead4",
          channels: [...RECHARGE_DATA_SABBA, ...RECHARGE_DATA_EVOUCHER],
          children: [
            leafNode(
              "recharge:data:sabba",
              "Internet Sabba (électronique)",
              "#99f6e4",
              RECHARGE_DATA_SABBA,
            ),
            leafNode("recharge:data:evoucher", "Evoucher DATA", "#ccfbf1", RECHARGE_DATA_EVOUCHER),
          ],
        },
      ],
    },
    {
      id: "vfp",
      label: SPEC_CATEGORY_LABELS.voucherForPayment,
      color: "#06b6d4",
      channels: VFP_STATUS_CHANNELS,
      children: [
        {
          id: "vfp:generation",
          label: "Génération et annulation",
          color: "#22d3ee",
          channels: VFP_STATUS_CHANNELS.slice(0, 2),
          children: VFP_STATUS_LEAVES.slice(0, 2),
        },
        {
          id: "vfp:red-remb",
          label: "Rédemption et annulation",
          color: "#67e8f9",
          channels: VFP_STATUS_CHANNELS.slice(2),
          children: VFP_STATUS_LEAVES.slice(2),
        },
      ],
    },
    flatSection(
      "credit",
      SPEC_CATEGORY_LABELS.creditTransfer,
      "#f97316",
      "#fdba74",
      CREDIT_TRANSFER,
    ),
    {
      id: "conv",
      label: SPEC_CATEGORY_LABELS.voucherForRechargeManagement,
      color: "#a855f7",
      channels: [
        ...EVOUCHER_ON_DEMAND_GENERATION,
        ...VOUCHER_CONVERGENT_CARTE_GENERATION,
        ...VOUCHER_CONVERGENT_CARTE_ACTIVATION,
      ],
      children: [
        {
          id: "conv:evoucher",
          label: "Evoucher on Demand (Génération)",
          color: "#c084fc",
          channels: EVOUCHER_ON_DEMAND_GENERATION,
          children: [
            leafNode("conv:evoucher:voix", "Voix", "#d8b4fe", EVOUCHER_ON_DEMAND_VOIX),
            leafNode("conv:evoucher:data", "DATA", "#e9d5ff", EVOUCHER_ON_DEMAND_DATA),
          ],
        },
        {
          id: "conv:batch",
          label: "Voucher Par Batch (Carte & Ticket)",
          color: "#d8b4fe",
          channels: [
            ...VOUCHER_CONVERGENT_CARTE_GENERATION,
            ...VOUCHER_CONVERGENT_CARTE_ACTIVATION,
          ],
          children: [
            leafNode(
              "conv:batch:gen",
              "Génération",
              "#e9d5ff",
              VOUCHER_CONVERGENT_CARTE_GENERATION,
            ),
            {
              id: "conv:batch:act-remb",
              label: "Activation & Annulation",
              color: "#f3e8ff",
              channels: VOUCHER_CONVERGENT_CARTE_ACTIVATION,
              children: [
                leafNode(
                  "conv:batch:act",
                  "Activation des cartes de recharge convergente (Brand 163)",
                  "#f5d0fe",
                  VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
                ),
                leafNode(
                  "conv:batch:ann",
                  "Annulation suite Activation (Brand 167)",
                  "#fae8ff",
                  VOUCHER_CONVERGENT_CARTE_REFUND,
                ),
              ],
            },
          ],
        },
      ],
    },
  ];

  /** Recursive lookup map for DEEP_CANAL_HIERARCHY covering all levels */
  const DEEP_CANAL_NODE_BY_ID: Map<string, CanalNode> = (() => {
    const map = new Map<string, CanalNode>();
    function register(node: CanalNode) {
      map.set(node.id, node);
      for (const child of node.children ?? []) {
        register(child);
      }
    }
    for (const section of DEEP_CANAL_HIERARCHY) {
      register(section);
    }
    return map;
  })();

  return {
    VFP_STATUS_CHANNELS,
    CANAL_HIERARCHY,
    ALL_CANAL_CHANNELS,
    CANAL_NODE_BY_ID,
    DEEP_CANAL_HIERARCHY,
    DEEP_CANAL_NODE_BY_ID,
  };
}

const hierarchy = buildHierarchy();

export const VFP_STATUS_CHANNELS: ChannelDef[] = hierarchy.VFP_STATUS_CHANNELS;
export const CANAL_HIERARCHY: CanalNode[] = hierarchy.CANAL_HIERARCHY;
export const ALL_CANAL_CHANNELS: ChannelDef[] = hierarchy.ALL_CANAL_CHANNELS;
export const CANAL_NODE_BY_ID: Map<string, CanalNode> = hierarchy.CANAL_NODE_BY_ID;
export const DEEP_CANAL_HIERARCHY: CanalNode[] = hierarchy.DEEP_CANAL_HIERARCHY;
export const DEEP_CANAL_NODE_BY_ID: Map<string, CanalNode> = hierarchy.DEEP_CANAL_NODE_BY_ID;

/** Rebuilds every canal tree in place after the engine follows a new spec. */
export function rebuildCanalHierarchy(): void {
  const next = buildHierarchy();
  refillArray(VFP_STATUS_CHANNELS, next.VFP_STATUS_CHANNELS);
  refillArray(CANAL_HIERARCHY, next.CANAL_HIERARCHY);
  refillArray(ALL_CANAL_CHANNELS, next.ALL_CANAL_CHANNELS);
  CANAL_NODE_BY_ID.clear();
  for (const [id, node] of next.CANAL_NODE_BY_ID) {
    CANAL_NODE_BY_ID.set(id, node);
  }
  refillArray(DEEP_CANAL_HIERARCHY, next.DEEP_CANAL_HIERARCHY);
  DEEP_CANAL_NODE_BY_ID.clear();
  for (const [id, node] of next.DEEP_CANAL_NODE_BY_ID) {
    DEEP_CANAL_NODE_BY_ID.set(id, node);
  }
}
