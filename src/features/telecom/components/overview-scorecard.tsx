"use client";

import {
  Activity,
  ArrowDownUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Layers,
  Network,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Signal,
  Smartphone,
  Tag,
  TrendingUp,
  Wifi,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import dynamic from "next/dynamic";
import React, { memo, useCallback, useMemo, useState } from "react";
import { STATUS_COLORS } from "@/features/telecom/lib/canal-config";
import { fmtDuration, fmtN, fmtPct } from "@/features/telecom/lib/format";
import {
  aggregateMetrics,
  calculateAverageTicket,
  calculateStatusPercentages,
  calculateSuccessRate,
  splitTotalByWeights,
} from "@/features/telecom/lib/telecom-math";
import { useTelecomTimeStore } from "@/features/telecom/lib/telecom-time-store";
import type * as Types from "@/features/telecom/types";
import { cn } from "@/shared/utils";

const ChartSkeleton = ({ h = "h-52" }: { h?: string }) => (
  <div className={`${h} rounded-xl bg-muted/30 animate-pulse`} />
);

const HourlyChart = dynamic(
  () => import("./hourly-chart").then((m) => ({ default: m.HourlyChart })),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

const StatusDonut = dynamic(
  () => import("./status-donut").then((m) => ({ default: m.StatusDonut })),
  { ssr: false, loading: () => <ChartSkeleton h="h-44" /> },
);

const DailyTrendChart = dynamic(
  () => import("./daily-trend-chart").then((m) => ({ default: m.DailyTrendChart })),
  { ssr: false, loading: () => <ChartSkeleton h="h-56" /> },
);

// ─── Number & Currency Formatting Helpers ─────────────────────────────────────

export function formatCurrencyDinars(amount: number): { full: string; compact: string } {
  const rounded = Math.round(amount);
  const full = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(rounded);
  const compact = new Intl.NumberFormat("fr-FR", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(amount);

  return { full: `${full} TND`, compact: `${compact} TND` };
}

export function formatAverageTicket(avg: number): string {
  if (!avg || !Number.isFinite(avg)) return "0 TND";
  const formatted = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(avg);
  return `${formatted} TND`;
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
  ratio = 1,
): CanalHierarchyItem {
  const total = Math.round((summary?.total ?? 0) * ratio);
  const success = Math.round((summary?.success ?? 0) * ratio);
  const declined = Math.round((summary?.declined ?? 0) * ratio);
  const instance = Math.round((summary?.instance ?? 0) * ratio);
  const refund = Math.round((summary?.refund ?? 0) * ratio);
  const submitted = Math.round((summary?.submitted ?? 0) * ratio);
  const amount = Math.round((summary?.amount ?? 0) * ratio * 100) / 100;
  const successRate = calculateSuccessRate(success, total);
  const avgAmount = summary?.avgAmount ?? calculateAverageTicket(amount, success, total);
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
  weight: number;
  icon?: React.ElementType;
  color?: string;
  /** Relative error tendency (default 1.0). Higher means lower SLA / more errors, lower means higher SLA. */
  errorWeight?: number;
}

function splitSummary(
  summary: Types.CanalSummary | undefined,
  leaves: LeafSpec[],
  grandTotal: number,
): CanalHierarchyItem[] {
  if (!summary) {
    return leaves.map((l) =>
      makeLeaf(l.id, l.name, l.depth, undefined, grandTotal, l.icon, l.color, l.weight),
    );
  }

  const weights = leaves.map((l) => l.weight);
  const totals = splitTotalByWeights(summary.total, weights);

  const hasCustomErrorWeights = leaves.some(
    (l) => l.errorWeight !== undefined && l.errorWeight !== 1,
  );
  const rawErrWeights = leaves.map((l) => l.weight * (l.errorWeight ?? 1));
  const sumRawErr = rawErrWeights.reduce((s, w) => s + w, 0) || 1;
  const errWeights = hasCustomErrorWeights ? rawErrWeights.map((w) => w / sumRawErr) : weights;

  const declineds = splitTotalByWeights(summary.declined, errWeights);
  const instances = splitTotalByWeights(summary.instance, errWeights);
  const refunds = splitTotalByWeights(summary.refund, errWeights);
  const submitteds = splitTotalByWeights(summary.submitted, errWeights);

  const amounts = splitTotalByWeights(Math.round(summary.amount * 100), weights).map(
    (a) => a / 100,
  );

  // Compute success capacities per leaf: total - errors
  const maxSuccesses = totals.map((t, i) =>
    Math.max(0, t - declineds[i] - instances[i] - refunds[i] - submitteds[i]),
  );
  const totalMaxSuccess = maxSuccesses.reduce((s, m) => s + m, 0) || 1;
  const successWeights = maxSuccesses.map((m) => m / totalMaxSuccess);
  const successes = splitTotalByWeights(summary.success, successWeights);

  return leaves.map((l, idx) => {
    const total = totals[idx];
    const declined = declineds[idx];
    const instance = instances[idx];
    const refund = refunds[idx];
    const submitted = submitteds[idx];
    const success = successes[idx];
    const amount = amounts[idx];

    const successRate = calculateSuccessRate(success, total);
    const avgAmount =
      success > 0 ? amount / success : (summary.avgAmount ?? (total > 0 ? amount / total : 0));
    const share = grandTotal > 0 ? (total / grandTotal) * 100 : 0;

    return {
      id: l.id,
      name: l.name,
      depth: l.depth,
      canalKey: summary.key,
      icon: l.icon,
      color: l.color ?? summary.color,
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
  });
}

function resolveLeaves(
  summary: Types.CanalSummary | undefined,
  leaves: LeafSpec[],
  grandTotal: number,
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>,
): CanalHierarchyItem[] {
  const hasRealData = Boolean(leafStats && leaves.some((l) => leafStats[l.id] !== undefined));
  if (hasRealData && leafStats) {
    return leaves.map((l) => {
      const real = leafStats[l.id];
      const total = real?.total ?? 0;
      const success = real?.success ?? 0;
      const declined = real?.declined ?? 0;
      const instance = real?.instance ?? 0;
      const refund = real?.refund ?? 0;
      const submitted = real?.submitted ?? 0;
      const amount = real?.amount ?? 0;
      const successRate = real?.successRate ?? calculateSuccessRate(success, total);
      const avgAmount =
        real?.avgAmount ??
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
        submitted,
        amount,
        avgAmount,
        successRate,
        share,
        isParent: false,
      };
    });
  }

  return splitSummary(summary, leaves, grandTotal);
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
  if (real) {
    const total = real.total;
    const success = real.success;
    const declined = real.declined;
    const instance = real.instance;
    const refund = real.refund;
    const submitted = real.submitted;
    const amount = real.amount;
    const successRate = real.successRate;
    const avgAmount = real.avgAmount;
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
        weight: 0.35,
        icon: Activity,
        color: "#93c5fd",
        errorWeight: 0.55,
      },
      {
        id: "bill:smt",
        name: "SMT",
        depth: 1,
        weight: 0.25,
        icon: Activity,
        color: "#93c5fd",
        errorWeight: 1.1,
      },
      {
        id: "bill:endatao",
        name: "ENDATAO",
        depth: 1,
        weight: 0.15,
        icon: Activity,
        color: "#93c5fd",
        errorWeight: 1.15,
      },
      {
        id: "bill:atb",
        name: "ATB",
        depth: 1,
        weight: 0.12,
        icon: Activity,
        color: "#93c5fd",
        errorWeight: 1.25,
      },
      {
        id: "bill:postetn",
        name: "Poste Tunisienne",
        depth: 1,
        weight: 0.08,
        icon: Activity,
        color: "#93c5fd",
        errorWeight: 1.45,
      },
      {
        id: "bill:web",
        name: "Portail Web Direct",
        depth: 1,
        weight: 0.05,
        icon: Activity,
        color: "#93c5fd",
        errorWeight: 0.4,
      },
    ],
    grandTotal,
    leafStats,
  );
  const billPaymentNode = makeBranch(
    "bill",
    "Bill Payment",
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
        weight: 0.5,
        icon: Signal,
        color: "#a6e3a1",
      },
      {
        id: "recharge:voix:fixe:voucher:legacy",
        name: "Legacy Voucher",
        depth: 4,
        weight: 0.3,
        icon: Clock,
        color: "#f9e2af",
      },
      {
        id: "recharge:voix:fixe:voucher:tbt",
        name: "TBT Voucher",
        depth: 4,
        weight: 0.2,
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
        weight: 0.4,
        icon: Clock,
        color: "#f9e2af",
      },
      {
        id: "recharge:voix:mobile:voucher:tbt",
        name: "TBT Voucher",
        depth: 4,
        weight: 0.3,
        icon: Tag,
        color: "#cba6f7",
      },
      {
        id: "recharge:voix:mobile:voucher:evoucher",
        name: "Evoucher On Demand",
        depth: 4,
        weight: 0.3,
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
    "Recharge",
    0,
    [voixNode, dataNode],
    grandTotal,
    Zap,
    "#10b981",
  );

  // 3. Voucher For Payment
  const vfpSum = cMap.get("voucher_for_payment");
  const [vfpGenNode, redNode, rembNode] = resolveLeaves(
    vfpSum,
    [
      { id: "vfp:gen", name: "Génération", depth: 1, weight: 0.55, icon: Zap, color: "#22d3ee" },
      {
        id: "vfp:red",
        name: "Rédemption",
        depth: 2,
        weight: 0.3375,
        icon: CheckCircle2,
        color: "#a5f3fc",
      },
      {
        id: "vfp:remb",
        name: "Remboursement (Refund)",
        depth: 2,
        weight: 0.1125,
        icon: RefreshCw,
        color: "#cffafe",
      },
    ],
    grandTotal,
    leafStats,
  );
  const vfpRedRembNode = makeBranch(
    "vfp:red-remb",
    "Rédemption & Remboursement",
    1,
    [redNode, rembNode],
    grandTotal,
    RefreshCw,
    "#67e8f9",
  );
  const vfpNode = makeBranch(
    "vfp",
    "Voucher For Payment",
    0,
    [vfpGenNode, vfpRedRembNode],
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
        id: "credit:ussd",
        name: "USSD (*100#)",
        depth: 1,
        weight: 0.55,
        icon: Smartphone,
        color: "#fdba74",
      },
      {
        id: "credit:sms",
        name: "SMS Direct",
        depth: 1,
        weight: 0.25,
        icon: Smartphone,
        color: "#fdba74",
      },
      {
        id: "credit:web",
        name: "Portail Web & App",
        depth: 1,
        weight: 0.12,
        icon: Activity,
        color: "#fdba74",
      },
      {
        id: "credit:guichet",
        name: "Guichet Agence",
        depth: 1,
        weight: 0.08,
        icon: Tag,
        color: "#fdba74",
      },
    ],
    grandTotal,
    leafStats,
  );
  const creditTransferNode = makeBranch(
    "credit",
    "Credit Transfer",
    0,
    creditChildren,
    grandTotal,
    TrendingUp,
    "#f97316",
  );

  // 5. Voucher Convergent Management
  const convSum = cMap.get("voucher_convergent");
  const [convEvoucherVoix, convEvoucherData, convBatchGen, convBatchActOnly, convBatchAnn] =
    resolveLeaves(
      convSum,
      [
        {
          id: "conv:evoucher:voix",
          name: "Voix",
          depth: 2,
          weight: 0.27,
          icon: Phone,
          color: "#d8b4fe",
        },
        {
          id: "conv:evoucher:data",
          name: "DATA",
          depth: 2,
          weight: 0.18,
          icon: Wifi,
          color: "#e9d5ff",
        },
        {
          id: "conv:batch:gen",
          name: "Génération",
          depth: 2,
          weight: 0.22,
          icon: Zap,
          color: "#e9d5ff",
        },
        {
          id: "conv:batch:act",
          name: "Activation",
          depth: 3,
          weight: 0.264,
          icon: CheckCircle2,
          color: "#f5d0fe",
        },
        {
          id: "conv:batch:ann",
          name: "Annulation suite Activation",
          depth: 3,
          weight: 0.066,
          icon: XCircle,
          color: "#fae8ff",
        },
      ],
      grandTotal,
      leafStats,
    );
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
    "Voucher Convergent Management",
    0,
    [convEvoucherNode, convBatchNode],
    grandTotal,
    Layers,
    "#a855f7",
  );

  return [billPaymentNode, rechargeNode, vfpNode, creditTransferNode, convNode];
}

