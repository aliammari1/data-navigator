"use client";

/**
 * OffscreenChart — renders an ECharts option off the main thread via the shared
 * chart worker + a transferred OffscreenCanvas. When OffscreenCanvas/Worker is
 * unavailable or the option carries non-cloneable functions, renders `fallback`.
 */

import * as Comlink from "comlink";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import type { EChartsOption } from "../echarts-core.js";
import type { ChartWorkerApi } from "../ports.js";
import { getChartProxy, nextChartId } from "./chart-client.js";

function hasFunctionValue(value: unknown, depth = 0): boolean {
  if (value == null || depth > 8) return false;
  if (typeof value === "function") return true;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasFunctionValue(value[i], depth + 1)) return true;
    }
    return false;
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key in obj) {
      if (Object.hasOwn(obj, key)) {
        if (hasFunctionValue(obj[key], depth + 1)) return true;
      }
    }
  }
  return false;
}

export interface OffscreenChartProps {
  option: EChartsOption;
  height: number;
  className?: string;
  theme?: string;
  /** Rendered instead of the canvas when off-main-thread render is unavailable. */
  fallback?: ReactNode;
  /** Optional proxy getter override (defaults to the registered singleton chart client). */
  getProxy?: () => Comlink.Remote<ChartWorkerApi> | null;
  /** Optional chart id allocator override (defaults to the singleton monotonic counter). */
  allocateId?: () => number;
}

export function OffscreenChart({
  option,
  height,
  className,
  theme,
  fallback,
  getProxy = getChartProxy,
  allocateId = nextChartId,
}: OffscreenChartProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const idRef = useRef<number>(allocateId());
  const apiRef = useRef<Comlink.Remote<ChartWorkerApi> | null>(null);
  const transferredRef = useRef(false);
  const disposeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cloneable = useMemo(() => !hasFunctionValue(option), [option]);
  const useFallback = typeof window !== "undefined" && !!fallback && (!getProxy() || !cloneable);

  // biome-ignore lint/correctness/useExhaustiveDependencies: height/theme seed the one-time init; the canvas can only be transferred once on mount, and live updates flow through resize/setOption.
  useEffect(() => {
    const proxy = getProxy();
    const canvas = ref.current;
    if (!proxy || !canvas) return;
    apiRef.current = proxy;
    const id = idRef.current;

    if (disposeTimerRef.current !== null) {
      clearTimeout(disposeTimerRef.current);
      disposeTimerRef.current = null;
    }

    if (!transferredRef.current) {
      let off: OffscreenCanvas;
      try {
        off = canvas.transferControlToOffscreen();
      } catch {
        return;
      }
      transferredRef.current = true;
      const rect = canvas.getBoundingClientRect();
      const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      void proxy.init(
        id,
        Comlink.transfer(off, [off]),
        dpr,
        rect.width || canvas.clientWidth || 600,
        rect.height || height,
        theme,
      );
    }

    const move = (e: PointerEvent) => void proxy.showTip(id, e.offsetX, e.offsetY);
    const leave = () => void proxy.hideTip(id);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    const ro = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) {
        void proxy.resize(id, entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      disposeTimerRef.current = setTimeout(() => {
        void proxy.dispose(id);
        disposeTimerRef.current = null;
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (apiRef.current && transferredRef.current) {
      void apiRef.current.setOption(idRef.current, option);
    }
  }, [option]);

  if (useFallback) {
    return <>{fallback}</>;
  }

  return <canvas ref={ref} className={className} style={{ width: "100%", height }} />;
}
