"use client";

import { useVoiceLineSection } from "@/features/telecom/hooks/use-voice-line-section";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";
import type { SpecChRow, SpecChStatusRow } from "@/features/telecom/lib/telecom-data-types";
import { cn } from "@/shared/utils";
import { GroupSummaryChart } from "./group-summary-chart";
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
  const {
    voucherSubtype,
    setVoucherSubtype,
    summaryGroups,
    activeVoucherChannels,
    voucherSubtypeTitle,
    hasSubtypes,
  } = useVoiceLineSection({
    ttcash,
    voucher,
    evoucherOnDemand,
    legacyVoucher,
    tbtVoucher,
    lineType,
  });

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
        title="TTCASH (etopup)"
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
              Tous Vouchers (Recharge Voix)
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
                Evoucher On Demand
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
                Legacy Voucher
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
                TBT Voucher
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