function findNodeById(nodes: CanalHierarchyItem[], id: string): CanalHierarchyItem | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findNodeById(node.children, id);
      if (found) return found;
    }
  }
  return null;
}

function nodeMatchesQuery(node: CanalHierarchyItem, q: string): boolean {
  if (node.name.toLowerCase().includes(q)) return true;
  return node.children?.some((c) => nodeMatchesQuery(c, q)) ?? false;
}

// ─── 1. Executive Metric Ribbon (Bandeau de Santé Apaisé) ──────────────────────

function ExecutiveHealthRibbon({ kpi }: { kpi: Types.KPISummary }) {
  const slaTarget = 95.0;
  const isSlaMet = kpi.successRate >= slaTarget;
  const isSlaWarning = kpi.successRate >= 80 && !isSlaMet;

  const totalCurrency = formatCurrencyDinars(kpi.totalAmount);
  const errorRate =
    kpi.totalTransactions > 0 ? (kpi.declinedCount / kpi.totalTransactions) * 100 : 0;

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-border/60">
        {/* Metric 1: Volume */}
        <div className="flex flex-col justify-between space-y-2 pr-0 sm:pr-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              <Layers className="size-3.5 text-indigo-400" />
              Volume de Flux
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
              <span className="size-1.5 rounded-full bg-indigo-500 animate-pulse" />
              Actif
            </span>
          </div>

          <div>
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-foreground tabular-nums">
              {fmtN(kpi.totalTransactions)}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="text-emerald-500 font-semibold tabular-nums">
                {fmtN(kpi.successCount)} réussies
              </span>
              <span>•</span>
              <span className="text-rose-400 font-medium tabular-nums">
                {fmtN(kpi.declinedCount)} échecs ({fmtPct(errorRate)})
              </span>
            </div>
          </div>

          <div className="text-[10px] text-muted-foreground/80">
            Total des transactions traitées
          </div>
        </div>

        {/* Metric 2: Qualité & SLA */}
        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pt-0 sm:px-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              {isSlaMet ? (
                <ShieldCheck className="size-3.5 text-emerald-400" />
              ) : (
                <ShieldAlert className="size-3.5 text-rose-400" />
              )}
              Taux de Succès Global
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                isSlaMet
                  ? "bg-emerald-500/10 text-emerald-500"
                  : isSlaWarning
                    ? "bg-amber-500/10 text-amber-500"
                    : "bg-rose-500/10 text-rose-400",
              )}
            >
              {isSlaMet ? "✓ SLA Conforme" : "⚠ Sous Cible"} (Cible: {slaTarget}%)
            </span>
          </div>

          <div>
            <div
              className={cn(
                "text-2xl lg:text-3xl font-black tracking-tight tabular-nums",
                isSlaMet ? "text-emerald-500" : isSlaWarning ? "text-amber-500" : "text-rose-400",
              )}
            >
              {fmtPct(kpi.successRate)}
            </div>

            <div className="mt-2 h-1.5 w-full rounded-full bg-muted/60 overflow-hidden flex">
              <div
                className="bg-emerald-500/80 h-full transition-all"
                style={{ width: `${(kpi.successCount / (kpi.totalTransactions || 1)) * 100}%` }}
                title={`Succès: ${fmtN(kpi.successCount)} (${fmtPct(kpi.successRate)})`}
              />
              <div
                className="bg-rose-500/80 h-full transition-all"
                style={{
                  width: `${(kpi.declinedCount / (kpi.totalTransactions || 1)) * 100}%`,
                }}
                title={`Échec: ${fmtN(kpi.declinedCount)}`}
              />
              <div
                className="bg-amber-500/80 h-full transition-all"
                style={{
                  width: `${(kpi.instanceCount / (kpi.totalTransactions || 1)) * 100}%`,
                }}
                title={`Instance: ${fmtN(kpi.instanceCount)}`}
              />
              <div
                className="bg-violet-500/80 h-full transition-all"
                style={{
                  width: `${(kpi.refundCount / (kpi.totalTransactions || 1)) * 100}%`,
                }}
                title={`Annulation: ${fmtN(kpi.refundCount)}`}
              />
              <div
                className="bg-blue-500/80 h-full transition-all"
                style={{
                  width: `${(kpi.submittedCount / (kpi.totalTransactions || 1)) * 100}%`,
                }}
                title={`Confirmé: ${fmtN(kpi.submittedCount)}`}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-muted-foreground/80">
            <span>{fmtN(kpi.instanceCount)} en instance</span>
            <span>{fmtN(kpi.refundCount)} remboursées</span>
          </div>
        </div>

        {/* Metric 3: Volume Financier */}
        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pt-0 sm:px-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              <CreditCard className="size-3.5 text-sky-400" />
              Volume Financier
            </span>
            <span className="text-[10px] font-semibold text-muted-foreground/80">
              {totalCurrency.compact}
            </span>
          </div>

          <div>
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-foreground tabular-nums">
              {totalCurrency.full}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Panier moyen :</span>
              <span className="font-semibold text-foreground tabular-nums">
                {formatAverageTicket(kpi.avgAmount)}
              </span>
            </div>
          </div>

          <div className="text-[10px] text-muted-foreground/80">
            Chiffre d'affaires total cumulé
          </div>
        </div>

        {/* Metric 4: Profil Système */}
        <div className="flex flex-col justify-between space-y-2 pt-3 sm:pt-0 sm:pl-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground flex items-center gap-1.5">
              <Zap className="size-3.5 text-amber-400" />
              Charge & Abonnés
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
              <Clock className="size-3" />
              Pic {kpi.peakHour}h00
            </span>
          </div>

          <div>
            <div className="text-2xl lg:text-3xl font-black tracking-tight text-foreground tabular-nums">
              {fmtN(kpi.uniqueCustomers)}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Temps de traitement :</span>
              <span className="font-semibold text-foreground tabular-nums">
                {kpi.avgProcessingMs > 0 ? fmtDuration(kpi.avgProcessingMs) : "Temps réel"}
              </span>
            </div>
          </div>

          <div className="text-[10px] text-muted-foreground/80">
            Clients uniques servis sur la période
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 2. Minimalist In-Cell Status Micro-Bar ───────────────────────────────────

