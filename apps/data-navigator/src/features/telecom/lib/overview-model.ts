import {
  Activity,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Layers,
  Phone,
  RefreshCw,
  Signal,
  Smartphone,
  Tag,
  TrendingUp,
  Wifi,
  XCircle,
  Zap,
} from "lucide-react";
import type React from "react";
import { CANAL_CONFIG, STATUS_COLORS } from "@/features/telecom/lib/canal-config";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import { fmtAverageTicket, fmtCurrencyDinars, fmtN, fmtPct } from "@/features/telecom/lib/format";
import {
  getCancellationSegments,
  slaSuccessRateTextClass,
} from "@/features/telecom/lib/status-presentation";
import {
  aggregateMetrics,
  calculateAverageTicket,
  calculateStatusPercentages,
  calculateSuccessRate,
  type MetricSummary,
} from "@/features/telecom/lib/telecom-math";
import type * as Types from "@/features/telecom/types";

export interface OverviewStatusCounts {
  total: number;
  success: number;
  declined: number;
  instance: number;
  refund: number;
  submitted: number;
  amount?: number;
  annulationGeneration?: number;
  annulationRedemption?: number;
}

export interface OverviewStatusSegment {
  key: string;
  label: string;
  count: number;
  percentage: number;
  barClassName: string;
  cardClassName: string;
  status: string;
}

export function sumOverviewCancellationCounts(
  children: ReadonlyArray<
    Pick<OverviewStatusCounts, "annulationGeneration" | "annulationRedemption">
  >,
) {
  const hasSplit = children.some(
    (child) => child.annulationGeneration !== undefined || child.annulationRedemption !== undefined,
  );
  if (!hasSplit) return {};
  return {
    annulationGeneration: children.reduce(
      (sum, child) => sum + (child.annulationGeneration ?? 0),
      0,
    ),
    annulationRedemption: children.reduce(
      (sum, child) => sum + (child.annulationRedemption ?? 0),
      0,
    ),
  };
}

/** Prepared, non-overlapping status rows for overview bars, cards and the donut. */
export function getOverviewStatusPresentation(
  counts: OverviewStatusCounts,
  options: { includeOtherInBar?: boolean } = {},
) {
  const { pSuccess, pDeclined, pInstance, pSubmitted } = calculateStatusPercentages(counts);
  const split =
    counts.annulationGeneration !== undefined || counts.annulationRedemption !== undefined;
  const cancellation = getCancellationSegments(counts).map((segment): OverviewStatusSegment => {
    if (segment.key === "annulationGeneration") {
      return {
        ...segment,
        barClassName: "bg-sky-500",
        cardClassName: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
        status: segment.label,
      };
    }
    if (segment.key === "annulationRedemption") {
      return {
        ...segment,
        barClassName: "bg-cyan-500",
        cardClassName: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
        status: segment.label,
      };
    }
    return {
      ...segment,
      label: split ? segment.label : "Remboursé",
      barClassName: "bg-violet-500",
      cardClassName: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
      status: "REFUND",
    };
  });
  const core: OverviewStatusSegment[] = [
    {
      key: "success",
      label: "Succès",
      count: counts.success,
      percentage: pSuccess,
      barClassName: "bg-emerald-500",
      cardClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      status: "SUCCESS",
    },
    {
      key: "declined",
      label: "Refusé",
      count: counts.declined,
      percentage: pDeclined,
      barClassName: "bg-rose-500",
      cardClassName: "bg-rose-500/10 text-rose-500",
      status: "DECLINED",
    },
    {
      key: "instance",
      label: "Instance",
      count: counts.instance,
      percentage: pInstance,
      barClassName: "bg-amber-500",
      cardClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      status: "INSTANCE",
    },
  ];
  const submitted: OverviewStatusSegment = {
    key: "submitted",
    label: "Confirmé",
    count: counts.submitted,
    percentage: pSubmitted,
    barClassName: "bg-blue-500",
    cardClassName: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    status: "SUBMITTED",
  };
  const known = [...core, ...cancellation, submitted];
  const otherPercentage = Math.max(0, 100 - known.reduce((sum, row) => sum + row.percentage, 0));
  const other: OverviewStatusSegment = {
    key: "other",
    label: "Autre / En cours",
    count: Math.max(0, counts.total - known.reduce((sum, row) => sum + row.count, 0)),
    percentage: otherPercentage,
    barClassName: "bg-slate-400/50 dark:bg-slate-600/50",
    cardClassName: "bg-slate-400/10 text-slate-600 dark:text-slate-400",
    status: "OTHER",
  };
  const showExtended = split || counts.refund > 0 || counts.submitted > 0;

  return {
    bars: [
      ...known.filter((row) => row.percentage > 0),
      ...(options.includeOtherInBar !== false && otherPercentage > 0.05 ? [other] : []),
    ],
    cards: showExtended ? known : core,
    statusRows: known
      .filter((row) => row.count > 0)
      .map((row) => ({
        status: row.status,
        count: row.count,
        amount: row.key === "success" ? (counts.amount ?? 0) : 0,
      })),
    cardGridClassName: showExtended && !split ? "grid-cols-5" : "grid-cols-3",
  };
}

