import { type ChannelGroup, COMPARE_GROUPS } from "@/features/telecom/lib/canal-groups";
import {
  DEEP_CANAL_HIERARCHY,
  DEEP_CANAL_NODE_BY_ID,
} from "@/features/telecom/lib/canal-hierarchy";
import { buildCanalCompareBarOption } from "@/features/telecom/lib/chart-options";
import { fmtAmount, fmtN } from "@/features/telecom/lib/format";
import type { SpecChRow } from "@/features/telecom/lib/queries";

export const LEVEL_PRESETS: Array<{ id: string; label: string; groups: ChannelGroup[] }> = [
  {
    id: "default",
    label: "Groupes de la page (13)",
    groups: COMPARE_GROUPS,
  },
  {
    id: "l2",
    label: "Catégories",
    groups: DEEP_CANAL_HIERARCHY.map((node) => ({
      label: node.label,
      channels: node.channels,
      color: node.color,
    })),
  },
  {
    id: "l3",
    label: "Types de produits",
    groups: [
      {
        label: "Recharge Voix",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix")?.channels ?? [],
        color: "#34d399",
      },
      {
        label: "Recharge DATA",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:data")?.channels ?? [],
        color: "#5eead4",
      },
      {
        label: "Evoucher on Demand",
        channels: DEEP_CANAL_NODE_BY_ID.get("conv:evoucher")?.channels ?? [],
        color: "#c084fc",
      },
      {
        label: "Voucher Par Batch",
        channels: DEEP_CANAL_NODE_BY_ID.get("conv:batch")?.channels ?? [],
        color: "#d8b4fe",
      },
    ],
  },
  {
    id: "l4",
    label: "Lignes bénéficiaires",
    groups: [
      {
        label: "Lignes Fixes (Voix)",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:fixe")?.channels ?? [],
        color: "#6ee7b7",
      },
      {
        label: "Lignes Mobiles (Voix)",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:mobile")?.channels ?? [],
        color: "#a7f3d0",
      },
      {
        label: "Internet Sabba (DATA)",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:data:sabba")?.channels ?? [],
        color: "#99f6e4",
      },
      {
        label: "Evoucher DATA",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:data:evoucher")?.channels ?? [],
        color: "#ccfbf1",
      },
    ],
  },
  {
    id: "l5",
    label: "Produits",
    groups: [
      {
        label: "Fixe par TTCASH",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:fixe:ttcash")?.channels ?? [],
        color: "#a7f3d0",
      },
      {
        label: "Fixe par Voucher",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:fixe:voucher")?.channels ?? [],
        color: "#d1fae5",
      },
      {
        label: "Mobile par TTCASH",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:mobile:ttcash")?.channels ?? [],
        color: "#6ee7b7",
      },
      {
        label: "Mobile par Voucher",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:mobile:voucher")?.channels ?? [],
        color: "#34d399",
      },
    ],
  },
  {
    id: "l5-vouchers",
    label: "Sous-types Vouchers",
    groups: [
      {
        label: "Fixe — Evoucher On Demand",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:fixe:voucher:evoucher")?.channels ?? [],
        color: "#a6e3a1",
      },
      {
        label: "Fixe — Legacy Voucher",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:fixe:voucher:legacy")?.channels ?? [],
        color: "#f9e2af",
      },
      {
        label: "Fixe — TBT Voucher",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:fixe:voucher:tbt")?.channels ?? [],
        color: "#cba6f7",
      },
      {
        label: "Mobile — Legacy Voucher",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:mobile:voucher:legacy")?.channels ?? [],
        color: "#fab387",
      },
      {
        label: "Mobile — TBT Voucher",
        channels: DEEP_CANAL_NODE_BY_ID.get("recharge:voix:mobile:voucher:tbt")?.channels ?? [],
        color: "#eba0ac",
      },
      {
        label: "Mobile — Evoucher On Demand",
        channels:
          DEEP_CANAL_NODE_BY_ID.get("recharge:voix:mobile:voucher:evoucher")?.channels ?? [],
        color: "#89dceb",
      },
    ],
  },
];

export interface CanalCompareResult {
  label: string;
  nombre: number;
  montant: number;
  activeCount: number;
  color: string;
}

export function toCanalCompareResult(
  group: ChannelGroup,
  result: { rows: SpecChRow[]; total: SpecChRow },
): CanalCompareResult {
  return {
    label: group.label,
    nombre: result.total.nombre,
    montant: result.total.montant,
    activeCount: result.rows.filter((row) => row.nombre > 0).length,
    color: group.color ?? "#89b4fa",
  };
}

export function presentCanalComparePanel(results: CanalCompareResult[] | null) {
  return {
    metrics: results ? buildCanalCompareMetrics(results) : [],
    barOption: results ? buildCanalCompareBarOption(results) : null,
  };
}

export function buildCanalCompareMetrics(results: CanalCompareResult[]) {
  return [
    { key: "nombre" as const, label: "Transactions", format: fmtN },
    { key: "montant" as const, label: "Montant (DT)", format: fmtAmount },
  ].map(({ key, label, format }) => {
    const max = Math.max(...results.map((row) => row[key]), 1);
    return {
      key,
      label,
      rows: [...results]
        .sort((a, b) => b[key] - a[key])
        .map((row, rank) => ({
          label: row.label,
          color: row.color,
          formattedValue: format(row[key]),
          barWidth: `${(row[key] / max) * 100}%`,
          isLeader: rank === 0,
        })),
    };
  });
}
