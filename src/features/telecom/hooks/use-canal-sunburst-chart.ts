"use client";

import type ReactECharts from "echarts-for-react/lib/core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export function useCanalSunburstChart(
  selectedNode: { label: string } | null,
  setSelectedId: (id: string) => void,
) {
  const chartRef = useRef<ReactECharts | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isTest = typeof process !== "undefined" && process.env.NODE_ENV === "test";
  const [hasDimensions, setHasDimensions] = useState(isTest);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (container.clientWidth > 0) setHasDimensions(true);
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(([entry]) => {
        if (entry && entry.contentRect.width > 0) {
          setHasDimensions(true);
          chartRef.current?.getEchartsInstance()?.resize();
        }
      });
      ro.observe(container);
      return () => ro.disconnect();
    }
    setHasDimensions(true);
  }, []);

  useEffect(() => {
    if (hasDimensions) {
      const raf = requestAnimationFrame(() => {
        chartRef.current?.getEchartsInstance()?.resize();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [hasDimensions]);

  const onEvents = useMemo(
    () => ({
      click: (params: { data?: { nodeId?: string } }) => {
        const id = params?.data?.nodeId;
        if (id) setSelectedId(id);
      },
    }),
    [setSelectedId],
  );

  const highlightSelected = useCallback(() => {
    const inst = chartRef.current?.getEchartsInstance?.();
    if (!inst) return;
    inst.dispatchAction({ type: "downplay", seriesIndex: 0 });
    if (selectedNode) {
      inst.dispatchAction({ type: "highlight", seriesIndex: 0, name: selectedNode.label });
    }
  }, [selectedNode]);

  useEffect(() => {
    highlightSelected();
  }, [highlightSelected]);

  return { chartRef, containerRef, hasDimensions, onEvents };
}