// ─── Hierarchy Item Model ─────────────────────────────────────────────────────

export interface CanalHierarchyItem {
  id: string;
  name: string;
  depth: number;
  canalKey?: Types.CanalKey;
  icon?: React.ElementType;
  color?: string;
  total: number;
  success: number;
  declined: number;
  instance: number;
  refund: number;
  annulationGeneration?: number;
  annulationRedemption?: number;
  submitted: number;
  amount: number;
  avgAmount: number;
  successRate: number;
  share: number;
  isParent?: boolean;
  children?: CanalHierarchyItem[];
}

// ─── Tree Construction Logic ──────────────────────────────────────────────────

function makeLeaf(
  id: string,
  name: string,
  depth: number,
  summary: Types.CanalSummary | undefined,
  grandTotal: number,
  icon?: React.ElementType,
  color?: string,
): CanalHierarchyItem {
  const total = summary?.total ?? 0;
  const success = summary?.success ?? 0;
  const declined = summary?.declined ?? 0;
  const instance = summary?.instance ?? 0;
  const refund = summary?.refund ?? 0;
  const submitted = summary?.submitted ?? 0;
  const amount = summary?.amount ?? 0;
  const successRate = calculateSuccessRate(success, total);
  const avgAmount = calculateAverageTicket(amount, success, total);
  const share = grandTotal > 0 ? (total / grandTotal) * 100 : 0;

  return {
    id,
    name,
    depth,
    canalKey: summary?.key,
    icon,
    color: color ?? summary?.color,
    total,
    success,
    declined,
    instance,
    refund,
    submitted,
    amount,
    avgAmount,
    successRate,
    share,
    isParent: false,
  };
}

function makeBranch(
  id: string,
  name: string,
  depth: number,
  children: CanalHierarchyItem[],
  grandTotal: number,
  icon?: React.ElementType,
  color?: string,
): CanalHierarchyItem {
  const m = aggregateMetrics(children);
  const successRate = calculateSuccessRate(m.success, m.total);
  const avgAmount = calculateAverageTicket(m.amount, m.success);
  const share = grandTotal > 0 ? (m.total / grandTotal) * 100 : 0;

  return {
    id,
    name,
    depth,
    icon,
    color,
    total: m.total,
    success: m.success,
    declined: m.declined,
    instance: m.instance,
    refund: m.refund,
    ...sumOverviewCancellationCounts(children),
    submitted: m.submitted,
    amount: m.amount,
    avgAmount,
    successRate,
    share,
    isParent: children.length > 0,
    children,
  };
}

interface LeafSpec {
  id: string;
  name: string;
  depth: number;
  icon?: React.ElementType;
  color?: string;
}

function mapLeafFromStats(
  l: LeafSpec,
  real: Types.DeepHierarchyLeafStats,
  summary: Types.CanalSummary | undefined,
  grandTotal: number,
): CanalHierarchyItem {
  const total = real.total;
  const success = real.success;
  const declined = real.declined;
  const instance = real.instance;
  const refund = real.refund;
  const submitted = real.submitted;
  const amount = real.amount;
  const successRate = calculateSuccessRate(success, total);
  const avgAmount =
    real.avgAmount ??
    (success > 0 ? amount / success : (summary?.avgAmount ?? (total > 0 ? amount / total : 0)));
  const share = grandTotal > 0 ? (total / grandTotal) * 100 : 0;

  return {
    id: l.id,
    name: l.name,
    depth: l.depth,
    canalKey: summary?.key,
    icon: l.icon,
    color: l.color ?? summary?.color,
    total,
    success,
    declined,
    instance,
    refund,
    annulationGeneration: real.annulationGeneration,
    annulationRedemption: real.annulationRedemption,
    submitted,
    amount,
    avgAmount,
    successRate,
    share,
    isParent: false,
  };
}

function subtractSummary(summary: Types.CanalSummary, used: MetricSummary): Types.CanalSummary {
  return {
    ...summary,
    total: Math.max(0, summary.total - used.total),
    success: Math.max(0, summary.success - used.success),
    declined: Math.max(0, summary.declined - used.declined),
    instance: Math.max(0, summary.instance - used.instance),
    refund: Math.max(0, summary.refund - used.refund),
    submitted: Math.max(0, summary.submitted - used.submitted),
    amount: Math.max(0, Math.round((summary.amount - used.amount) * 1000) / 1000),
    successRate: calculateSuccessRate(
      Math.max(0, summary.success - used.success),
      Math.max(0, summary.total - used.total),
    ),
  };
}

