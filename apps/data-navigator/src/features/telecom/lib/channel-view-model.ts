import type { SpecUnitAmountResult } from "@/features/telecom/types";
import {
  aggregateCanalStatuses,
  CANAL_HIERARCHY,
  type CanalNode,
  DEEP_CANAL_HIERARCHY,
  DEEP_CANAL_NODE_BY_ID,
} from "./canal-hierarchy";
import { chartTheme } from "./chart-options";
import { fmtAmount, fmtN } from "./format";
import type { SpecChRow, SpecChStatusRow } from "./queries";
import type { ChannelDef } from "./report-engine";
import { SEMANTIC_TO_CATEGORY } from "./status-definitions";
import {
  getCancellationSegments,
  SPEC_STATUS_VISUALS,
  slaSuccessRateTextClass,
  statusColumnsForRows,
  sumSpecStatusRows,
} from "./status-presentation";
import { calculateSuccessRate } from "./telecom-math";

export interface ChannelFilterGroup {
  label: string;
  options: { value: string; label: string }[];
}

interface SunburstNode {
  name: string;
  value: number;
  nodeId: string;
  itemStyle: { color: string };
  children?: SunburstNode[];
}

export const FILTER_STATUS_OPTIONS = [...Object.values(SEMANTIC_TO_CATEGORY), "OTHER"];

/** The filter and explorer read the same hierarchy and labels. */
export const CHANNEL_FILTER_GROUPS: ChannelFilterGroup[] = (() => {
  const groups = [
    { label: "Catégories de produits", options: [] as ChannelFilterGroup["options"] },
    { label: "Types de produits", options: [] as ChannelFilterGroup["options"] },
    { label: "Lignes bénéficiaires", options: [] as ChannelFilterGroup["options"] },
    { label: "Produits et canaux", options: [] as ChannelFilterGroup["options"] },
  ];
  const seen = new Set<string>();
  const visit = (node: CanalNode, depth: number, parentLabel = "") => {
    if (!seen.has(node.id)) {
      seen.add(node.id);
      groups[Math.min(depth, groups.length - 1)].options.push({
        value: node.id,
        label: parentLabel && depth >= 3 ? `${parentLabel} · ${node.label}` : node.label,
      });
    }
    for (const child of node.children ?? []) visit(child, depth + 1, node.label);
  };
  for (const section of DEEP_CANAL_HIERARCHY) visit(section, 0);
  return groups.filter((group) => group.options.length > 0);
})();

export function channelNodeLevelLabel(node: CanalNode | null): string | null {
  if (!node) return null;
  const visit = (nodes: CanalNode[], depth: number): number | null => {
    for (const candidate of nodes) {
      if (candidate.id === node.id) return depth;
      const childDepth = visit(candidate.children ?? [], depth + 1);
      if (childDepth !== null) return childDepth;
    }
    return null;
  };
  return ["Catégorie", "Type de produit", "Ligne", "Produit", "Canal"][
    Math.min(visit(DEEP_CANAL_HIERARCHY, 0) ?? 4, 4)
  ];
}

export function presentChannelVolumeRows(rows: SpecChRow[], maxNombre: number) {
  return rows.map((row) => ({
    ...row,
    volumeBarPct: maxNombre > 0 ? (row.nombre / maxNombre) * 100 : 0,
  }));
}

export function channelTablePresentation(data: { rows: SpecChRow[]; total: SpecChRow } | null) {
  const sorted = [...(data?.rows ?? [])].sort((a, b) => b.nombre - a.nombre);
  const activeRows = sorted.filter((row) => row.nombre > 0);
  const total = data?.total.nombre ?? 0;
  return {
    sorted,
    displayRows: activeRows.length > 0 ? activeRows : sorted,
    maxNombre: Math.max(1, ...sorted.map((row) => row.nombre)),
    activeChannels: activeRows.length,
    topChannel: sorted[0],
    top3Share:
      total > 0 ? (sorted.slice(0, 3).reduce((sum, row) => sum + row.nombre, 0) / total) * 100 : 0,
    hasData: total > 0,
    rowByName: new Map((data?.rows ?? []).map((row) => [row.canal, row])),
  };
}

export function specChannelTableViewModel(
  data: { rows: SpecChRow[]; total: SpecChRow } | null,
  statusData: SpecChStatusRow[] | null,
) {
  const table = channelTablePresentation(data);
  const statusPresentation = channelStatusPresentation(statusData);
  const { sorted, displayRows, maxNombre, rowByName } = table;
  return {
    ...table,
    statusPresentation,
    statusTotals: statusPresentation.totals,
    channelBarOption: data ? buildSpecChannelBarOption(data, displayRows, rowByName) : null,
    statusDonutOption: buildSpecChannelStatusDonutOption(statusPresentation),
    volumeRows: presentChannelVolumeRows(sorted, maxNombre),
  };
}

