import { isRevenueChannel, REVENUE_KPI_CHANNELS } from "@/features/telecom/lib/report-engine";

export interface RevenueInputRow {
  name: string;
  count: number;
  amount: number;
  isRevenue?: boolean;
  /** When set, the row mixes Revenu and Non Revenu and must not be booked entirely on one side. */
  revenueAmount?: number;
  nonRevenueAmount?: number;
  revenueCount?: number;
  nonRevenueCount?: number;
}

export interface RevenueSplitResult {
  totalCount: number;
  totalAmount: number;
  revenueCount: number;
  revenueAmount: number;
  nonRevenueCount: number;
  nonRevenueAmount: number;
  revenueRate: number;
  nonRevenueRate: number;
}

export interface RevenueChannelRowOutput {
  name: string;
  isRevenue: boolean;
  typeLabel: "Revenu" | "Non Revenu";
  count: number;
  amount: number;
  shareOfTotal: number;
  shareOfCount: number;
  shareOfRevenue: number;
}

export interface RevenueChartSegment {
  name: string;
  value: number;
  count: number;
  color: string;
  rate: number;
}

export interface RevenueViewModel {
  kpis: RevenueSplitResult;
  pieSegments: RevenueChartSegment[];
  channelRows: RevenueChannelRowOutput[];
  topRevenueChannels: RevenueChannelRowOutput[];
}

/**
 * Short, scan-friendly classification used as the table row subline.
 * The full business justification stays in `revenueClassificationReason`.
 */
export function revenueClassificationShortLabel(channelName: string, isRevenue: boolean): string {
  if (!isRevenue) {
    if (channelName.startsWith("USSD 170")) return "Canal interne · exclu";
    if (channelName.startsWith("Callcenter") || channelName.startsWith("CallCenter")) {
      return "Service client · exclu";
    }
    if (channelName === "Bonus DTone") return "Bonus international · exclu";
    if (channelName.startsWith("Bonus suite recharge")) return "Bonus DATA · exclu";
    return "Non monétisé";
  }
  if (channelName === "POSTE MOBIDINAR") return "Portefeuille La Poste · monétisé";
  if (channelName === "SMT") return "Brand 61 · monétisé";
  return "Transaction commerciale · monétisé";
}

/**
 * Business justification for a channel's Type Recharge (Revenu / Non Revenu) classification.
 * Shared by the Revenu screen and the configuration panel so wording never drifts.
 */
export function revenueClassificationReason(channelName: string, isRevenue: boolean): string {
  if (!isRevenue) {
    if (channelName.startsWith("USSD 170")) return "Canal interne de service (Layer 6).";
    if (channelName.startsWith("Callcenter") || channelName.startsWith("CallCenter")) {
      return "Recharges service client : gestes commerciaux et compensations.";
    }
    if (channelName === "Bonus DTone") return "Bonus offert sur transfert international DTOne.";
    if (channelName.startsWith("Bonus suite recharge")) {
      return "Bonus promotionnel accordé après une recharge DATA.";
    }
    return "Recharge non monétisée.";
  }
  if (channelName === "POSTE MOBIDINAR") return "Marqué Revenu. Critère MSISDN 21692885417.";
  if (channelName === "SMT") return "Marqué Revenu. Critère MSISDN 21619111222.";
  return "Transaction commerciale directe, génératrice de chiffre d'affaires.";
}

export function revenueParts(row: RevenueInputRow): {
  revenueAmount: number;
  nonRevenueAmount: number;
  revenueCount: number;
  nonRevenueCount: number;
} {
  if (row.revenueAmount !== undefined || row.nonRevenueAmount !== undefined) {
    const revenueAmount = row.revenueAmount ?? 0;
    const nonRevenueAmount = row.nonRevenueAmount ?? 0;
    return {
      revenueAmount,
      nonRevenueAmount,
      revenueCount: row.revenueCount ?? 0,
      nonRevenueCount: row.nonRevenueCount ?? 0,
    };
  }
  const isRev = row.isRevenue ?? isRevenueChannel(row.name);
  return isRev
    ? {
        revenueAmount: row.amount,
        nonRevenueAmount: 0,
        revenueCount: row.count,
        nonRevenueCount: 0,
      }
    : {
        revenueAmount: 0,
        nonRevenueAmount: row.amount,
        revenueCount: 0,
        nonRevenueCount: row.count,
      };
}