function resolveLeaves(
  summary: Types.CanalSummary | undefined,
  leaves: LeafSpec[],
  grandTotal: number,
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>,
): CanalHierarchyItem[] {
  const measured = aggregateMetrics(
    leaves.flatMap((leaf) => {
      const stats = leafStats?.[leaf.id];
      return stats ? [stats] : [];
    }),
  );
  // A larger leaf sum means the predicates overlap or the two queries disagree.
  // In that case the canal aggregate remains the only safe displayed total.
  const usableStats =
    !summary ||
    (measured.total <= summary.total &&
      measured.success <= summary.success &&
      measured.declined <= summary.declined &&
      measured.instance <= summary.instance &&
      measured.refund <= summary.refund &&
      measured.submitted <= summary.submitted &&
      measured.amount <= summary.amount + 0.001)
      ? leafStats
      : undefined;
  const children = leaves.map((leaf) => {
    const real = usableStats?.[leaf.id];
    return real
      ? mapLeafFromStats(leaf, real, summary, grandTotal)
      : makeLeaf(leaf.id, leaf.name, leaf.depth, undefined, grandTotal, leaf.icon, leaf.color);
  });
  if (!summary || leaves.length === 0) return children;

  const accounted = usableStats ? measured : aggregateMetrics([]);
  const remainder = subtractSummary(summary, accounted);
  if (
    remainder.total > 0 ||
    remainder.success > 0 ||
    remainder.declined > 0 ||
    remainder.instance > 0 ||
    remainder.refund > 0 ||
    remainder.submitted > 0 ||
    remainder.amount > 0
  ) {
    const prefix = leaves[0].id.slice(0, leaves[0].id.lastIndexOf(":"));
    children.push(
      makeLeaf(`${prefix}:unattributed`, "Non ventilé", leaves[0].depth, remainder, grandTotal),
    );
  }
  return children;
}

function resolveSingleLeaf(
  id: string,
  name: string,
  depth: number,
  summary: Types.CanalSummary | undefined,
  grandTotal: number,
  icon?: React.ElementType,
  color?: string,
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>,
): CanalHierarchyItem {
  const real = leafStats?.[id];
  if (real) return mapLeafFromStats({ id, name, depth, icon, color }, real, summary, grandTotal);

  return makeLeaf(id, name, depth, summary, grandTotal, icon, color);
}