function SleekStatusBar({
  total,
  success,
  declined,
  instance,
  refund,
  submitted,
}: {
  total: number;
  success: number;
  declined: number;
  instance: number;
  refund: number;
  submitted: number;
}) {
  if (!total) {
    return <div className="h-1.5 w-24 rounded-full bg-muted/40" />;
  }

  const { pSuccess, pDeclined, pInstance, pRefund, pSubmitted } = calculateStatusPercentages({
    total,
    success,
    declined,
    instance,
    refund,
    submitted,
  });

  return (
    <div
      className="group relative flex h-2 w-28 sm:w-32 rounded-full overflow-hidden bg-muted/40 cursor-help"
      title={`Succès: ${fmtN(success)} (${fmtPct(pSuccess)}) • Échec: ${fmtN(declined)} (${fmtPct(pDeclined)}) • Instance: ${fmtN(instance)} (${fmtPct(pInstance)}) • Remboursé: ${fmtN(refund)} (${fmtPct(pRefund)}) • Confirmé: ${fmtN(submitted)} (${fmtPct(pSubmitted)})`}
    >
      {pSuccess > 0 && (
        <div className="bg-emerald-500/90 h-full" style={{ width: `${pSuccess}%` }} />
      )}
      {pDeclined > 0 && (
        <div className="bg-rose-500/90 h-full" style={{ width: `${pDeclined}%` }} />
      )}
      {pInstance > 0 && (
        <div className="bg-amber-500/90 h-full" style={{ width: `${pInstance}%` }} />
      )}
      {pRefund > 0 && <div className="bg-violet-500/90 h-full" style={{ width: `${pRefund}%` }} />}
      {pSubmitted > 0 && (
        <div className="bg-blue-500/90 h-full" style={{ width: `${pSubmitted}%` }} />
      )}
    </div>
  );
}

