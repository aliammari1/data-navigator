"use client";

import { CheckCircle2, CircleDollarSign, Search, Sparkles, XCircle } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isRevenueChannel, REVENUE_KPI_CHANNELS } from "@/features/telecom/lib/report-engine";
import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import { cn } from "@/shared/utils";

export const RevenueConfigPanel = memo(function RevenueConfigPanel() {
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "revenue" | "non-revenue">("all");

  const channelsWithMeta = useMemo(() => {
    return REVENUE_KPI_CHANNELS.map((channel) => {
      const isRev = channel.isRevenue ?? isRevenueChannel(channel.name);
      let justification = "Transaction commerciale directe, génératrice de chiffre d'affaires.";
      if (!isRev) {
        if (channel.name.includes("USSD 170")) {
          justification = "Canal interne de service / maintenance (Layer 6).";
        } else if (channel.name.includes("Callcenter")) {
          justification = "Recharges service client / assistance (gratuité / compensation).";
        } else if (channel.name.includes("Bonus DTone")) {
          justification = "Bonus de transfert international DTone (non monétisé).";
        } else if (channel.name.includes("Bonus")) {
          justification = "Bonus promotionnel accordé suite à recharge DATA.";
        }
      } else if (channel.name === "POSTE MOBIDINAR") {
        justification = "Marqué Revenu. Critère MSISDN 21692885417.";
      } else if (channel.name === "SMT") {
        justification =
          "Marqué Revenu. Critère MSISDN 21619111222 sur les brands TTCASH fixe et mobile.";
      }

      return {
        ...channel,
        isRev,
        justification,
      };
    });
  }, []);

  const filteredChannels = useMemo(() => {
    return channelsWithMeta.filter((c) => {
      if (typeFilter === "revenue" && !c.isRev) return false;
      if (typeFilter === "non-revenue" && c.isRev) return false;
      if (searchTerm) {
        return (
          c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.condition.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }
      return true;
    });
  }, [channelsWithMeta, typeFilter, searchTerm]);

  const stats = useMemo(() => {
    const total = channelsWithMeta.length;
    const revenueCount = channelsWithMeta.filter((c) => c.isRev).length;
    const nonRevenueCount = total - revenueCount;
    return { total, revenueCount, nonRevenueCount };
  }, [channelsWithMeta]);

  return (
    <div className="space-y-5">
      {/* Overview Card */}
      <Card className="border-border/80 bg-muted/20 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-600 dark:text-emerald-400">
              <CircleDollarSign className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">Type Recharge et KPI Revenu</h3>
              <p className="text-xs text-muted-foreground">
                Sur transactions réussies : Recharge selon Type Recharge (Revenu / Non Revenu) ;{" "}
                {SPEC_CATEGORY_LABELS.billPayment}, {SPEC_CATEGORY_LABELS.creditTransfer} et{" "}
                {SPEC_CATEGORY_LABELS.voucherForPayment} (Rédemption) en intégralité.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              <span>{stats.revenueCount} Canaux Revenu</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <XCircle className="h-4 w-4" />
              <span>{stats.nonRevenueCount} Canaux Non-Revenu</span>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Non Revenu (Type Recharge)</span>
          </div>
          <ul className="mt-2 list-inside list-disc space-y-1 text-muted-foreground">
            <li>
              <strong className="text-foreground">USSD 170</strong> — TTCASH Voix et Internet Sabba
              (Layer 6).
            </li>
            <li>
              <strong className="text-foreground">Callcenter/XV</strong> — Recharge TTCASH Voix
              (MSISDN <code className="font-mono text-[11px]">21692885461</code>). Les canaux
              Voucher homonymes restent Revenu.
            </li>
            <li>
              <strong className="text-foreground">Bonus DTone</strong> et{" "}
              <strong className="text-foreground">Bonus suite recharge DATA</strong>.
            </li>
          </ul>
        </div>
      </Card>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              typeFilter === "all"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Tous les canaux ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter("revenue")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              typeFilter === "revenue"
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Revenu ({stats.revenueCount})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter("non-revenue")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              typeFilter === "non-revenue"
                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Non-Revenu ({stats.nonRevenueCount})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Rechercher par nom ou critère…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Rules List Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filteredChannels.map((c) => (
          <Card
            key={c.name}
            className={cn(
              "p-4 transition-all",
              c.isRev
                ? "border-emerald-500/20 hover:border-emerald-500/40"
                : "border-amber-500/20 hover:border-amber-500/40",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="font-semibold text-sm text-foreground">{c.name}</span>
                <p className="text-[11px] text-muted-foreground">{c.justification}</p>
              </div>

              {c.isRev ? (
                <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] shrink-0">
                  Revenu
                </Badge>
              ) : (
                <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] shrink-0">
                  Non Revenu
                </Badge>
              )}
            </div>

            <div className="mt-3 rounded-md bg-muted/50 p-2 font-mono text-[11px] text-muted-foreground break-all">
              {c.condition}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
});