export function buildDeepHierarchy(
  canals: Types.CanalSummary[],
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>,
): CanalHierarchyItem[] {
  const cMap = new Map<Types.CanalKey, Types.CanalSummary>();
  for (const c of canals) {
    cMap.set(c.key, c);
  }

  const grandTotal = canals.reduce((s, c) => s + c.total, 0) || 1;

  // 1. Bill Payment
  const bpSum = cMap.get("bill_payment");
  const billChildren = resolveLeaves(
    bpSum,
    [
      {
        id: "bill:izipay",
        name: "IZIPAY",
        depth: 1,
        icon: Activity,
        color: "#93c5fd",
      },
      {
        id: "bill:smt",
        name: "SMT",
        depth: 1,
        icon: Activity,
        color: "#93c5fd",
      },
      {
        id: "bill:endatao",
        name: "ENDATAO",
        depth: 1,
        icon: Activity,
        color: "#93c5fd",
      },
      {
        id: "bill:atb",
        name: "ATB",
        depth: 1,
        icon: Activity,
        color: "#93c5fd",
      },
      {
        id: "bill:kashy",
        name: "KASHY",
        depth: 1,
        icon: Activity,
        color: "#93c5fd",
      },
    ],
    grandTotal,
    leafStats,
  );
  const billPaymentNode = makeBranch(
    "bill",
    SPEC_CATEGORY_LABELS.billPayment,
    0,
    billChildren,
    grandTotal,
    FileText,
    "#3b82f6",
  );

  // 2. Recharge
  const vFixeTtCash = cMap.get("voice_fixed_ttcash");
  const vFixeVoucher = cMap.get("voice_fixed_voucher");
  const fixeVoucherChildren = resolveLeaves(
    vFixeVoucher,
    [
      {
        id: "recharge:voix:fixe:voucher:evoucher",
        name: "Evoucher On Demand",
        depth: 4,
        icon: Signal,
        color: "#a6e3a1",
      },
      {
        id: "recharge:voix:fixe:voucher:legacy",
        name: "Legacy Voucher",
        depth: 4,
        icon: Clock,
        color: "#f9e2af",
      },
      {
        id: "recharge:voix:fixe:voucher:tbt",
        name: "TBT Voucher",
        depth: 4,
        icon: Tag,
        color: "#cba6f7",
      },
    ],
    grandTotal,
    leafStats,
  );
  const fixeVoucherNode = makeBranch(
    "recharge:voix:fixe:voucher",
    "Par Voucher",
    3,
    fixeVoucherChildren,
    grandTotal,
    Tag,
    "#d1fae5",
  );
  const fixeTtCashNode = resolveSingleLeaf(
    "recharge:voix:fixe:ttcash",
    "Par TTCASH (etopup)",
    3,
    vFixeTtCash,
    grandTotal,
    Smartphone,
    "#a7f3d0",
    leafStats,
  );
  const lignesFixesNode = makeBranch(
    "recharge:voix:fixe",
    "Lignes Fixes",
    2,
    [fixeTtCashNode, fixeVoucherNode],
    grandTotal,
    Phone,
    "#6ee7b7",
  );

  const vMobTtCash = cMap.get("voice_mobile_ttcash");
  const vMobVoucher = cMap.get("voice_mobile_voucher");
  const mobVoucherChildren = resolveLeaves(
    vMobVoucher,
    [
      {
        id: "recharge:voix:mobile:voucher:legacy",
        name: "Legacy Voucher",
        depth: 4,
        icon: Clock,
        color: "#f9e2af",
      },
      {
        id: "recharge:voix:mobile:voucher:tbt",
        name: "TBT Voucher",
        depth: 4,
        icon: Tag,
        color: "#cba6f7",
      },
      {
        id: "recharge:voix:mobile:voucher:evoucher",
        name: "Evoucher On Demand",
        depth: 4,
        icon: Signal,
        color: "#a6e3a1",
      },
    ],
    grandTotal,
    leafStats,
  );
  const mobVoucherNode = makeBranch(
    "recharge:voix:mobile:voucher",
    "Par Voucher",
    3,
    mobVoucherChildren,
    grandTotal,
    Tag,
    "#34d399",
  );
  const mobTtCashNode = resolveSingleLeaf(
    "recharge:voix:mobile:ttcash",
    "Par TTCASH (etopup)",
    3,
    vMobTtCash,
    grandTotal,
    Smartphone,
    "#6ee7b7",
    leafStats,
  );
  const lignesMobilesNode = makeBranch(
    "recharge:voix:mobile",
    "Lignes Mobiles",
    2,
    [mobTtCashNode, mobVoucherNode],
    grandTotal,
    Smartphone,
    "#a7f3d0",
  );

  const voixNode = makeBranch(
    "recharge:voix",
    "Voix",
    1,
    [lignesFixesNode, lignesMobilesNode],
    grandTotal,
    Phone,
    "#34d399",
  );

  const dataSabba = cMap.get("data_sabba");
  const dataEvoucher = cMap.get("data_evoucher");
  const dataSabbaNode = resolveSingleLeaf(
    "recharge:data:sabba",
    "Internet Sabba (électronique)",
    2,
    dataSabba,
    grandTotal,
    Wifi,
    "#99f6e4",
    leafStats,
  );
  const dataEvoucherNode = resolveSingleLeaf(
    "recharge:data:evoucher",
    "Evoucher DATA",
    2,
    dataEvoucher,
    grandTotal,
    Signal,
    "#ccfbf1",
    leafStats,
  );
  const dataNode = makeBranch(
    "recharge:data",
    "DATA",
    1,
    [dataSabbaNode, dataEvoucherNode],
    grandTotal,
    Wifi,
    "#5eead4",
  );

  const rechargeNode = makeBranch(
    "recharge",
    SPEC_CATEGORY_LABELS.recharge,
    0,
    [voixNode, dataNode],
    grandTotal,
    Zap,
    "#10b981",
  );

  // 3. Voucher For Payment
  const vfpSum = cMap.get("voucher_for_payment");
  const vfpChildren = resolveLeaves(
    vfpSum,
    [
      { id: "vfp:gen", name: "Génération", depth: 2, icon: Zap, color: "#22d3ee" },
      {
        id: "vfp:annul-gen",
        name: "Annulation suite génération",
        depth: 2,
        icon: RefreshCw,
        color: "#38bdf8",
      },
      {
        id: "vfp:red",
        name: "Rédemption",
        depth: 2,
        icon: CheckCircle2,
        color: "#a5f3fc",
      },
      {
        id: "vfp:annul-red",
        name: "Annulation suite Redemption",
        depth: 2,
        icon: RefreshCw,
        color: "#cffafe",
      },
      {
        id: "vfp:other",
        name: "Autres statuts Redemption",
        depth: 2,
        icon: Clock,
        color: "#e0faff",
      },
    ],
    grandTotal,
    leafStats,
  );
  const [vfpGenNode, annulGenNode, redNode, annulRedNode, otherRedNode] = vfpChildren;
  const vfpGenerationNode = makeBranch(
    "vfp:generation",
    "Génération et annulation",
    1,
    [vfpGenNode, annulGenNode],
    grandTotal,
    Zap,
    "#22d3ee",
  );
  const vfpRedRembNode = makeBranch(
    "vfp:red-remb",
    "Rédemption et annulation",
    1,
    [redNode, annulRedNode, otherRedNode],
    grandTotal,
    RefreshCw,
    "#67e8f9",
  );
  const vfpNode = makeBranch(
    "vfp",
    SPEC_CATEGORY_LABELS.voucherForPayment,
    0,
    [
      vfpGenerationNode,
      vfpRedRembNode,
      ...vfpChildren.slice(5).map((row) => ({ ...row, depth: 1 })),
    ],
    grandTotal,
    CreditCard,
    "#06b6d4",
  );

  // 4. Credit Transfer
  const ctSum = cMap.get("credit_transfer");
  const creditChildren = resolveLeaves(
    ctSum,
    [
      {
        id: "credit:88",
        name: "Credit Transfer (88)",
        depth: 1,
        icon: Smartphone,
        color: "#fdba74",
      },
      {
        id: "credit:89",
        name: "Credit Transfer Bonus (89)",
        depth: 1,
        icon: Smartphone,
        color: "#fdba74",
      },
      {
        id: "credit:111",
        name: "CreditTransfer_CashOut (111)",
        depth: 1,
        icon: Activity,
        color: "#fdba74",
      },
      {
        id: "credit:159",
        name: "Credit_Elec_Personnel_TT (159)",
        depth: 1,
        icon: Tag,
        color: "#fdba74",
      },
    ],
    grandTotal,
    leafStats,
  );
  const creditTransferNode = makeBranch(
    "credit",
    SPEC_CATEGORY_LABELS.creditTransfer,
    0,
    creditChildren,
    grandTotal,
    TrendingUp,
    "#f97316",
  );

  // 5. Voucher For Recharge Management
  const convSum = cMap.get("voucher_convergent");
  const convChildren = resolveLeaves(
    convSum,
    [
      {
        id: "conv:evoucher:voix",
        name: "Voix",
        depth: 2,
        icon: Phone,
        color: "#d8b4fe",
      },
      {
        id: "conv:evoucher:data",
        name: "DATA",
        depth: 2,
        icon: Wifi,
        color: "#e9d5ff",
      },
      {
        id: "conv:batch:gen",
        name: "Génération",
        depth: 2,
        icon: Zap,
        color: "#e9d5ff",
      },
      {
        id: "conv:batch:act",
        name: "Activation",
        depth: 3,
        icon: CheckCircle2,
        color: "#f5d0fe",
      },
      {
        id: "conv:batch:ann",
        name: "Annulation suite Activation",
        depth: 3,
        icon: XCircle,
        color: "#fae8ff",
      },
    ],
    grandTotal,
    leafStats,
  );
  const [convEvoucherVoix, convEvoucherData, convBatchGen, convBatchActOnly, convBatchAnn] =
    convChildren;
  const convEvoucherNode = makeBranch(
    "conv:evoucher",
    "Evoucher on Demand (Génération)",
    1,
    [convEvoucherVoix, convEvoucherData],
    grandTotal,
    Signal,
    "#c084fc",
  );
  const convBatchActRemb = makeBranch(
    "conv:batch:act-remb",
    "Activation & Annulation",
    2,
    [convBatchActOnly, convBatchAnn],
    grandTotal,
    CheckCircle2,
    "#f3e8ff",
  );
  const convBatchNode = makeBranch(
    "conv:batch",
    "Voucher Par Batch (Carte & Ticket)",
    1,
    [convBatchGen, convBatchActRemb],
    grandTotal,
    Tag,
    "#d8b4fe",
  );

  const convNode = makeBranch(
    "conv",
    SPEC_CATEGORY_LABELS.voucherForRechargeManagement,
    0,
    [
      convEvoucherNode,
      convBatchNode,
      ...convChildren.slice(5).map((row) => ({ ...row, id: "conv:unattributed", depth: 1 })),
    ],
    grandTotal,
    Layers,
    "#a855f7",
  );

  return [billPaymentNode, rechargeNode, vfpNode, creditTransferNode, convNode];
}