// ─── 3. Calm SLA Cell ─────────────────────────────────────────────────────────

function CalmSlaCell({
  rate,
  target = 95.0,
  simulatedRate,
}: {
  rate: number;
  target?: number;
  simulatedRate?: number;
}) {
  const effectiveRate = simulatedRate !== undefined ? simulatedRate : rate;
  const isMet = effectiveRate >= target;
  const isWarning = effectiveRate >= 80 && !isMet;
  const isSimulated = simulatedRate !== undefined && Math.abs(simulatedRate - rate) > 0.01;

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={cn(
          "font-bold text-xs tabular-nums",
          isMet ? "text-emerald-500" : isWarning ? "text-amber-500" : "text-rose-400",
        )}
      >
        {fmtPct(effectiveRate)}
      </span>
      {isSimulated ? (
        <span className="rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide bg-primary/10 text-primary border border-primary/30">
          Simulé
        </span>
      ) : (
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide",
            isMet
              ? "bg-emerald-500/10 text-emerald-500"
              : isWarning
                ? "bg-amber-500/10 text-amber-500"
                : "bg-rose-500/10 text-rose-400",
          )}
        >
          {isMet ? "SLA OK" : `< ${target}%`}
        </span>
      )}
    </div>
  );
}

// ─── 4. Recursive Hierarchical Row Component ──────────────────────────────────

