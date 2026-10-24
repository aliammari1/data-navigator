"use client";

import { useEffect, useMemo, useState } from "react";
import {
  type BrandRow,
  fetchAvailableDays,
  fetchBrandBreakdown,
  fetchPeriodKPI,
  type PeriodKPI,
} from "@/features/telecom/lib/period-queries";
import {
  defaultPeriod,
  initialAvailablePeriod,
  type PeriodValue,
  periodCardValues,
  presentBrandBreakdownRows,
  previousPeriod,
} from "@/features/telecom/lib/period-view-model";
import type { ColumnMapping } from "@/features/telecom/types";

export type PeriodStudioTabKey = "overview" | "compare" | "leaderboard" | "anomaly" | "brands";

export function usePeriodStudio(
  table: string,
  mapping: ColumnMapping,
  initialPeriod?: PeriodValue,
) {
  const [period, setPeriod] = useState<PeriodValue>(initialPeriod ?? defaultPeriod());
  const [appliedPeriod, setAppliedPeriod] = useState<PeriodValue | null>(null);
  const [kpi, setKpi] = useState<PeriodKPI | null>(null);
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [daysLoading, setDaysLoading] = useState(true);
  const [daysError, setDaysError] = useState<string | null>(null);
  const [daysRetry, setDaysRetry] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultsRetry, setResultsRetry] = useState(0);
  const [tab, setTab] = useState<PeriodStudioTabKey>("overview");

  useEffect(() => {
    if (!table || !mapping?.transactionDate) {
      setDays([]);
      setDaysLoading(false);
      setDaysError(null);
      return;
    }
    let cancelled = false;
    setDays([]);
    setDaysLoading(true);
    setDaysError(null);
    void fetchAvailableDays(table, mapping)
      .then((nextDays) => {
        if (cancelled) return;
        setDays(nextDays);
        if (nextDays.length > 0 && !appliedPeriod) {
          const nextPeriod = initialAvailablePeriod(nextDays);
          if (nextPeriod) {
            setPeriod(nextPeriod);
            setAppliedPeriod(nextPeriod);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setDaysError("Impossible de charger les dates disponibles.");
      })
      .finally(() => {
        if (!cancelled) setDaysLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [table, mapping, appliedPeriod, daysRetry]);

  useEffect(() => {
    if (!table || !appliedPeriod || !mapping?.transactionDate) {
      setKpi(null);
      setBrands([]);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setKpi(null);
    setBrands([]);
    setLoading(true);
    setError(null);
    void Promise.all([
      fetchPeriodKPI(table, mapping, appliedPeriod.from, appliedPeriod.to),
      fetchBrandBreakdown(table, mapping, appliedPeriod.from, appliedPeriod.to, 20),
    ])
      .then(([k, b]) => {
        if (cancelled) return;
        setKpi(k);
        setBrands(b);
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de calculer les résultats de cette période.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [table, mapping, appliedPeriod, resultsRetry]);

  const compareInitial = useMemo(() => {
    const a = appliedPeriod ?? period;
    return { a, b: previousPeriod(a) };
  }, [appliedPeriod, period]);

  const cardValues = kpi ? periodCardValues(kpi) : null;
  const brandRows = useMemo(() => presentBrandBreakdownRows(brands), [brands]);

  return {
    period,
    setPeriod,
    appliedPeriod,
    setAppliedPeriod,
    kpi,
    days,
    daysLoading,
    daysError,
    retryDays: () => setDaysRetry((value) => value + 1),
    loading,
    error,
    retryResults: () => setResultsRetry((value) => value + 1),
    tab,
    setTab,
    compareInitial,
    cardValues,
    brandRows,
    brands,
  };
}