export function findNodeById(nodes: CanalHierarchyItem[], id: string): CanalHierarchyItem | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findNodeById(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function nodeMatchesQuery(node: CanalHierarchyItem, q: string): boolean {
  if (node.name.toLowerCase().includes(q)) return true;
  return node.children?.some((c) => nodeMatchesQuery(c, q)) ?? false;
}

export function getSlaState(
  rate: number,
  target = 95,
  warningThreshold = 80,
  simulatedRate?: number,
) {
  const effectiveRate = simulatedRate ?? rate;
  const isMet = effectiveRate >= target;
  return {
    effectiveRate,
    isMet,
    isWarning: effectiveRate >= warningThreshold && !isMet,
    isSimulated: simulatedRate !== undefined && Math.abs(simulatedRate - rate) > 0.01,
  };
}

export function getExecutiveHealth(kpi: Types.KPISummary) {
  const { isMet, isWarning } = getSlaState(kpi.successRate);
  return {
    isSlaMet: isMet,
    isSlaWarning: isWarning,
    errorRate: kpi.totalTransactions > 0 ? (kpi.declinedCount / kpi.totalTransactions) * 100 : 0,
  };
}

export function selectOverviewRoots(
  roots: CanalHierarchyItem[],
  searchQuery: string,
  operationalFilter: "all" | "high_revenue",
  sortBy: "volume" | "rate" | "amount" | "name",
  sortDir: "asc" | "desc",
) {
  const query = searchQuery.toLowerCase().trim();
  let list = query ? roots.filter((root) => nodeMatchesQuery(root, query)) : roots;
  if (operationalFilter === "high_revenue") {
    const avgRev = list.reduce((sum, root) => sum + root.amount, 0) / (list.length || 1);
    list = list.filter((root) => root.amount >= avgRev);
  }
  return [...list].sort((a, b) => {
    let diff = 0;
    if (sortBy === "volume") diff = a.total - b.total;
    else if (sortBy === "rate") diff = a.successRate - b.successRate;
    else if (sortBy === "amount") diff = a.amount - b.amount;
    else diff = a.name.localeCompare(b.name, "fr");
    return sortDir === "asc" ? diff : -diff;
  });
}

export function buildOverviewFlowRoot(
  canals: Types.CanalSummary[],
  kpi: Types.KPISummary | null,
  deepTree: CanalHierarchyItem[],
  selectedHour: number | null,
): CanalHierarchyItem {
  const grandTotal = kpi?.totalTransactions ?? canals.reduce((sum, canal) => sum + canal.total, 0);
  const grandSuccess = kpi?.successCount ?? canals.reduce((sum, canal) => sum + canal.success, 0);
  const grandDeclined =
    kpi?.declinedCount ?? canals.reduce((sum, canal) => sum + canal.declined, 0);
  const grandInstance =
    kpi?.instanceCount ?? canals.reduce((sum, canal) => sum + canal.instance, 0);
  const grandRefund = kpi?.refundCount ?? canals.reduce((sum, canal) => sum + canal.refund, 0);
  const grandSubmitted =
    kpi?.submittedCount ?? canals.reduce((sum, canal) => sum + canal.submitted, 0);
  const grandAmount = kpi?.totalAmount ?? canals.reduce((sum, canal) => sum + canal.amount, 0);
  return {
    id: "root",
    name: selectedHour !== null ? `Trafic Global (${selectedHour}h:00)` : "Trafic Global Télécom",
    depth: 0,
    icon: Layers,
    color: "#6366f1",
    total: grandTotal,
    success: grandSuccess,
    declined: grandDeclined,
    instance: grandInstance,
    refund: grandRefund,
    submitted: grandSubmitted,
    amount: grandAmount,
    avgAmount:
      grandSuccess > 0 ? grandAmount / grandSuccess : grandTotal > 0 ? grandAmount / grandTotal : 0,
    successRate: grandTotal > 0 ? (grandSuccess / grandTotal) * 100 : 0,
    share: 100,
    isParent: true,
    children: deepTree,
  };
}

export function getFlowNodeHealth(
  item: CanalHierarchyItem,
  simulatedSla: number | undefined,
  lens: "sla" | "volume" | "revenue",
) {
  const currentSla = Math.min(100, Math.max(0, simulatedSla ?? item.successRate));
  const { isMet, isWarning } = getSlaState(currentSla, 95, 88);
  const accentColor =
    lens === "sla"
      ? isMet
        ? "#10b981"
        : isWarning
          ? "#f59e0b"
          : "#f43f5e"
      : lens === "volume"
        ? item.share > 30
          ? "#06b6d4"
          : item.share > 10
            ? "#3b82f6"
            : "#8b5cf6"
        : item.amount > 1_000_000
          ? "#10b981"
          : item.amount > 200_000
            ? "#f59e0b"
            : "#6366f1";
  return {
    currentSla,
    isSlaMet: isMet,
    isSlaWarning: isWarning,
    isBottleneck: currentSla < 90 && item.total >= 5000,
    accentColor,
  };
}

export function findAnomalousOverviewIds(root: CanalHierarchyItem): Set<string> {
  const ids = new Set<string>();
  function scan(node: CanalHierarchyItem) {
    if (
      node.id !== "root" &&
      (node.successRate < 85 || (node.total > 15000 && node.successRate < 90))
    ) {
      ids.add(node.id);
    }
    node.children?.forEach(scan);
  }
  scan(root);
  return ids;
}

export function findOverviewBottlenecks(root: CanalHierarchyItem): CanalHierarchyItem[] {
  const list: CanalHierarchyItem[] = [];
  const minVol = Math.max(10, Math.round(root.total * 0.05));
  function scan(node: CanalHierarchyItem) {
    if (node.id !== "root" && node.successRate < 90 && node.total >= minVol) list.push(node);
    node.children?.forEach(scan);
  }
  scan(root);
  return list.sort((a, b) => a.successRate - b.successRate);
}

export function aggregateSelectedOverviewMetrics(
  root: CanalHierarchyItem,
  selectedIds: Set<string>,
) {
  if (selectedIds.size === 0) return null;
  let totalVol = 0;
  let totalSuccess = 0;
  let totalDeclined = 0;
  let totalAmount = 0;
  for (const id of selectedIds) {
    const item = findNodeById([root], id);
    if (!item) continue;
    totalVol += item.total;
    totalSuccess += item.success;
    totalDeclined += item.declined;
    totalAmount += item.amount;
  }
  const rate = totalVol > 0 ? (totalSuccess / totalVol) * 100 : 0;
  const avg =
    totalSuccess > 0 ? totalAmount / totalSuccess : totalVol > 0 ? totalAmount / totalVol : 0;
  return {
    count: selectedIds.size,
    totalVol,
    totalSuccess,
    totalDeclined,
    totalAmount,
    rate,
    avg,
    estLoss: totalDeclined * avg,
  };
}

export function flowSlaStrokeColor(rate: number): string {
  if (rate >= 95) return "#10b981";
  if (rate >= 88) return "#f59e0b";
  return "#f43f5e";
}

export function presentHourlyMicroBars(hourly: Types.HourlyRow[]) {
  const maxVal = Math.max(...hourly.map((row) => row.total), 1);
  return hourly.map((row) => ({
    hour: row.hour,
    total: row.total,
    pct: Math.min(100, Math.round((row.total / maxVal) * 100)),
  }));
}

export function flowMinimapNodeColor(item: CanalHierarchyItem | undefined): string {
  if (!item) return "#38bdf8";
  if (item.id === "root") return "#6366f1";
  return flowSlaStrokeColor(item.successRate);
}

export function compareVolumeNarrative(a: CanalHierarchyItem, b: CanalHierarchyItem): string {
  return b.total > a.total
    ? `Le flux B (${b.name}) traite ${(b.total / (a.total || 1)).toFixed(1)}x plus de transactions que le flux A.`
    : `Le flux A (${a.name}) domine le volume face au flux B.`;
}

export function statusBreakdownDenominator(rows: Types.StatusRow[], fallbackTotal: number): number {
  const sum = rows.reduce((acc, row) => acc + row.count, 0);
  return sum || fallbackTotal || 1;
}

export function presentStatusBreakdownRows(rows: Types.StatusRow[], denominator: number) {
  const total = denominator > 0 ? denominator : 1;
  return rows.map((row) => ({
    ...row,
    percentage: (row.count / total) * 100,
    color: STATUS_COLORS[row.status] ?? "#6b7280",
  }));
}

export function presentOverviewStatusLegendRows(
  rows: Types.StatusRow[],
  totalTransactions: number,
) {
  const denominator = totalTransactions > 0 ? totalTransactions : 1;
  return rows.map((row) => ({
    status: row.status,
    count: row.count,
    color: STATUS_COLORS[row.status] ?? "#6b7280",
    sharePercent: calculateSuccessRate(row.count, denominator),
  }));
}

export function presentOverviewCanalTableRows(canals: Types.CanalSummary[]) {
  return canals.map((canal) => {
    const cfg = CANAL_CONFIG[canal.key];
    return {
      key: canal.key,
      shortLabel: cfg.shortLabel,
      icon: cfg.icon,
      iconColorClass: cfg.color,
      total: canal.total,
      success: canal.success,
      declined: canal.declined,
      instance: canal.instance,
      refund: canal.refund,
      submitted: canal.submitted,
      annulationGeneration: canal.annulationGeneration ?? 0,
      annulationRedemption: canal.annulationRedemption ?? 0,
      showVfpCancellationSplit: canal.key === "voucher_for_payment",
      amount: canal.amount,
      avgAmount: canal.avgAmount,
      share: canal.share,
      successRate: canal.successRate,
      successRateClass: slaSuccessRateTextClass(canal.successRate),
    };
  });
}

export function getOverviewAncestryPath(
  root: CanalHierarchyItem,
  targetId: string,
): CanalHierarchyItem[] | null {
  if (root.id === targetId) return [root];
  for (const child of root.children ?? []) {
    const sub = getOverviewAncestryPath(child, targetId);
    if (sub) return [root, ...sub];
  }
  return null;
}

export function getOverviewSubtreeIds(node: CanalHierarchyItem): string[] {
  const ids: string[] = [node.id];
  for (const child of node.children ?? []) {
    ids.push(...getOverviewSubtreeIds(child));
  }
  return ids;
}

export function findOverviewHierarchyItem(
  root: CanalHierarchyItem,
  id: string,
): CanalHierarchyItem | null {
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    const found = findOverviewHierarchyItem(child, id);
    if (found) return found;
  }
  return null;
}