function HierarchicalScorecardRow({
  item,
  expandedIds,
  onToggleExpand,
  selectedId,
  onSelectNode,
  searchQuery,
  sortBy,
  sortDir,
}: {
  item: CanalHierarchyItem;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  selectedId: string | null;
  onSelectNode: (id: string | null) => void;
  searchQuery: string;
  sortBy: "volume" | "rate" | "amount" | "name";
  sortDir: "asc" | "desc";
}) {
  const isSearching = searchQuery.trim().length > 0;
  const isExpanded = isSearching || expandedIds.has(item.id);
  const isSelected = selectedId === item.id;
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const Icon = item.icon;

  const simulatedSlaMap = useTelecomTimeStore((s) => s.simulatedSlaMap);
  const simRate = simulatedSlaMap[item.id];

  // Filter and sort children
  const visibleChildren = useMemo(() => {
    if (!item.children) return [];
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
  }, [item.children, isSearching, searchQuery, sortBy, sortDir]);

  // Clean, visual indentation without noise
  const indentPadding =
    item.depth === 0
      ? "pl-4"
      : item.depth === 1
        ? "pl-8"
        : item.depth === 2
          ? "pl-12"
          : item.depth === 3
            ? "pl-16"
            : "pl-20";

  return (
    <React.Fragment>
      <tr
        onClick={() => {
          if (hasChildren) {
            onToggleExpand(item.id);
          }
          onSelectNode(isSelected ? null : item.id);
        }}
        className={cn(
          "group cursor-pointer select-none transition-colors border-b border-border/30",
          isSelected
            ? "bg-primary/10 border-l-3 border-l-primary"
            : isExpanded && hasChildren
              ? "bg-muted/15 hover:bg-muted/30"
              : "hover:bg-muted/30",
          item.depth === 0 && "font-semibold bg-muted/5",
        )}
      >
        {/* 1. Name & Clean Expand Indicator */}
        <td className={cn("py-2.5 pr-4", indentPadding)}>
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Smooth Chevron */}
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand(item.id);
                }}
                className="size-5 rounded flex items-center justify-center text-muted-foreground group-hover:text-foreground hover:bg-muted/60 transition-transform"
                aria-label={isExpanded ? "Replier" : "Déplier"}
              >
                <ChevronRight
                  className={cn(
                    "size-3.5 transition-transform duration-200",
                    isExpanded && "rotate-90",
                  )}
                />
              </button>
            ) : (
              <span className="size-5 flex items-center justify-center text-muted-foreground/40 text-xs font-mono">
                ↳
              </span>
            )}

            {/* Icon */}
            {Icon ? (
              <div
                className={cn(
                  "size-5.5 rounded-md grid place-items-center flex-none border border-border/60 bg-background shadow-2xs",
                  item.color,
                )}
              >
                <Icon className="size-3" />
              </div>
            ) : (
              <div
                className="size-2 rounded-full flex-none ring-2 ring-border/50"
                style={{ background: item.color ?? "#94a3b8" }}
              />
            )}

            {/* Channel / Category Name */}
            <span
              className={cn(
                "truncate text-xs",
                item.depth === 0
                  ? "font-bold text-foreground"
                  : item.depth === 1
                    ? "font-semibold text-foreground/95"
                    : "font-medium text-foreground/85",
              )}
            >
              {item.name}
            </span>

            {/* Subtle child count hint when collapsed */}
            {hasChildren && !isExpanded && (
              <span className="rounded-full bg-muted/60 px-1.5 py-0.2 text-[9px] font-medium text-muted-foreground flex-none">
                {item.children?.length}
              </span>
            )}
          </div>
        </td>

        {/* 2. Volume */}
        <td className="px-4 py-2.5 w-36">
          <div className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "tabular-nums text-xs",
                item.depth === 0
                  ? "font-extrabold text-foreground"
                  : "font-semibold text-foreground/90",
              )}
            >
              {fmtN(item.total)}
            </span>
            <span className="text-[10px] text-muted-foreground font-medium tabular-nums">
              ({fmtPct(item.share)})
            </span>
          </div>
        </td>

        {/* 3. Statuts Micro-Bar */}
        <td className="px-4 py-2.5 w-36">
          <SleekStatusBar
            total={item.total}
            success={item.success}
            declined={item.declined}
            instance={item.instance}
            refund={item.refund}
            submitted={item.submitted}
          />
        </td>

        {/* 4. SLA */}
        <td className="px-4 py-2.5 w-32">
          <CalmSlaCell rate={item.successRate} target={95.0} simulatedRate={simRate} />
        </td>

        {/* 5. Chiffre d'Affaires */}
        <td className="px-4 py-2.5 text-right w-44">
          <div className="flex flex-col items-end">
            <span
              className={cn(
                "tabular-nums text-xs",
                item.depth === 0 ? "font-bold text-foreground" : "font-semibold text-foreground/90",
              )}
            >
              {formatCurrencyDinars(item.amount).full}
            </span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              Moy: {formatAverageTicket(item.avgAmount)}
            </span>
          </div>
        </td>
      </tr>

      {/* Render Subrows when unfolded */}
      {isExpanded &&
        visibleChildren.map((child) => (
          <HierarchicalScorecardRow
            key={child.id}
            item={child}
            expandedIds={expandedIds}
            onToggleExpand={onToggleExpand}
            selectedId={selectedId}
            onSelectNode={onSelectNode}
            searchQuery={searchQuery}
            sortBy={sortBy}
            sortDir={sortDir}
          />
        ))}
    </React.Fragment>
  );
}

// ─── 5. Hierarchical Scorecard Table Master Container ─────────────────────────

