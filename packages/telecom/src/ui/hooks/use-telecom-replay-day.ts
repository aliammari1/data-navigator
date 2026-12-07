"use client";

import { useEffect, useState } from "react";
import { fetchReplayDates, fetchReplayDay, type ReplayDayData } from "../../domain/replay-day";
import { useTelecomTimeStore } from "../../domain/telecom-time-store";
import type * as Types from "../../domain/types";

export function useTelecomReplayDay(
  dashboardLoaded: boolean,
  dashboardTableName: string,
  mapping: Types.ColumnMapping,
  statusMapping: Types.StatusMapping[],
) {
  const [replayDates, setReplayDates] = useState<string[]>([]);
  const replayDate = useTelecomTimeStore((state) => state.replayDate);
  const setReplayDate = useTelecomTimeStore((state) => state.setReplayDate);
  const syncDatasetDates = useTelecomTimeStore((state) => state.syncDatasetDates);
  const [replayDay, setReplayDay] = useState<ReplayDayData | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);

  useEffect(() => {
    if (!dashboardLoaded || !dashboardTableName) {
      setReplayDates([]);
      syncDatasetDates([]);
      setReplayDate(null, false);
      setReplayDay(null);
      setReplayError(null);
      return;
    }
    let cancelled = false;
    void fetchReplayDates(dashboardTableName, mapping)
      .then((dates) => {
        if (cancelled) return;
        setReplayDates(dates);
        syncDatasetDates(dates);
        setReplayError(null);
        const current = useTelecomTimeStore.getState().replayDate;
        if (current && !dates.includes(current)) {
          setReplayDate(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReplayDates([]);
          syncDatasetDates([]);
          setReplayDate(null, false);
          setReplayError("Dates indisponibles pour ce jeu de données.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, dashboardTableName, mapping, setReplayDate, syncDatasetDates]);

  useEffect(() => {
    if (!dashboardLoaded || !dashboardTableName || !replayDate) {
      setReplayDay(null);
      setReplayLoading(false);
      return;
    }
    let cancelled = false;
    setReplayLoading(true);
    setReplayError(null);
    setReplayDay(null);
    void fetchReplayDay(dashboardTableName, mapping, statusMapping, replayDate)
      .then((day) => {
        if (!cancelled) setReplayDay(day);
      })
      .catch(() => {
        if (!cancelled) {
          setReplayDay(null);
          setReplayError("Le rejeu du jour n'a pas pu être calculé.");
        }
      })
      .finally(() => {
        if (!cancelled) setReplayLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dashboardLoaded, dashboardTableName, mapping, statusMapping, replayDate]);

  return {
    replayDates,
    replayDate,
    setReplayDate,
    replayDay,
    replayLoading,
    replayError,
  };
}
