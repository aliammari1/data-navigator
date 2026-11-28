import type { RevenueSankeyDataset } from "@/features/telecom/lib/chart-options";
import { isRevenueChannel, REVENUE_KPI_CHANNELS } from "@/features/telecom/lib/report-engine";
import { fmtDt, fmtShare } from "@/features/telecom/lib/revenue-format";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";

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
  revenueAmount: number;
  nonRevenueAmount: number;
  /** Transactions behind `nonRevenueAmount` (not the channel's total count). */
  nonRevenueCount: number;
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
        revenueAmount: parts.revenueAmount,
        nonRevenueAmount: parts.nonRevenueAmount,
        nonRevenueCount: parts.nonRevenueCount,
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

  const topRevenueChannels = channelRows
    .filter((r) => r.revenueAmount > 0)
    .sort((a, b) => b.revenueAmount - a.revenueAmount)
    .slice(0, 10);

  return {
    kpis,
    pieSegments,
    channelRows,
    topRevenueChannels,
  };
}

/** One per-slice measurement, tagged with the Revenu KPI family it belongs to. */
export interface RevenueSliceRow {
  family: string;
  name: string;
  isRevenue: boolean;
  count: number;
  amount: number;
  /** SQL predicate of this slice, which can be narrower than the merged channel of the same name. */
  condition?: string;
}

export interface RevenueSectionRow {
  name: string;
  isRevenue: boolean;
  count: number;
  amount: number;
  condition?: string;
}

export interface RevenueSection {
  /** Spec section number, e.g. "6.1.1.1". */
  ref: string;
  label: string;
  rows: RevenueSectionRow[];
  totalCount: number;
  totalAmount: number;
  revenueAmount: number;
  nonRevenueAmount: number;
}

export interface RevenueFamilyGroup {
  id: string;
  label: string;
  /** Spec section reference shown next to the card title. */
  ref: string;
  sections: RevenueSection[];
  totalCount: number;
  totalAmount: number;
  revenueAmount: number;
  nonRevenueAmount: number;
  /** Channels with at least one successful transaction. */
  activeChannels: number;
}

const REVENUE_FAMILY_LAYOUT: ReadonlyArray<{
  id: string;
  label: string;
  ref: string;
  sections: ReadonlyArray<{ ref: string; label: string; family: string }>;
}> = [
  {
    id: "recharge",
    label: SPEC_CATEGORY_LABELS.recharge,
    ref: "6",
    sections: [
      { ref: "6.1.1.1", label: "Fixe · TTCASH", family: "Fixed by TTCASH" },
      { ref: "6.1.1.2", label: "Fixe · Voucher", family: "Fixed by Voucher" },
      { ref: "6.1.2.1", label: "Mobile · TTCASH", family: "Mobile by TTCASH" },
      { ref: "6.1.2.2", label: "Mobile · Voucher", family: "Mobile by Voucher" },
      { ref: "6.2.1", label: "DATA · Internet Sabba", family: "Internet Sabba" },
      { ref: "6.2.2", label: "DATA · Evoucher", family: "Data by Voucher" },
    ],
  },
  {
    id: "bill_payment",
    label: SPEC_CATEGORY_LABELS.billPayment,
    ref: "2",
    sections: [
      { ref: "2", label: "Paiement des factures", family: SPEC_CATEGORY_LABELS.billPayment },
    ],
  },
  {
    id: "credit_transfer",
    label: SPEC_CATEGORY_LABELS.creditTransfer,
    ref: "3",
    sections: [
      { ref: "3", label: "Transfert de crédit", family: SPEC_CATEGORY_LABELS.creditTransfer },
    ],
  },
  {
    id: "voucher_for_payment",
    label: SPEC_CATEGORY_LABELS.voucherForPayment,
    ref: "4",
    sections: [{ ref: "4", label: "Rédemption", family: SPEC_CATEGORY_LABELS.voucherForPayment }],
  },
];

/**
 * Groups per-slice measurements into the Revenu families and sections, each with the
 * spec's TOTAL row. Channels keep the spec order and zero-activity channels stay listed.
 */
export function buildRevenueFamilies(slices: readonly RevenueSliceRow[]): RevenueFamilyGroup[] {
  return REVENUE_FAMILY_LAYOUT.map(({ id, label, ref, sections }) => {
    const built = sections.map((section): RevenueSection => {
      const rows = slices
        .filter((slice) => slice.family === section.family)
        .map(({ name, isRevenue, count, amount, condition }) => ({
          name,
          isRevenue,
          count,
          amount,
          condition,
        }));
      return {
        ref: section.ref,
        label: section.label,
        rows,
        totalCount: rows.reduce((sum, row) => sum + row.count, 0),
        totalAmount: rows.reduce((sum, row) => sum + row.amount, 0),
        revenueAmount: rows.reduce((sum, row) => sum + (row.isRevenue ? row.amount : 0), 0),
        nonRevenueAmount: rows.reduce((sum, row) => sum + (row.isRevenue ? 0 : row.amount), 0),
      };
    });
    return {
      id,
      label,
      ref,
      sections: built,
      totalCount: built.reduce((sum, section) => sum + section.totalCount, 0),
      totalAmount: built.reduce((sum, section) => sum + section.totalAmount, 0),
      revenueAmount: built.reduce((sum, section) => sum + section.revenueAmount, 0),
      nonRevenueAmount: built.reduce((sum, section) => sum + section.nonRevenueAmount, 0),
      activeChannels: built.reduce(
        (sum, section) => sum + section.rows.filter((row) => row.count > 0).length,
        0,
      ),
    };
  });
}