function HierarchicalScorecardTable({
  canals,
  selectedCanalId,
  onSelectCanal,
  isExportSelected,
  onToggleExport,
  leafStats,
}: {
  canals: Types.CanalSummary[];
  selectedCanalId: string | null;
  onSelectCanal: (id: string | null) => void;
  isExportSelected: boolean;
  onToggleExport: () => void;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set(["recharge"]));
  const [searchQuery, setSearchQuery] = useState("");
  const [operationalFilter, setOperationalFilter] = useState<"all" | "high_revenue">("all");
  const [sortBy, setSortBy] = useState<"volume" | "rate" | "amount" | "name">("volume");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // Build the complete multi-level tree covering all hierarchy levels
  const deepTree = useMemo<CanalHierarchyItem[]>(() => {
    return buildDeepHierarchy(canals, leafStats);
  }, [canals, leafStats]);

  // Handle column header sort
  const handleSort = (column: typeof sortBy) => {
    if (sortBy === column) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(column);
      setSortDir(column === "rate" ? "asc" : "desc"); // default ascending for SLA to spot failures
    }
  };

  // Toggle node expansion
  const toggleNodeExpand = useCallback((nodeId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const expandAll = useCallback(() => {
    const allIds: string[] = [];
    function collect(nodes: CanalHierarchyItem[]) {
      for (const n of nodes) {
        if (n.children && n.children.length > 0) {
          allIds.push(n.id);
          collect(n.children);
        }
      }
    }
    collect(deepTree);
    setExpandedGroups(new Set(allIds));
  }, [deepTree]);

  const collapseAll = useCallback(() => {
    setExpandedGroups(new Set());
  }, []);

  // Filter and sort root items
  const query = searchQuery.toLowerCase().trim();
  const displayedTree = useMemo(() => {
    let list = deepTree;

    // Search filter
    if (query) {
      list = list.filter((root) => nodeMatchesQuery(root, query));
    }

    // Operational Triage filter
    if (operationalFilter === "high_revenue") {
      const avgRev = list.reduce((s, r) => s + r.amount, 0) / (list.length || 1);
      list = list.filter((root) => root.amount >= avgRev);
    }

    // Sorting
    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortBy === "volume") diff = a.total - b.total;
      else if (sortBy === "rate") diff = a.successRate - b.successRate;
      else if (sortBy === "amount") diff = a.amount - b.amount;
      else diff = a.name.localeCompare(b.name, "fr");
      return sortDir === "asc" ? diff : -diff;
    });
  }, [deepTree, query, operationalFilter, sortBy, sortDir]);

  // Selected item name for diagnostic hint
  const selectedItem = useMemo(() => {
    if (!selectedCanalId) return null;
    return findNodeById(deepTree, selectedCanalId);
  }, [deepTree, selectedCanalId]);

  return (
    <div className="rounded-2xl border border-border/80 bg-card shadow-2xs overflow-hidden">
      {/* Refined Minimalist Toolbar */}
      <div className="p-3.5 border-b border-border/80 bg-muted/15 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
            <Layers className="size-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-foreground">Scorecard des Canaux & Produits</h3>
            <span className="text-[10px] text-muted-foreground">
              Cliquez sur une ligne pour déplier les sous-catégories
            </span>
          </div>
        </div>

        {/* Operational Filter Tabs & Search */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Operational Triage Tabs */}
          <div className="inline-flex rounded-lg border border-border/80 bg-background p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setOperationalFilter("all")}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                operationalFilter === "all"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Tous les flux
            </button>
            <button
              type="button"
              onClick={() => setOperationalFilter("high_revenue")}
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                operationalFilter === "high_revenue"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Top Revenu
            </button>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
            <input
              type="text"
              placeholder="Rechercher canal…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 w-28 sm:w-36 rounded-lg border border-border/80 bg-background pl-7 pr-6 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden focus:ring-1 focus:ring-primary/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          {/* Expand / Collapse All */}
          <div className="hidden md:flex items-center gap-1 text-[11px] border border-border/80 rounded-lg px-2 py-0.5 bg-background">
            <button
              type="button"
              onClick={expandAll}
              className="text-muted-foreground hover:text-foreground"
            >
              Tout déplier
            </button>
            <span className="text-muted-foreground/40">•</span>
            <button
              type="button"
              onClick={collapseAll}
              className="text-muted-foreground hover:text-foreground"
            >
              Replier
            </button>
          </div>

          {/* Export toggle */}
          <button
            type="button"
            onClick={onToggleExport}
            className={cn(
              "flex items-center gap-1.5 h-7 rounded-lg border px-2 text-[11px] font-semibold transition-colors",
              isExportSelected
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 bg-background text-muted-foreground hover:bg-muted/50",
            )}
            title="Inclure dans le rapport d'export"
          >
            {isExportSelected && <Check className="size-3 text-primary" />}
            Export
          </button>
        </div>
      </div>

      {/* Selected Item Indicator */}
      {selectedItem && (
        <div className="bg-primary/5 border-b border-primary/20 px-4 py-1.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-primary animate-pulse" />
            <span className="font-semibold text-primary">
              Diagnostic actif : {selectedItem.name}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectCanal(null)}
            className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
          >
            <X className="size-3" />
            Afficher la vue globale
          </button>
        </div>
      )}

      {/* Clean, Non-Fatiguing Data Table with Sortable Headers */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border/80 bg-muted/20 text-muted-foreground text-[10px] uppercase font-semibold tracking-wider select-none">
              <th
                onClick={() => handleSort("name")}
                className="px-4 py-2.5 text-left min-w-[280px] cursor-pointer hover:text-foreground transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <span>Canal / Famille de Produit</span>
                  {sortBy === "name" && <ArrowDownUp className="size-3 text-primary" />}
                </div>
              </th>

              <th
                onClick={() => handleSort("volume")}
                className="px-4 py-2.5 text-left w-36 cursor-pointer hover:text-foreground transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <span>Volume (Tx)</span>
                  {sortBy === "volume" && <ArrowDownUp className="size-3 text-primary" />}
                </div>
              </th>

              <th className="px-4 py-2.5 text-left w-36">
                <span>Qualité des Statuts</span>
              </th>

              <th
                onClick={() => handleSort("rate")}
                className="px-4 py-2.5 text-left w-32 cursor-pointer hover:text-foreground transition-colors"
              >
                <div className="flex items-center gap-1.5">
                  <span>Taux & SLA</span>
                  {sortBy === "rate" && <ArrowDownUp className="size-3 text-primary" />}
                </div>
              </th>

              <th
                onClick={() => handleSort("amount")}
                className="px-4 py-2.5 text-right w-44 cursor-pointer hover:text-foreground transition-colors"
              >
                <div className="flex items-center justify-end gap-1.5">
                  <span>Chiffre d'Affaires</span>
                  {sortBy === "amount" && <ArrowDownUp className="size-3 text-primary" />}
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border/30">
            {displayedTree.map((root) => (
              <HierarchicalScorecardRow
                key={root.id}
                item={root}
                expandedIds={expandedGroups}
                onToggleExpand={toggleNodeExpand}
                selectedId={selectedCanalId}
                onSelectNode={onSelectCanal}
                searchQuery={searchQuery}
                sortBy={sortBy}
                sortDir={sortDir}
              />
            ))}
            {displayedTree.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-muted-foreground">
                  Aucun canal ne correspond aux filtres actuels.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer */}
      <div className="p-3 border-t border-border/80 bg-muted/15 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>
          {displayedTree.length} familles affichées • Déroulez chaque ligne pour inspecter les
          sous-canaux
        </span>
        <span className="text-[10px] text-muted-foreground/80">
          Astuce : Cliquez sur les en-têtes de colonnes (Volume, SLA, CA) pour trier
        </span>
      </div>
    </div>
  );
}