export type ScorecardSortBy = "volume" | "rate" | "amount" | "name";
export type ScorecardSortDir = "asc" | "desc";

/** Share label for scorecard volume column: % of parent when nested, else % of file total. */
export function presentScorecardVolumeShare(
  item: CanalHierarchyItem,
  parent?: CanalHierarchyItem | null,
): string {
  if (parent && parent.total > 0) {
    return fmtPct(calculateSuccessRate(item.total, parent.total));
  }
  return fmtPct(item.share);
}

export function presentVisibleScorecardChildren(
  item: CanalHierarchyItem,
  searchQuery: string,
  sortBy: ScorecardSortBy,
  sortDir: ScorecardSortDir,
): CanalHierarchyItem[] {
  if (!item.children) return [];
  const isSearching = searchQuery.trim().length > 0;
  let list = item.children;
  if (isSearching) {
    const q = searchQuery.toLowerCase().trim();
    list = list.filter((c) => nodeMatchesQuery(c, q));
  }
  return [...list].sort((a, b) => {
    let diff = 0;
    if (sortBy === "volume") diff = a.total - b.total;
    else if (sortBy === "rate") diff = a.successRate - b.successRate;
    else if (sortBy === "amount") diff = a.amount - b.amount;
    else diff = a.name.localeCompare(b.name, "fr");
    return sortDir === "asc" ? diff : -diff;
  });
}