export function channelStatusPresentation(rows: SpecChStatusRow[] | null) {
  const columns = statusColumnsForRows(rows);
  const totals = rows ? sumSpecStatusRows(rows) : null;
  const successRate = totals ? calculateSuccessRate(totals.réussie, totals.total) : 0;
  const slices = totals
    ? columns
        .map((column) => ({
          name: column.label,
          value: totals[column.key],
          color: SPEC_STATUS_VISUALS[column.label]?.chart ?? "#94a3b8",
        }))
        .filter((slice) => slice.value > 0)
    : [];
  return { columns, totals, successRate, slices };
}

export function channelExplorerPresentation(rows: SpecChStatusRow[] | null, selectedId: string) {
  if (!rows) return null;
  const statusByChannel = new Map<ChannelDef, SpecChStatusRow>();
  const allChannels = CANAL_HIERARCHY.flatMap((section) => section.channels);
  rows.forEach((row, index) => {
    const channel = allChannels[index];
    if (channel) statusByChannel.set(channel, row);
  });
  const aggregate = (channels: ChannelDef[]) => aggregateCanalStatuses(channels, statusByChannel);
  const selectedNode = DEEP_CANAL_NODE_BY_ID.get(selectedId);
  const status = aggregate(selectedNode?.channels ?? allChannels);
  const leafValues: Record<string, number> = {};
  for (const section of CANAL_HIERARCHY) {
    for (const leaf of section.children ?? [section])
      leafValues[leaf.id] = aggregate(leaf.channels).total;
  }
  const mapNode = (node: CanalNode): SunburstNode => {
    const children = (node.children ?? []).map(mapNode).filter((child) => child.value > 0);
    return {
      name: node.label,
      value: children.length
        ? children.reduce((sum, child) => sum + child.value, 0)
        : aggregate(node.channels).total,
      nodeId: node.id,
      itemStyle: { color: node.color },
      children: children.length ? children : undefined,
    };
  };
  const syntheticData = CANAL_HIERARCHY.map((section) => {
    const children = (section.children ?? [])
      .map((child) => ({
        name: child.label,
        value: leafValues[child.id] ?? 0,
        nodeId: child.id,
        itemStyle: { color: child.color },
      }))
      .filter((child) => child.value > 0);
    return {
      name: section.label,
      value: children.reduce((sum, child) => sum + child.value, 0),
      nodeId: section.id,
      itemStyle: { color: section.color },
      children: children.length ? children : undefined,
    };
  }).filter((section) => section.value > 0);
  const statusItems = [
    {
      key: "réussie",
      label: "Réussie",
      value: status.réussie,
      percentage: calculateSuccessRate(status.réussie, status.total),
    },
    {
      key: "instance",
      label: "Instance",
      value: status.instance,
      percentage: calculateSuccessRate(status.instance, status.total),
    },
    ...getCancellationSegments(status).map((segment) => ({
      key: segment.key,
      label: segment.label,
      value: segment.count,
      percentage: segment.percentage,
    })),
    {
      key: "échec",
      label: "Échec",
      value: status.échec,
      percentage: calculateSuccessRate(status.échec, status.total),
    },
  ];
  return {
    selectedNode,
    selectedLabel: selectedNode?.label ?? "Tous les canaux",
    selectedLevelLabel: channelNodeLevelLabel(selectedNode ?? null),
    status,
    statusItems,
    successRate: calculateSuccessRate(status.réussie, status.total),
    successRateClass: slaSuccessRateTextClass(calculateSuccessRate(status.réussie, status.total)),
    syntheticData,
    deepData: DEEP_CANAL_HIERARCHY.map(mapNode).filter((node) => node.value > 0),
  };
}

export const CANAL_EXPLORER_STATUS_COLORS: Record<string, string> = {
  réussie: "#22c55e",
  instance: "#f59e0b",
  annulation: "#8b5cf6",
  annulationGeneration: "#0284c7",
  annulationRedemption: "#7c3aed",
  échec: "#ef4444",
};

export function presentCanalExplorerStatusItems(
  items: Array<{ key: string; label: string; value: number; percentage: number }>,
) {
  return items.map((item) => ({
    ...item,
    color: CANAL_EXPLORER_STATUS_COLORS[item.key] ?? "#94a3b8",
  }));
}