export function csvField(value: string | number): string {
  const text = String(value);
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Semicolon-separated rows in the spec layout (CANAL | Nombre Total | Montant Total (DT)),
 * one block per section with its TOTAL row, so the file matches the spec's report tables.
 */
export function buildRevenueSpecCsvLines(groups: readonly RevenueFamilyGroup[]): string[] {
  const lines: string[] = [];
  for (const group of groups) {
    for (const section of group.sections) {
      lines.push(
        [`${group.label} — ${section.label} (${section.ref})`, "", ""].map(csvField).join(";"),
        ["CANAL", "Nombre Total", "Montant Total (DT)", "Type"].map(csvField).join(";"),
      );
      for (const row of section.rows) {
        lines.push(
          [
            row.name,
            row.count,
            row.amount.toFixed(3).replace(".", ","),
            row.isRevenue ? "Revenu" : "Non Revenu",
          ]
            .map(csvField)
            .join(";"),
        );
      }
      lines.push(
        [
          "TOTAL (tous canaux)",
          section.totalCount,
          section.totalAmount.toFixed(3).replace(".", ","),
          "",
        ]
          .map(csvField)
          .join(";"),
        "",
      );
    }
  }
  return lines;
}

/**
 * The one finding the screen leads with: how much of the successful volume is not revenue,
 * and which flow carries most of it. Built from the same rows the screen shows.
 */
export function describeRevenueFinding(
  kpis: RevenueSplitResult,
  channelRows: readonly RevenueChannelRowOutput[],
): string {
  if (kpis.totalCount === 0) {
    return "Aucune transaction réussie sur la période.";
  }
  const largestExcluded = channelRows
    .filter((channel) => channel.nonRevenueAmount > 0)
    .sort((a, b) => b.nonRevenueAmount - a.nonRevenueAmount)[0];
  if (!largestExcluded) {
    return "Tout le volume réussi est monétisé.";
  }
  return `${fmtShare(kpis.nonRevenueRate)} du volume réussi n'est pas du revenu, surtout ${largestExcluded.name} (${fmtDt(largestExcluded.nonRevenueAmount)} DT).`;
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
    description: `${SPEC_CATEGORY_LABELS.recharge}, ${SPEC_CATEGORY_LABELS.billPayment}, ${SPEC_CATEGORY_LABELS.creditTransfer} et ${SPEC_CATEGORY_LABELS.voucherForPayment} (Rédemption) — transactions réussies`,
  };

  const ussd170 = channelRows.filter(
    (c) => c.nonRevenueAmount > 0 && c.name.startsWith("USSD 170"),
  );
  const callcenter = channelRows.filter(
    (c) =>
      c.nonRevenueAmount > 0 &&
      (c.name.startsWith("Callcenter") || c.name.startsWith("CallCenter")),
  );
  const bonusDtone = channelRows.filter((c) => c.nonRevenueAmount > 0 && c.name === "Bonus DTone");
  const bonusData = channelRows.filter(
    (c) => c.nonRevenueAmount > 0 && c.name.startsWith("Bonus suite recharge"),
  );
  const otherNonRev = channelRows.filter(
    (c) =>
      c.nonRevenueAmount > 0 &&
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
    const amount = channels.reduce((acc, c) => acc + c.nonRevenueAmount, 0);
    const count = channels.reduce((acc, c) => acc + c.nonRevenueCount, 0);
    if (amount <= 0) return null;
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

/**
 * Everything the money-flow chart needs for one period: per-family channels split by revenue,
 * the exclusion reasons from the waterfall, and (when known) the money handled by status.
 */
export function buildRevenueSankeyDataset(
  kpis: RevenueSplitResult,
  families: readonly RevenueFamilyGroup[],
  waterfall: readonly RevenueWaterfallItem[],
  statusAmounts: RevenueSankeyDataset["statusAmounts"] = null,
): RevenueSankeyDataset {
  return {
    grossAmount: kpis.totalAmount,
    nonRevenueAmount: kpis.nonRevenueAmount,
    families: families.map(({ id, label, sections }) => {
      const byName = new Map<
        string,
        { name: string; revenueAmount: number; nonRevenueAmount: number }
      >();
      for (const row of sections.flatMap((section) => section.rows)) {
        const channel = byName.get(row.name) ?? {
          name: row.name,
          revenueAmount: 0,
          nonRevenueAmount: 0,
        };
        if (row.isRevenue) channel.revenueAmount += row.amount;
        else channel.nonRevenueAmount += row.amount;
        byName.set(row.name, channel);
      }
      return { id, label, channels: [...byName.values()] };
    }),
    exclusions: waterfall
      .filter((step) => step.category === "deduction")
      .map((step) => ({ label: step.label, amount: step.amount })),
    statusAmounts,
  };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/**
 * The period of equal length that ends the day before `dateFrom`, for comparing a period with the
 * one before it. Null when the range is open-ended or not an ISO `YYYY-MM-DD` range.
 */
export function previousPeriodRange(
  dateFrom: string,
  dateTo: string,
): { dateFrom: string; dateTo: string } | null {
  if (!ISO_DAY.test(dateFrom) || !ISO_DAY.test(dateTo)) return null;
  const from = Date.parse(`${dateFrom}T00:00:00Z`);
  const to = Date.parse(`${dateTo}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  const days = Math.round((to - from) / DAY_MS) + 1;
  const previousTo = from - DAY_MS;
  const previousFrom = previousTo - (days - 1) * DAY_MS;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { dateFrom: iso(previousFrom), dateTo: iso(previousTo) };
}