export function presentOverviewDiagnosticPane(
  statusData: Types.StatusRow[],
  kpi: Types.KPISummary | null,
  selectedItem: CanalHierarchyItem | null,
) {
  const total = selectedItem ? selectedItem.total : (kpi?.totalTransactions ?? 0);
  const activeStatusData = selectedItem
    ? getOverviewStatusPresentation(selectedItem).statusRows
    : statusData;
  const activeStatusTotal = statusBreakdownDenominator(activeStatusData, total);
  return {
    total,
    activeStatusData,
    activeStatusTotal,
    statusBreakdownRows: presentStatusBreakdownRows(activeStatusData, activeStatusTotal),
  };
}

export function getDepthSemanticLabel(depth: number): string {
  switch (depth) {
    case 0:
      return "Trafic Global Télécom";
    case 1:
      return "Catégorie Principale";
    case 2:
      return "Type de Service";
    case 3:
      return "Ligne de Facturation";
    case 4:
      return "Produit & Forfait";
    case 5:
      return "Canal de Distribution";
    default:
      return "Sous-Flux";
  }
}

export function buildOverviewFlowAuditClipboardText(item: CanalHierarchyItem): string {
  const estLoss = item.declined * item.avgAmount;
  return `[AUDIT OPÉRATIONNEL FLUX TÉLÉCOM]\nFlux: ${item.name}\nNiveau: ${getDepthSemanticLabel(item.depth)}\nVolume Traité: ${fmtN(item.total)} (${fmtPct(item.share)} du trafic global)\nTaux de Succès: ${fmtPct(item.successRate)} (SLA Cible 95.0%)\nChiffre d'Affaires: ${fmtCurrencyDinars(item.amount).full}\nTicket Moyen: ${fmtAverageTicket(item.avgAmount)}\nÉchecs: ${fmtN(item.declined)} | En Instance: ${fmtN(item.instance)}\nManque à Gagner Estimé: ${fmtCurrencyDinars(estLoss).full}`;
}

export function presentOverviewFlowHourlyBars(
  selectedItem: CanalHierarchyItem | null,
  hourly: Types.HourlyRow[],
) {
  if (!selectedItem || hourly.length === 0 || selectedItem.id !== "root") return [];
  return presentHourlyMicroBars(hourly);
}

export function findOverviewSearchMatches(root: CanalHierarchyItem, query: string): string[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  const matched: string[] = [];
  function scan(n: CanalHierarchyItem) {
    if (n.name.toLowerCase().includes(q)) matched.push(n.id);
    n.children?.forEach(scan);
  }
  scan(root);
  return matched;
}
