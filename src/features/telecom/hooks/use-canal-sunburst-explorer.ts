"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_CANAL_CHANNELS } from "@/features/telecom/lib/canal-hierarchy";
import {
  CANAL_SUNBURST_ROOT_ID,
  canalSunburstExplorerViewModel,
} from "@/features/telecom/lib/channel-view-model";
import type { SpecChStatusRow } from "@/features/telecom/lib/queries";
import type { ChannelDef } from "@/features/telecom/lib/report-engine";

type FetchStatusMatrix = (
  channels: ChannelDef[],
  dateFrom: string,
  dateTo: string,
) => Promise<SpecChStatusRow[]>;

function readThemeClass(): "light" | "dark" {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

export function useCanalSunburstExplorer(
  dateFrom: string,
  dateTo: string,
  fetchSpecCanalStatusMatrix: FetchStatusMatrix,
) {
  const [statusRows, setStatusRows] = useState<SpecChStatusRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(CANAL_SUNBURST_ROOT_ID);
  const [viewMode, setViewMode] = useState<"deep" | "synthetic">("deep");
  const [themeClass, setThemeClass] = useState<"light" | "dark">(readThemeClass);

  const fetchRef = useRef(fetchSpecCanalStatusMatrix);
  useEffect(() => {
    fetchRef.current = fetchSpecCanalStatusMatrix;
  }, [fetchSpecCanalStatusMatrix]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setStatusRows(null);
    setError(false);
    fetchRef
      .current(ALL_CANAL_CHANNELS, dateFrom, dateTo)
      .then((rows) => {
        if (!cancelled) setStatusRows(rows);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dateFrom, dateTo]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const obs = new MutationObserver(() => {
      const next = readThemeClass();
      setThemeClass((cur) => (cur === next ? cur : next));
    });
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const vm = useMemo(
    () => canalSunburstExplorerViewModel(statusRows, selectedId, viewMode, themeClass),
    [statusRows, selectedId, viewMode, themeClass],
  );

  return {
    loading,
    error,
    selectedId,
    setSelectedId,
    viewMode,
    setViewMode,
    themeClass,
    rootId: CANAL_SUNBURST_ROOT_ID,
    ...vm,
  };
}
