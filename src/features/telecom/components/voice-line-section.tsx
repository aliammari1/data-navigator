"use client";

import { useMemo, useState } from "react";
import type { SpecChRow, SpecChStatusRow } from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import { cn } from "@/shared/utils";
import { type ChannelGroup, GroupSummaryChart } from "./group-summary-chart";
import { SpecChannelTable } from "./spec-channel-table";

export interface VoiceLineSectionProps {
  ttcash: ChannelDef[];
  voucher: ChannelDef[];
  evoucherOnDemand?: ChannelDef[];
  legacyVoucher?: ChannelDef[];
  tbtVoucher?: ChannelDef[];
  lineType?: "fixe" | "mobile";
  dateFrom: string;
  dateTo: string;
  fetchSpecChannelStats: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<{ rows: SpecChRow[]; total: SpecChRow }>;
  fetchSpecCanalStatusMatrix?: (
    channels: ChannelDef[],
    dateFrom: string,
    dateTo: string,
  ) => Promise<SpecChStatusRow[]>;
}

export function VoiceLineSection({
  ttcash,
  voucher,
  evoucherOnDemand,
  legacyVoucher,
  tbtVoucher,
  lineType = "fixe",
  dateFrom,
  dateTo,
  fetchSpecChannelStats,
  fetchSpecCanalStatusMatrix,
}: VoiceLineSectionProps) {
  const [voucherSubtype, setVoucherSubtype] = useState<string>("all");

  const summaryGroups: ChannelGroup[] = useMemo(() => {
    if (legacyVoucher && tbtVoucher) {
      if (lineType === "fixe" && evoucherOnDemand) {
        return [
          { label: "TTCASH (1.1.1.1)", channels: ttcash, color: "#89b4fa" },
          {
            label: "Evoucher On Demand (1.1.1.2.1)",
            channels: evoucherOnDemand,
            color: "#a6e3a1",
          },
          {
            label: "Legacy Voucher (1.1.1.2.2)",
            channels: legacyVoucher,
            color: "#f9e2af",
          },
          {
            label: "TBT Voucher (1.1.1.2.3)",
            channels: tbtVoucher,
            color: "#cba6f7",
          },
        ];
      }
      return [
        { label: "TTCASH (1.1.2.1)", channels: ttcash, color: "#89b4fa" },
        {
          label: "Legacy Voucher (1.1.2.2)",
          channels: legacyVoucher,
          color: "#f9e2af",
        },
        {
          label: "TBT Voucher (1.1.2.3)",
          channels: tbtVoucher,
          color: "#cba6f7",
        },
      ];
    }
    return [
      { label: "TTCASH", channels: ttcash, color: "#89b4fa" },
      { label: "Voucher", channels: voucher, color: "#cba6f7" },
    ];
  }, [ttcash, voucher, evoucherOnDemand, legacyVoucher, tbtVoucher, lineType]);

  const activeVoucherChannels = useMemo(() => {
    switch (voucherSubtype) {
      case "evoucher":
        return evoucherOnDemand ?? voucher;
      case "legacy":
        return legacyVoucher ?? voucher;
      case "tbt":
        return tbtVoucher ?? voucher;
      default:
        return voucher;
    }
  }, [voucherSubtype, voucher, evoucherOnDemand, legacyVoucher, tbtVoucher]);

  const voucherSubtypeTitle = useMemo(() => {
    if (lineType === "fixe") {
      switch (voucherSubtype) {
        case "evoucher":
          return "Niveau 5 · (1.1.1.2.1) Evoucher On Demand (Longueur code: 12, série: 15)";
        case "legacy":
          return "Niveau 5 · (1.1.1.2.2) Legacy Voucher (Longueur code: 14, série: 11)";
        case "tbt":
          return "Niveau 5 · (1.1.1.2.3) TBT Voucher (Longueur code: 13/15, série: 8-12/13)";
        default:
          return "Niveau 5 · (1.1.1.2) Produits : Par Voucher — Vue consolidée (Tous types)";
      }
    }
    switch (voucherSubtype) {
      case "legacy":
        return "Niveau 5 · (1.1.2.2) Legacy Voucher (Longueur code: 14, série: 11)";
      case "tbt":
        return "Niveau 5 · (1.1.2.3) TBT Voucher (Longueur code: 13/15, série: 8-12/13)";
      case "evoucher":
        return "Niveau 5 · Evoucher On Demand (Longueur code: 12, série: 15)";
      default:
        return "Niveau 5 · (1.1.2.2 & 1.1.2.3) Produits : Par Voucher — Vue consolidée (Tous types)";
    }
  }, [voucherSubtype, lineType]);

  const hasSubtypes = Boolean(legacyVoucher && tbtVoucher);

  return (
    <div className="space-y-6">
      <GroupSummaryChart
        groups={summaryGroups}
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecChannelStats={fetchSpecChannelStats}
      />
      <SpecChannelTable
        channels={ttcash}
        dateFrom={dateFrom}
        dateTo={dateTo}
        title={
          lineType === "fixe"
            ? "Niveau 5 · (1.1.1.1) Produits : Par TTCASH (etopup)"
            : "Niveau 5 · (1.1.2.1) Produits : Par TTCASH (etopup)"
        }
        fetchSpecChannelStats={fetchSpecChannelStats}
        fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
      />
      <div className="border-t border-border/30" />

      {/* Voucher Sub-categories Switcher */}
      <div className="space-y-3">
        {hasSubtypes && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-muted/40 border border-border/40 w-fit">
            <button
              type="button"
              onClick={() => setVoucherSubtype("all")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                voucherSubtype === "all"
                  ? "bg-background text-foreground shadow-xs border border-border/60"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Tous Vouchers (§6.1)
            </button>
            {lineType === "fixe" && evoucherOnDemand && (
              <button
                type="button"
                onClick={() => setVoucherSubtype("evoucher")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                  voucherSubtype === "evoucher"
                    ? "bg-background text-primary shadow-xs border border-border/60 font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                (1.1.1.2.1) Evoucher On Demand
              </button>
            )}
            {legacyVoucher && (
              <button
                type="button"
                onClick={() => setVoucherSubtype("legacy")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                  voucherSubtype === "legacy"
                    ? "bg-background text-amber-600 dark:text-amber-400 shadow-xs border border-border/60 font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {lineType === "fixe" ? "(1.1.1.2.2)" : "(1.1.2.2)"} Legacy Voucher
              </button>
            )}
            {tbtVoucher && (
              <button
                type="button"
                onClick={() => setVoucherSubtype("tbt")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                  voucherSubtype === "tbt"
                    ? "bg-background text-purple-600 dark:text-purple-400 shadow-xs border border-border/60 font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {lineType === "fixe" ? "(1.1.1.2.3)" : "(1.1.2.3)"} TBT Voucher
              </button>
            )}
            {lineType === "mobile" && evoucherOnDemand && (
              <button
                type="button"
                onClick={() => setVoucherSubtype("evoucher")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors",
                  voucherSubtype === "evoucher"
                    ? "bg-background text-primary shadow-xs border border-border/60 font-semibold"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Evoucher On Demand
              </button>
            )}
          </div>
        )}

        <SpecChannelTable
          channels={activeVoucherChannels}
          dateFrom={dateFrom}
          dateTo={dateTo}
          title={voucherSubtypeTitle}
          fetchSpecChannelStats={fetchSpecChannelStats}
          fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
        />
      </div>
    </div>
  );
}