export function canalSunburstExplorerViewModel(
  statusRows: SpecChStatusRow[] | null,
  selectedId: string,
  viewMode: "deep" | "synthetic",
  themeClass: "light" | "dark",
) {
  const explorer = channelExplorerPresentation(statusRows, selectedId);
  if (!explorer) {
    return {
      explorer: null,
      option: buildCanalSunburstExplorerOption({
        activeData: [],
        isDeep: viewMode === "deep",
        isDark: themeClass === "dark",
      }),
      statusItems: [],
      successRate: 0,
    };
  }
  const activeData = viewMode === "deep" ? explorer.deepData : explorer.syntheticData;
  return {
    explorer,
    option: buildCanalSunburstExplorerOption({
      activeData,
      isDeep: viewMode === "deep",
      isDark: themeClass === "dark",
    }),
    statusItems: presentCanalExplorerStatusItems(explorer.statusItems),
    successRate: explorer.successRate,
  };
}

export const CANAL_SUNBURST_ROOT_ID = "__all__";

export function buildSpecChannelBarOption(
  data: { rows: SpecChRow[]; total: SpecChRow },
  displayRows: SpecChRow[],
  rowByName: Map<string, SpecChRow>,
) {
  if (data.total.nombre === 0 || displayRows.length === 0) return null;
  const t = chartTheme();

  return {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "axis",
      backgroundColor: t.tooltipBg,
      borderColor: t.tooltipBorder,
      textStyle: { color: t.tooltipText, fontSize: 11 },
      axisPointer: { type: "shadow" },
      formatter: (params: Array<{ name: string; value: number }>) => {
        const p = params[0];
        if (!p) return "";
        const row = rowByName.get(p.name);
        const pct =
          data.total.nombre > 0 ? ((p.value / data.total.nombre) * 100).toFixed(1) : "0.0";
        return `<b>${p.name}</b><br/>Transactions : <b>${fmtN(p.value)}</b> (${pct}%)<br/>Montant : <b>${fmtAmount(row?.montant ?? 0)} DT</b>`;
      },
    },
    grid: { left: 8, right: 48, top: 10, bottom: 8, containLabel: true },
    xAxis: {
      type: "value",
      axisLabel: { color: t.axisDim, fontSize: 9 },
      splitLine: { lineStyle: { color: t.splitLine } },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: "category",
      data: displayRows.map((r) => r.canal),
      axisLabel: { color: t.axisFg, fontSize: 10, width: 85, overflow: "truncate" },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    series: [
      {
        name: "Transactions",
        type: "bar",
        data: displayRows.map((r) => ({
          value: r.nombre,
          itemStyle: {
            color:
              r.nombre === 0
                ? t.neutralBar
                : {
                    type: "linear",
                    x: 0,
                    y: 0,
                    x2: 1,
                    y2: 0,
                    colorStops: [
                      { offset: 0, color: t.primary },
                      { offset: 1, color: t.ai },
                    ],
                  },
            borderRadius: [0, 4, 4, 0],
          },
        })),
        barMaxWidth: 16,
        label: {
          show: true,
          position: "right",
          color: t.legendText,
          fontSize: 9,
          formatter: (p: { value: number }) => (p.value > 0 ? fmtN(p.value) : ""),
        },
      },
    ],
  };
}

export function buildSpecChannelStatusDonutOption(
  presentation: ReturnType<typeof channelStatusPresentation>,
) {
  const statusTotals = presentation.totals;
  if (!statusTotals || statusTotals.total === 0) return null;
  const t = chartTheme();
  const successRate = presentation.successRate.toFixed(1);
  const slices = presentation.slices;

  return {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "item",
      backgroundColor: t.tooltipBg,
      borderColor: t.tooltipBorder,
      textStyle: { color: t.tooltipText, fontSize: 11 },
      formatter: (p: { name: string; value: number; percent: number }) => {
        return `<b>${p.name}</b><br/>Volume : <b>${fmtN(p.value)}</b> (${p.percent.toFixed(1)}%)`;
      },
    },
    legend: {
      orient: "horizontal",
      bottom: 0,
      textStyle: { color: t.legendText, fontSize: 10 },
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 10,
    },
    series: [
      {
        name: "Statut",
        type: "pie",
        radius: ["46%", "70%"],
        center: ["50%", "44%"],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 4,
          borderColor: t.pieBorder,
          borderWidth: 2,
        },
        label: {
          show: true,
          position: "center",
          formatter: `{val|${successRate}%}\n{lbl|Réussie}`,
          rich: {
            val: {
              fontSize: 16,
              fontWeight: "bold",
              color: t.success,
              lineHeight: 22,
            },
            lbl: {
              fontSize: 9,
              color: t.axisDim,
            },
          },
        },
        data: slices.map((s) => ({
          name: s.name,
          value: s.value,
          itemStyle: { color: s.color },
        })),
      },
    ],
  };
}

