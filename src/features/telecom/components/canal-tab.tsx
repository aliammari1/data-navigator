"use client";

import { fr } from "date-fns/locale";
import {
  ArrowUpRight,
  BarChart2,
  CalendarDays,
  CalendarIcon,
  Clock,
  FileText,
  Filter,
  Layers,
  RotateCcw,
  Tag,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import type { DateRange } from "react-day-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCanalDate, isoDaysAgo } from "@/features/telecom/lib/canal-dates";
import {
  DATA_SUMMARY_GROUPS,
  RECHARGE_SUMMARY_GROUPS,
  VOIX_SUMMARY_GROUPS,
  VOUCHER_CONVERGENT_SUMMARY_GROUPS,
  VOUCHER_FOR_PAYMENT_GENERATION,
  VOUCHER_FOR_PAYMENT_REDEMPTION,
  VOUCHER_PAYMENT_SUMMARY_GROUPS,
} from "@/features/telecom/lib/canal-groups";
import { fetchAvailableDays } from "@/features/telecom/lib/period-queries";
import {
  fetchSpecCanalStatusMatrix as _fetchSpecCanalStatusMatrix,
  fetchSpecChannelStats as _fetchSpecChannelStats,
  fetchSpecStatusStats as _fetchSpecStatusStats,
  fetchSpecUnitAmountStats as _fetchSpecUnitAmountStats,
  type SpecChRow,
  type SpecChStatusRow,
} from "@/features/telecom/lib/queries";
import {
  BILL_PAYMENT_CHANNELS,
  type ChannelDef,
  CREDIT_TRANSFER,
  EVOUCHER_ON_DEMAND_GENERATION,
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
  VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY,
  VOUCHER_CONVERGENT_CARTE_GENERATION,
  VOUCHER_CONVERGENT_CARTE_REFUND,
  VOUCHER_FOR_PAYMENT,
} from "@/features/telecom/lib/report-engine";
import type { ColumnMapping } from "@/features/telecom/types";
import { cn } from "@/shared/utils";
import { CanalComparePanel } from "./canal-compare-panel";
import { CanalSunburstExplorer } from "./canal-sunburst-explorer";
import { CL1 } from "./cl1";
import { CL2 } from "./cl2";
import { CL3 } from "./cl3";
import { SpecChannelTable } from "./spec-channel-table";
import { SpecStatusTable } from "./spec-status-table";
import { SpecUnitAmountTable } from "./spec-unit-amount-table";
import { VoiceLineSection } from "./voice-line-section";

// ─── ISO date helpers (local calendar days, lexicographically comparable) ────

function parseISODate(iso: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? undefined : dt;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDaysISO(iso: string, delta: number): string {
  const dt = parseISODate(iso);
  if (!dt) return iso;
  dt.setDate(dt.getDate() + delta);
  return toISODate(dt);
}

/** First day of the month containing `d`. */
function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Shift a date by whole months (day clamped by the Date constructor). */
function addMonths(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + delta, 1);
}

/** Inclusive day count, or null when the range is incomplete / invalid. */
function diffDaysInclusive(from: string, to: string): number | null {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b || a > b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

// ─── Shadcn range picker: one gesture for the whole period ────────────────────
// A single button opens a French two-month calendar in range mode. The range is
// atomic (both ends or neither), so the "Du without Au" dead-end disappears.

function CanalRangePicker({
  from,
  to,
  min,
  max,
  active,
  availableDays,
  onRange,
}: {
  from: string;
  to: string;
  min: string;
  max: string;
  active: boolean;
  availableDays: string[];
  onRange: (from: string, to: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const fromDate = parseISODate(from);
  const toDate = parseISODate(to);
  const minDate = parseISODate(min);
  const maxDate = parseISODate(max);
  // Only days present in the document are selectable — gaps inside [min, max]
  // with no data stay disabled instead of silently returning empty blocks.
  const availableSet = useMemo(() => new Set(availableDays), [availableDays]);
  const selected: DateRange | undefined = fromDate ? { from: fromDate, to: toDate } : undefined;
  // Open on the selection (or the newest data). When the anchor sits in the
  // last live month, back up one pane so both months hold selectable days
  // instead of showing a fully dead trailing month.
  const anchor = toDate ?? maxDate ?? fromDate ?? minDate;
  const anchorIsLastMonth =
    anchor !== undefined &&
    maxDate !== undefined &&
    anchor.getFullYear() === maxDate.getFullYear() &&
    anchor.getMonth() === maxDate.getMonth();
  const defaultMonth =
    anchor === undefined
      ? undefined
      : anchorIsLastMonth
        ? addMonths(startOfMonth(anchor), -1)
        : startOfMonth(anchor);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={active ? "secondary" : "outline"}
          size="sm"
          aria-label="Choisir une période personnalisée"
          className={cn(
            "h-8 gap-1.5 px-2.5 text-[11px] tabular-nums transition-colors duration-200",
            active && "border-primary/40 bg-primary/10 font-semibold text-primary",
            !from && !to && "font-normal text-muted-foreground",
          )}
        >
          <CalendarIcon className="h-3 w-3 shrink-0 opacity-70" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={from || to ? `${from}|${to}` : "empty"}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.14 }}
            >
              {from || to ? (
                <span>
                  {formatCanalDate(from)} → {formatCanalDate(to)}
                </span>
              ) : (
                <span>Période personnalisée</span>
              )}
            </motion.span>
          </AnimatePresence>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="range"
          locale={fr}
          numberOfMonths={2}
          selected={selected}
          defaultMonth={defaultMonth}
          startMonth={minDate}
          endMonth={maxDate}
          disabled={(date) => {
            const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            if (availableSet.size > 0) return !availableSet.has(toISODate(day));
            if (minDate && day < minDate) return true;
            if (maxDate && day > maxDate) return true;
            return false;
          }}
          onSelect={(range) => {
            if (!range?.from) {
              onRange("", "");
              return;
            }
            onRange(toISODate(range.from), range.to ? toISODate(range.to) : "");
          }}
        />
        <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {from || to ? (
              <>
                {formatCanalDate(from)} → {formatCanalDate(to)}
              </>
            ) : (
              "Cliquez deux dates : début puis fin"
            )}
          </span>
          {(from || to) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onRange("", "");
                setOpen(false);
              }}
              className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              Effacer
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── CanalTab ─────────────────────────────────────────────────────────────────

export const CanalTab = memo(function CanalTab({
  getTableName,
  mapping,
}: {
  getTableName: () => string;
  mapping: ColumnMapping;
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [availableDays, setAvailableDays] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    const table = getTableName();
    if (!table) return;
    fetchAvailableDays(table, mapping)
      .then((days) => {
        if (days && days.length > 0) {
          setAvailableDays(days);
        }
      })
      .catch(() => {});
  }, [getTableName, mapping]);

  const minD = availableDays[availableDays.length - 1] ?? "";
  const maxD = availableDays[0] ?? "";
  const hasAvailableDays = availableDays.length > 0;

  // ── User journey: orient → act fast (presets) → go precise (calendars) ──
  // Anchor on real data coverage when known, otherwise fall back to today.
  const anchorMax = maxD || isoDaysAgo(0);
  const anchorMin = minD || isoDaysAgo(29);
  const clampFrom = (iso: string) => (hasAvailableDays && iso < anchorMin ? anchorMin : iso);
  const presets = [
    {
      id: "all",
      label: "Toute la donnée",
      icon: CalendarDays,
      from: minD,
      to: maxD,
    },
    {
      id: "last",
      label: "Dernier jour",
      icon: Clock,
      from: anchorMax,
      to: anchorMax,
    },
    {
      id: "7d",
      label: "7 jours",
      icon: undefined,
      from: hasAvailableDays ? clampFrom(addDaysISO(anchorMax, -6)) : isoDaysAgo(6),
      to: hasAvailableDays ? anchorMax : isoDaysAgo(0),
    },
    {
      id: "30d",
      label: "30 jours",
      icon: undefined,
      from: hasAvailableDays ? clampFrom(addDaysISO(anchorMax, -29)) : isoDaysAgo(29),
      to: hasAvailableDays ? anchorMax : isoDaysAgo(0),
    },
  ];
  const isFiltered = Boolean(dateFrom || dateTo);
  const selectedDays = dateFrom && dateTo ? diffDaysInclusive(dateFrom, dateTo) : null;
  const fullRangeDays = minD && maxD ? diffDaysInclusive(minD, maxD) : null;
  const isPartial = isFiltered && selectedDays === null;

  const pickRange = (nextFrom: string, nextTo: string) => {
    setDateFrom(nextFrom);
    setDateTo(nextTo);
  };
  const isCustomRange = isFiltered && !presets.some((p) => dateFrom === p.from && dateTo === p.to);

  const fetchSpecChannelStats = useCallback(
    (
      channels: ChannelDef[],
      df: string,
      dt: string,
    ): Promise<{ rows: SpecChRow[]; total: SpecChRow }> =>
      _fetchSpecChannelStats(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );
  const fetchSpecStatusStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) =>
      _fetchSpecStatusStats(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );
  const fetchSpecUnitAmountStats = useCallback(
    (channels: ChannelDef[], df: string, dt: string) =>
      _fetchSpecUnitAmountStats(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );
  const fetchSpecCanalStatusMatrix = useCallback(
    (channels: ChannelDef[], df: string, dt: string): Promise<SpecChStatusRow[]> =>
      _fetchSpecCanalStatusMatrix(getTableName(), channels, df, dt, mapping),
    [getTableName, mapping],
  );

  return (
    <div className="space-y-3 pb-10">
      {/* ── Date range filter bar: orient → preset → precise ─────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <Card className="gap-0 py-0">
          <div className="flex flex-wrap items-start justify-between gap-3 p-4 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Filter className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-foreground">
                  Analyse canal par période
                </div>
                <p className="text-[11px] text-muted-foreground">
                  S&apos;applique à Bill Payment, Recharge, Voucher et Credit Transfer.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {hasAvailableDays ? (
                <Badge
                  variant="outline"
                  className="gap-1.5 text-[10px] font-normal text-muted-foreground"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="tabular-nums">
                    {formatCanalDate(minD)} → {formatCanalDate(maxD)}
                  </span>
                  {fullRangeDays !== null && (
                    <span className="tabular-nums text-muted-foreground/70">
                      · {fullRangeDays} j
                    </span>
                  )}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="gap-1.5 text-[10px] font-normal text-muted-foreground"
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/50" />
                  Chargement des dates…
                </Badge>
              )}
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={!isFiltered ? "all" : selectedDays !== null ? "range" : "partial"}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex"
                >
                  {!isFiltered ? (
                    <Badge variant="secondary" className="text-[10px]">
                      Toutes les données
                      {fullRangeDays !== null && (
                        <span className="tabular-nums"> · {fullRangeDays} j</span>
                      )}
                    </Badge>
                  ) : selectedDays !== null ? (
                    <Badge className="text-[10px] tabular-nums">
                      {formatCanalDate(dateFrom)} → {formatCanalDate(dateTo)} · {selectedDays} j
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px] text-amber-600">
                      Sélection incomplète
                    </Badge>
                  )}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>

          <Separator />

          <div className="flex flex-wrap items-center gap-2 p-4 pt-3">
            {presets.map((preset) => {
              const Icon = preset.icon;
              const active = dateFrom === preset.from && dateTo === preset.to;
              return (
                <Button
                  key={preset.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={active}
                  onClick={() => {
                    setDateFrom(preset.from);
                    setDateTo(preset.to);
                  }}
                  className={cn(
                    "relative h-8 gap-1.5 px-2.5 text-[11px] transition-colors duration-200",
                    active
                      ? "border-primary/40 font-semibold text-primary"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="canal-preset-pill"
                      transition={{ duration: 0.25, ease: [0.32, 0.72, 0, 1] }}
                      className="absolute inset-0 rounded-md bg-primary/10"
                      aria-hidden
                    />
                  )}
                  <span className="relative flex items-center gap-1.5">
                    {Icon && <Icon className="h-3 w-3" />}
                    {preset.label}
                  </span>
                </Button>
              );
            })}

            <Separator orientation="vertical" className="mx-1 hidden h-6 sm:block" />

            <CanalRangePicker
              from={dateFrom}
              to={dateTo}
              min={minD}
              max={maxD}
              active={isCustomRange}
              availableDays={availableDays}
              onRange={pickRange}
            />
            {selectedDays !== null && selectedDays > 1 && (
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {selectedDays} jours
              </span>
            )}

            <div className="ms-auto flex items-center gap-2">
              {isFiltered && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                  }}
                  className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3 w-3" /> Réinitialiser
                </Button>
              )}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant={compareOpen ? "secondary" : "outline"}
                      size="sm"
                      aria-pressed={compareOpen}
                      onClick={() => setCompareOpen((v) => !v)}
                      className={cn(
                        "h-8 gap-1.5 px-3 text-xs font-medium",
                        compareOpen && "border-primary/50 bg-primary/10 font-semibold text-primary",
                      )}
                    >
                      <BarChart2 className="h-3 w-3" />
                      Comparer les canaux
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-55 text-xs">
                    Comparez 2 à 4 groupes de canaux côte à côte.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>

          {isPartial && (
            <p className="px-4 pb-3 text-[11px] text-amber-600 dark:text-amber-400">
              Choisissez une date de fin pour appliquer le filtre — ou réinitialisez pour voir
              toutes les données.
            </p>
          )}

          {/* ── Comparison opens here, right under its button ──────────── */}
          <AnimatePresence initial={false}>
            {compareOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
                className="overflow-hidden"
              >
                <Separator />
                <div className="space-y-3 p-4 pt-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-primary">
                    <BarChart2 className="h-3.5 w-3.5" />
                    Comparaison des canaux
                    <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                      — sélectionnez 2 à 4 groupes
                    </span>
                    <span className="ms-auto text-[10px] font-normal tabular-nums text-muted-foreground">
                      {selectedDays !== null
                        ? `${formatCanalDate(dateFrom)} → ${formatCanalDate(dateTo)}`
                        : "Toutes les données"}
                    </span>
                  </div>
                  <CanalComparePanel
                    dateFrom={dateFrom}
                    dateTo={dateTo}
                    fetchSpecChannelStats={fetchSpecChannelStats}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Card>
      </motion.div>

      {/* ── Interactive sunburst explorer: click a section → its statuses ── */}
      <CanalSunburstExplorer
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
      />

      {/* ── I. Bill Payment ────────────────────────────────────── */}
      <CL1
        title="I. Bill Payment"
        defaultOpen
        icon={FileText}
        accentBg="bg-blue-500/15"
        accentColor="text-blue-600 dark:text-blue-400"
        accentGlow="bg-linear-to-r from-blue-500/0 via-blue-500/50 to-blue-500/0"
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecChannelStats={fetchSpecChannelStats}
      >
        <SpecChannelTable
          channels={BILL_PAYMENT_CHANNELS}
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
          fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
        />
      </CL1>

      {/* ── II. Recharge ──────────────────────────────────────────────── */}
      <CL1
        title="II. Recharge"
        icon={Zap}
        accentBg="bg-emerald-500/15"
        accentColor="text-emerald-600 dark:text-emerald-400"
        accentGlow="bg-linear-to-r from-emerald-500/0 via-emerald-500/50 to-emerald-500/0"
        summaryGroups={RECHARGE_SUMMARY_GROUPS}
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecChannelStats={fetchSpecChannelStats}
      >
        {/* 1. Recharge Voix */}
        <CL2
          title="1. Recharge Voix"
          summaryGroups={VOIX_SUMMARY_GROUPS}
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
        >
          {/* Lignes Fixes */}
          <CL3 title="Lignes Fixes">
            <VoiceLineSection
              lineType="fixe"
              ttcash={RECHARGE_VOICE_FIXED_TTCASH}
              voucher={RECHARGE_VOICE_FIXED_VOUCHER}
              evoucherOnDemand={RECHARGE_VOICE_FIXED_VOUCHER_EVOUCHER}
              legacyVoucher={RECHARGE_VOICE_FIXED_VOUCHER_LEGACY}
              tbtVoucher={RECHARGE_VOICE_FIXED_VOUCHER_TBT}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecChannelStats={fetchSpecChannelStats}
              fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
            />
          </CL3>
          {/* Lignes Mobiles */}
          <CL3 title="Lignes Mobiles">
            <VoiceLineSection
              lineType="mobile"
              ttcash={RECHARGE_VOICE_MOBILE_TTCASH}
              voucher={RECHARGE_VOICE_MOBILE_VOUCHER}
              legacyVoucher={RECHARGE_VOICE_MOBILE_VOUCHER_LEGACY}
              tbtVoucher={RECHARGE_VOICE_MOBILE_VOUCHER_TBT}
              evoucherOnDemand={RECHARGE_VOICE_MOBILE_VOUCHER_EVOUCHER}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecChannelStats={fetchSpecChannelStats}
              fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
            />
          </CL3>
        </CL2>

        {/* 2. Recharge DATA */}
        <CL2
          title="2. Recharge DATA (Mobiles)"
          summaryGroups={DATA_SUMMARY_GROUPS}
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
        >
          <CL3 title="Internet Sabba (électronique)">
            <SpecChannelTable
              channels={RECHARGE_DATA_SABBA}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecChannelStats={fetchSpecChannelStats}
              fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
            />
          </CL3>
          <CL3 title="Evoucher DATA">
            <SpecChannelTable
              channels={RECHARGE_DATA_EVOUCHER}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecChannelStats={fetchSpecChannelStats}
              fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
            />
          </CL3>
        </CL2>
      </CL1>

      {/* ── III. Voucher For Payment ─────────────────────────────────── */}
      <CL1
        title="III. Voucher For Payment"
        icon={Tag}
        accentBg="bg-cyan-500/15"
        accentColor="text-cyan-600 dark:text-cyan-400"
        accentGlow="bg-linear-to-r from-cyan-500/0 via-cyan-500/50 to-cyan-500/0"
        summaryGroups={VOUCHER_PAYMENT_SUMMARY_GROUPS}
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecChannelStats={fetchSpecChannelStats}
      >
        <CL2 title="Statuts consolidés">
          <SpecStatusTable
            channels={VOUCHER_FOR_PAYMENT}
            dateFrom={dateFrom}
            dateTo={dateTo}
            fetchSpecStatusStats={fetchSpecStatusStats}
          />
        </CL2>
        <CL2
          title="1. Génération"
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
        >
          <SpecChannelTable
            channels={VOUCHER_FOR_PAYMENT_GENERATION}
            dateFrom={dateFrom}
            dateTo={dateTo}
            fetchSpecChannelStats={fetchSpecChannelStats}
            fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
          />
        </CL2>
        <CL2
          title="2. Rédemption & Remboursement"
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
        >
          <SpecChannelTable
            channels={VOUCHER_FOR_PAYMENT_REDEMPTION}
            dateFrom={dateFrom}
            dateTo={dateTo}
            fetchSpecChannelStats={fetchSpecChannelStats}
            fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
          />
        </CL2>
      </CL1>

      {/* ── IV. Credit Transfer ──────────────────────────────────────── */}
      <CL1
        title="IV. Credit Transfer"
        icon={ArrowUpRight}
        accentBg="bg-orange-500/15"
        accentColor="text-orange-600 dark:text-orange-400"
        accentGlow="bg-linear-to-r from-orange-500/0 via-orange-500/50 to-orange-500/0"
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecChannelStats={fetchSpecChannelStats}
      >
        <CL2 title="Statuts consolidés">
          <SpecStatusTable
            channels={CREDIT_TRANSFER}
            dateFrom={dateFrom}
            dateTo={dateTo}
            fetchSpecStatusStats={fetchSpecStatusStats}
          />
        </CL2>
        <SpecChannelTable
          channels={CREDIT_TRANSFER}
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
          fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
        />
      </CL1>

      {/* ── V. Voucher Convergent Management ─────────────────────────── */}
      <CL1
        title="V. Voucher Convergent Management"
        icon={Layers}
        accentBg="bg-lime-500/15"
        accentColor="text-lime-600 dark:text-lime-400"
        accentGlow="bg-linear-to-r from-lime-500/0 via-lime-500/50 to-lime-500/0"
        summaryGroups={VOUCHER_CONVERGENT_SUMMARY_GROUPS}
        dateFrom={dateFrom}
        dateTo={dateTo}
        fetchSpecChannelStats={fetchSpecChannelStats}
      >
        <CL2
          title="1. Evoucher on Demand (Génération)"
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
        >
          <SpecStatusTable
            channels={EVOUCHER_ON_DEMAND_GENERATION}
            dateFrom={dateFrom}
            dateTo={dateTo}
            fetchSpecStatusStats={fetchSpecStatusStats}
          />
          <SpecChannelTable
            channels={EVOUCHER_ON_DEMAND_GENERATION}
            dateFrom={dateFrom}
            dateTo={dateTo}
            fetchSpecChannelStats={fetchSpecChannelStats}
            fetchSpecCanalStatusMatrix={fetchSpecCanalStatusMatrix}
          />
        </CL2>
        <CL2
          title="2. Carte & Ticket de recharge"
          dateFrom={dateFrom}
          dateTo={dateTo}
          fetchSpecChannelStats={fetchSpecChannelStats}
        >
          <CL3 title="Génération">
            <SpecUnitAmountTable
              channels={VOUCHER_CONVERGENT_CARTE_GENERATION}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecUnitAmountStats={fetchSpecUnitAmountStats}
            />
          </CL3>
          <CL3 title="Activation des cartes">
            <SpecUnitAmountTable
              channels={VOUCHER_CONVERGENT_CARTE_ACTIVATION_ONLY}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecUnitAmountStats={fetchSpecUnitAmountStats}
            />
          </CL3>
          <CL3 title="Remboursement suite activation (Refund)">
            <SpecUnitAmountTable
              channels={VOUCHER_CONVERGENT_CARTE_REFUND}
              dateFrom={dateFrom}
              dateTo={dateTo}
              fetchSpecUnitAmountStats={fetchSpecUnitAmountStats}
            />
          </CL3>
        </CL2>
      </CL1>
    </div>
  );
});