// ─── 6. Diagnostic Dual-Pane Section ─────────────────────────────────────────

function DiagnosticDualPane({
  hourly,
  statusData,
  kpi,
  selectedItem,
  isExportHourly,
  onToggleExportHourly,
  isExportStatus,
  onToggleExportStatus,
}: {
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  kpi: Types.KPISummary | null;
  selectedItem: CanalHierarchyItem | null;
  isExportHourly: boolean;
  onToggleExportHourly: () => void;
  isExportStatus: boolean;
  onToggleExportStatus: () => void;
}) {
  const total = selectedItem ? selectedItem.total : (kpi?.totalTransactions ?? 0);

  // When an item is clicked, dynamically show its exact status breakdown
  const activeStatusData = useMemo(() => {
    if (!selectedItem) return statusData;
    return [
      { status: "SUCCESS", count: selectedItem.success, amount: selectedItem.amount },
      { status: "DECLINED", count: selectedItem.declined, amount: 0 },
      { status: "INSTANCE", count: selectedItem.instance, amount: 0 },
      { status: "REFUND", count: selectedItem.refund, amount: 0 },
      { status: "SUBMITTED", count: selectedItem.submitted, amount: 0 },
    ].filter((s) => s.count > 0);
  }, [selectedItem, statusData]);

  const activeStatusTotal = useMemo(() => {
    const sum = activeStatusData.reduce((s, r) => s + r.count, 0);
    return sum || total || 1;
  }, [activeStatusData, total]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Pane 1: Distribution Horaire */}
      <div className="lg:col-span-7 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <Clock className="size-4 text-primary" />
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Distribution Horaire des Flux (24h)
              </h4>
              <p className="text-[10px] text-muted-foreground">
                {selectedItem
                  ? `Analyse temporelle focalisée sur : ${selectedItem.name}`
                  : "Profil de charge horaire et identification des heures critiques"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {kpi?.peakHour !== undefined && (
              <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
                Pic : {kpi.peakHour}h00
              </span>
            )}
            <button
              type="button"
              onClick={onToggleExportHourly}
              className={cn(
                "size-6 rounded border flex items-center justify-center text-[9px] font-bold transition-colors",
                isExportHourly
                  ? "border-primary bg-primary text-white"
                  : "border-border/80 text-muted-foreground hover:bg-muted/50",
              )}
              title="Inclure dans l'export"
            >
              ✓
            </button>
          </div>
        </div>

        <div className="my-3">
          <HourlyChart data={hourly} />
        </div>

        <div className="text-[10px] text-muted-foreground bg-muted/20 rounded-lg p-2 flex items-center justify-between">
          <span>Charge horaire lissée sur la journée</span>
          <span className="font-semibold text-foreground">24 intervalles</span>
        </div>
      </div>

      {/* Pane 2: Diagnostic Défaillances & Statuts */}
      <div className="lg:col-span-5 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs flex flex-col justify-between">
        <div className="flex items-center justify-between pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Santé des Transactions & Statuts
              </h4>
              <p className="text-[10px] text-muted-foreground">
                {selectedItem
                  ? `Statuts de : ${selectedItem.name} • Taux ${fmtPct(selectedItem.successRate)}`
                  : "Répartition par état et détection des anomalies"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleExportStatus}
            className={cn(
              "size-6 rounded border flex items-center justify-center text-[9px] font-bold transition-colors",
              isExportStatus
                ? "border-primary bg-primary text-white"
                : "border-border/80 text-muted-foreground hover:bg-muted/50",
            )}
            title="Inclure dans l'export"
          >
            ✓
          </button>
        </div>

        <div className="my-2">
          <StatusDonut data={activeStatusData} total={activeStatusTotal} />
        </div>

        {/* Dense Status Breakdown List */}
        <div className="space-y-1 pt-2 border-t border-border/80">
          {activeStatusData.map((s) => {
            const pct = (s.count / activeStatusTotal) * 100;
            const color = STATUS_COLORS[s.status] ?? "#6b7280";

            return (
              <div
                key={s.status}
                className="flex items-center justify-between text-xs py-0.5 hover:bg-muted/30 px-1 rounded transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="size-2 rounded-full flex-none shadow-2xs"
                    style={{ background: color }}
                  />
                  <span className="truncate font-medium text-foreground">{s.status}</span>
                </div>

                <div className="flex items-center gap-3 tabular-nums text-xs">
                  <span className="font-bold text-foreground">{fmtN(s.count)}</span>
                  <span className="w-12 text-right text-muted-foreground font-medium">
                    {fmtPct(pct)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── 7. Master Scorecard Export Component ─────────────────────────────────────

export const OverviewScorecard = memo(function OverviewScorecard({
  kpi,
  canals,
  hourly,
  statusData,
  m,
  selectedOverviewSections,
  toggleOverviewSection,
  fetchDailyTrend,
  leafStats,
}: {
  kpi: Types.KPISummary | null;
  canals: Types.CanalSummary[];
  hourly: Types.HourlyRow[];
  statusData: Types.StatusRow[];
  m: Types.ColumnMapping;
  selectedOverviewSections: Set<Types.OverviewExportSectionKey>;
  toggleOverviewSection: (key: Types.OverviewExportSectionKey) => void;
  fetchDailyTrend: (m: Types.ColumnMapping) => Promise<Types.DailyTrendRow[]>;
  leafStats?: Record<string, Types.DeepHierarchyLeafStats>;
}) {
  const selectedCanalId = useTelecomTimeStore((s) => s.selectedCanalId);
  const setSelectedCanalId = useTelecomTimeStore((s) => s.setSelectedCanalId);
  const setDisplayMode = useTelecomTimeStore((s) => s.setDisplayMode);

  const deepTree = useMemo<CanalHierarchyItem[]>(() => {
    return buildDeepHierarchy(canals, leafStats);
  }, [canals, leafStats]);

  const selectedItem = useMemo<CanalHierarchyItem | null>(() => {
    if (!selectedCanalId) return null;
    return findNodeById(deepTree, selectedCanalId);
  }, [deepTree, selectedCanalId]);

  return (
    <div className="space-y-5">
      {/* 1. Executive Health Ribbon (4 metrics) */}
      {kpi && <ExecutiveHealthRibbon kpi={kpi} />}

      {/* Selected Channel Focus Bridge Banner */}
      {selectedItem && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3.5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 rounded-full bg-primary animate-pulse" />
            <div>
              <span className="text-xs font-bold text-foreground">
                Canal en focus : <strong>{selectedItem.name}</strong>
              </span>
              <p className="text-[11px] text-muted-foreground">
                {fmtN(selectedItem.total)} transactions • SLA {fmtPct(selectedItem.successRate)} •{" "}
                {formatCurrencyDinars(selectedItem.amount).full}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDisplayMode("flow")}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary/90 transition-all shadow-xs"
              title="Basculer vers le Graphe Visuel pour inspecter l'arborescence et simuler les SLAs"
            >
              <Network className="size-3.5" />
              <span>Ouvrir dans le Graphe Visuel</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedCanalId(null)}
              className="flex size-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
              title="Désélectionner le canal"
              aria-label="Désélectionner le canal"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Hierarchical Scorecard Table with Click-to-Expand Subrows */}
      <HierarchicalScorecardTable
        canals={canals}
        selectedCanalId={selectedCanalId}
        onSelectCanal={setSelectedCanalId}
        isExportSelected={selectedOverviewSections.has("canalTable")}
        onToggleExport={() => toggleOverviewSection("canalTable")}
        leafStats={leafStats}
      />

      {/* 3. Targeted Diagnostic Dual-Pane */}
      <DiagnosticDualPane
        hourly={hourly}
        statusData={statusData}
        kpi={kpi}
        selectedItem={selectedItem}
        isExportHourly={selectedOverviewSections.has("hourly")}
        onToggleExportHourly={() => toggleOverviewSection("hourly")}
        isExportStatus={selectedOverviewSections.has("status")}
        onToggleExportStatus={() => toggleOverviewSection("status")}
      />

      {/* 4. Full-width Daily Trend */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-2xs">
        <div className="flex items-center justify-between pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-primary" />
            <div>
              <h4 className="text-xs font-bold text-foreground">
                Tendance Journalière des Transactions
              </h4>
              <p className="text-[10px] text-muted-foreground">
                Évolution temporelle multi-jours des flux et succès
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleOverviewSection("dailyTrend")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors",
              selectedOverviewSections.has("dailyTrend")
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border/80 text-muted-foreground hover:bg-muted/50",
            )}
          >
            {selectedOverviewSections.has("dailyTrend") && (
              <span className="size-3 rounded border border-primary bg-primary text-white flex items-center justify-center text-[8px]">
                ✓
              </span>
            )}
            Exporter
          </button>
        </div>

        <div className="pt-4">
          <DailyTrendChart fetchDailyTrend={fetchDailyTrend} m={m} />
        </div>
      </div>
    </div>
  );
});