export function buildSpecUnitAmountBarOption(data: SpecUnitAmountResult | null) {
  if (!data?.rows?.length) return null;
  const t = chartTheme();
  const rows = data.rows.filter((row) => row.nombre > 0);
  if (!rows.length) return null;

  return {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "axis",
      backgroundColor: t.tooltipBg,
      borderColor: t.tooltipBorder,
      textStyle: { color: t.tooltipText, fontSize: 11 },
      axisPointer: { type: "shadow" },
      formatter: (params: Array<{ name: string; value: number }>) => {
        const p = params[0];
        if (!p) return "";
        const row = rows.find((r) => r.unitAmount === p.name);
        return `<b>${p.name}</b><br/>Transactions : <b>${fmtN(p.value)}</b><br/>Montant : <b>${fmtAmount(row?.montant ?? 0)} DT</b>`;
      },
    },
    grid: { left: 8, right: 48, top: 10, bottom: 8, containLabel: true },
    xAxis: {
      type: "value",
      axisLabel: { color: t.axisDim, fontSize: 9 },
      splitLine: { lineStyle: { color: t.splitLine } },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: "category",
      data: rows.map((r) => r.unitAmount),
      axisLabel: { color: t.axisFg, fontSize: 10 },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    series: [
      {
        name: "Transactions",
        type: "bar",
        data: rows.map((r) => ({
          value: r.nombre,
          itemStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: t.primary },
                { offset: 1, color: t.ai },
              ],
            },
            borderRadius: [0, 4, 4, 0],
          },
        })),
        barMaxWidth: 16,
        label: {
          show: true,
          position: "right",
          color: t.legendText,
          fontSize: 9,
          formatter: (p: { value: number }) => fmtN(p.value),
        },
      },
    ],
  };
}

interface SunburstDatum {
  name: string;
  value: number;
  nodeId?: string;
  children?: SunburstDatum[];
}

export function buildCanalSunburstExplorerOption(input: {
  activeData: SunburstDatum[];
  isDeep: boolean;
  isDark: boolean;
}) {
  const seam = input.isDark ? "#0b0f17" : "#ffffff";
  return {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "item",
      backgroundColor: input.isDark ? "#1e1e2e" : "#ffffff",
      borderColor: input.isDark ? "#ffffff20" : "#00000014",
      textStyle: { color: input.isDark ? "#cdd6f4" : "#1e293b", fontSize: 11 },
      formatter: (p: { name: string; value: number; treePathInfo?: { name: string }[] }) => {
        const path = (p.treePathInfo ?? [])
          .slice(1)
          .map((t) => t.name)
          .join(" › ");
        return `<b>${path || p.name}</b><br/>${fmtN(p.value)} transactions`;
      },
    },
    series: [
      {
        type: "sunburst",
        radius: ["14%", "95%"],
        center: ["50%", "50%"],
        sort: undefined,
        data: input.activeData,
        itemStyle: { borderColor: seam, borderWidth: 2, borderRadius: 3 },
        emphasis: { focus: "ancestor" },
        animationDurationUpdate: 700,
        levels: input.isDeep
          ? [
              {},
              {
                r0: "14%",
                r: "28%",
                label: {
                  rotate: "tangential",
                  color: "#ffffff",
                  fontSize: 10,
                  fontWeight: "bold",
                  minAngle: 8,
                },
              },
              {
                r0: "28%",
                r: "44%",
                label: { rotate: "tangential", color: "#0f172a", fontSize: 9, minAngle: 6 },
              },
              {
                r0: "44%",
                r: "60%",
                label: { color: "#0f172a", fontSize: 9, minAngle: 5 },
              },
              {
                r0: "60%",
                r: "76%",
                label: { color: "#0f172a", fontSize: 8, minAngle: 4 },
              },
              {
                r0: "76%",
                r: "95%",
                label: { color: "#0f172a", fontSize: 8, minAngle: 3 },
              },
            ]
          : [
              {},
              {
                r0: "16%",
                r: "58%",
                label: {
                  rotate: "tangential",
                  color: "#ffffff",
                  fontSize: 11,
                  fontWeight: "bold",
                  minAngle: 8,
                },
              },
              {
                r0: "58%",
                r: "94%",
                label: { color: "#0f172a", fontSize: 10, minAngle: 6 },
              },
            ],
      },
    ],
  };
}