export function calculateRevenueSplit(rows: readonly RevenueInputRow[]): RevenueSplitResult {
  let totalCount = 0;
  let totalAmount = 0;
  let revenueCount = 0;
  let revenueAmount = 0;
  let nonRevenueCount = 0;
  let nonRevenueAmount = 0;

  for (const row of rows) {
    const parts = revenueParts(row);
    totalCount += row.count;
    totalAmount += row.amount;
    revenueCount += parts.revenueCount;
    revenueAmount += parts.revenueAmount;
    nonRevenueCount += parts.nonRevenueCount;
    nonRevenueAmount += parts.nonRevenueAmount;
  }

  const revenueRate = totalAmount > 0 ? (revenueAmount / totalAmount) * 100 : 0;
  const nonRevenueRate = totalAmount > 0 ? (nonRevenueAmount / totalAmount) * 100 : 0;

  return {
    totalCount,
    totalAmount,
    revenueCount,
    revenueAmount,
    nonRevenueCount,
    nonRevenueAmount,
    revenueRate,
    nonRevenueRate,
  };
}

export function buildRevenueViewModel(rows: readonly RevenueInputRow[]): RevenueViewModel {
  const kpis = calculateRevenueSplit(rows);

  const channelRows: RevenueChannelRowOutput[] = rows
    .map((row) => {
      const parts = revenueParts(row);
      // Inactive channels (zero on both sides) keep their classification instead of
      // being labelled Non Revenu only because they had no transactions on the period.
      const hasActivity = parts.revenueAmount > 0 || parts.nonRevenueAmount > 0;
      const isRev = hasActivity
        ? parts.nonRevenueAmount <= 0 && parts.revenueAmount > 0
        : (row.isRevenue ?? isRevenueChannel(row.name));
      const shareOfTotal = kpis.totalAmount > 0 ? (row.amount / kpis.totalAmount) * 100 : 0;
      const shareOfCount = kpis.totalCount > 0 ? (row.count / kpis.totalCount) * 100 : 0;
      const shareOfRevenue =
        kpis.revenueAmount > 0 ? (parts.revenueAmount / kpis.revenueAmount) * 100 : 0;

      return {
        name: row.name,
        isRevenue: isRev,
        typeLabel: isRev ? ("Revenu" as const) : ("Non Revenu" as const),
        count: row.count,
        amount: row.amount,
        shareOfTotal,
        shareOfCount,
        shareOfRevenue,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const pieSegments: RevenueChartSegment[] = [
    {
      name: "Revenu",
      value: kpis.revenueAmount,
      count: kpis.revenueCount,
      color: "var(--primary)",
      rate: kpis.revenueRate,
    },
    {
      name: "Non Revenu",
      value: kpis.nonRevenueAmount,
      count: kpis.nonRevenueCount,
      color: "var(--muted-foreground)",
      rate: kpis.nonRevenueRate,
    },
  ];

  const topRevenueChannels = channelRows.filter((r) => r.isRevenue && r.amount > 0).slice(0, 10);

  return {
    kpis,
    pieSegments,
    channelRows,
    topRevenueChannels,
  };
}

export function getChannelSqlCondition(channelName: string): string {
  const found = REVENUE_KPI_CHANNELS.find((c) => c.name === channelName);
  return found?.condition ?? "N/A";
}

export interface RevenueWaterfallItem {
  id: string;
  label: string;
  category: "gross" | "deduction" | "net";
  amount: number;
  count: number;
  shareOfGross: number;
  color: string;
  description: string;
}

export function buildRevenueWaterfall(
  kpis: RevenueSplitResult,
  channelRows: RevenueChannelRowOutput[],
): RevenueWaterfallItem[] {
  const gross: RevenueWaterfallItem = {
    id: "gross",
    label: "Volume brut",
    category: "gross",
    amount: kpis.totalAmount,
    count: kpis.totalCount,
    shareOfGross: 100,
    color: "hsl(var(--primary))",
    description:
      "Recharge, Bill Payment, Credit Transfer et Voucher For Payment (Rédemption) — transactions réussies",
  };

  const ussd170 = channelRows.filter((c) => !c.isRevenue && c.name.startsWith("USSD 170"));
  const callcenter = channelRows.filter(
    (c) => !c.isRevenue && (c.name.startsWith("Callcenter") || c.name.startsWith("CallCenter")),
  );
  const bonusDtone = channelRows.filter((c) => !c.isRevenue && c.name === "Bonus DTone");
  const bonusData = channelRows.filter(
    (c) => !c.isRevenue && c.name.startsWith("Bonus suite recharge"),
  );
  const otherNonRev = channelRows.filter(
    (c) =>
      !c.isRevenue &&
      !c.name.startsWith("USSD 170") &&
      !c.name.startsWith("Callcenter") &&
      !c.name.startsWith("CallCenter") &&
      c.name !== "Bonus DTone" &&
      !c.name.startsWith("Bonus suite recharge"),
  );

  const sumDeduction = (
    id: string,
    label: string,
    channels: RevenueChannelRowOutput[],
    color: string,
    desc: string,
  ): RevenueWaterfallItem | null => {
    const amount = channels.reduce((acc, c) => acc + c.amount, 0);
    const count = channels.reduce((acc, c) => acc + c.count, 0);
    if (amount <= 0 && count <= 0) return null;
    return {
      id,
      label,
      category: "deduction",
      amount,
      count,
      shareOfGross: kpis.totalAmount > 0 ? (amount / kpis.totalAmount) * 100 : 0,
      color,
      description: desc,
    };
  };

  const deductions: RevenueWaterfallItem[] = [];
  const d1 = sumDeduction(
    "deduction-ussd",
    "Maintenance Interne (USSD 170)",
    ussd170,
    "hsl(var(--destructive) / 0.8)",
    "Flux internes réseau & maintenance (Layer 6)",
  );
  if (d1) deductions.push(d1);

  const d2 = sumDeduction(
    "deduction-callcenter",
    "Service Client & Compensations",
    callcenter,
    "#fab387",
    "Gestes commerciaux et assistance abonnés",
  );
  if (d2) deductions.push(d2);

  const d3 = sumDeduction(
    "deduction-dtone",
    "Bonus International DTone",
    bonusDtone,
    "#cba6f7",
    "Bonus offerts sur transferts internationaux",
  );
  if (d3) deductions.push(d3);

  const d4 = sumDeduction(
    "deduction-data",
    "Bonus Promotionnels DATA",
    bonusData,
    "#f38ba8",
    "Gratuités et bonus accordés après recharge",
  );
  if (d4) deductions.push(d4);

  const d5 = sumDeduction(
    "deduction-other",
    "Autres Flux Exclus",
    otherNonRev,
    "#a6adc8",
    "Autres flux non générateurs de chiffre d'affaires",
  );
  if (d5) deductions.push(d5);

  const net: RevenueWaterfallItem = {
    id: "net",
    label: "Revenu Net Monétisé",
    category: "net",
    amount: kpis.revenueAmount,
    count: kpis.revenueCount,
    shareOfGross: kpis.revenueRate,
    color: "hsl(var(--primary))",
    description: "Chiffre d'affaires net encaissé (Type Recharge Revenu)",
  };

  return [gross, ...deductions, net];
}
