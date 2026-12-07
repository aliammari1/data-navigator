"use client";

/**
 * Shared ECharts surface.
 *
 * Routes every telecom chart through the platform foundation:
 *   - Heavy charts render off the main thread via `<OffscreenChart>` (ECharts
 *     core in an OffscreenCanvas worker — see `@dn/visualization`).
 *   - When OffscreenCanvas/Worker is unavailable, it falls back to
 *     `echarts-for-react` fed the SAME tree-shaken `echarts` core (never the
 *     full build), so we keep one registry and a small bundle.
 *
 * This replaces the per-component `import ReactECharts from "echarts-for-react"`
 * (full build, main-thread rasterization) the charts used before.
 *
 * Theme reactivity
 * ----------------
 * The telecom `build*Option` builders resolve theme colors (shadcn CSS tokens)
 * to canvas-safe rgb/rgba strings AT BUILD TIME on the main thread, because the
 * render worker has no DOM and can't read CSS vars. The components that call the
 * builders `useMemo` the option on data-only deps, so flipping light/dark does
 * NOT rebuild it — the chart would keep the previous theme's colors.
 *
 * `<EChart>` closes that gap: it watches `document.documentElement`'s theme class
 * and, on a flip, re-tints the current option (`retintOption`, swapping the old
 * palette for the freshly-resolved one) so the worker re-renders with the active
 * theme. It also bumps a `key` so the OffscreenCanvas re-inits cleanly with the
 * new colors. No new deps; offline-safe.
 */

import { cn } from "@dn/ui/utils";
import ReactEChartsCore from "echarts-for-react/lib/core";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { type ChartTheme, chartTheme, retintOption } from "../chart-theme.js";
import { type EChartsOption, echarts } from "../echarts-core.js";
import { OffscreenChart } from "./OffscreenChart.js";

/**
 * `echarts-for-react/lib/core` is CommonJS (`exports.default`), so under some
 * CJS→ESM interop modes the default import is the exports object rather than the
 * component, which React rejects with "Element type is invalid ... got: object".
 * Unwrap it once here so every host bundler gets the component.
 */
const ReactECharts =
  (ReactEChartsCore as unknown as { default?: typeof ReactEChartsCore }).default ??
  ReactEChartsCore;

/** The part of an ECharts mouse event the charts read. */
export interface ChartClickEvent {
  componentType?: string;
  dataType?: string;
  name?: string;
  data?: { name?: string };
}

const FallbackChart = memo(function FallbackChart({
  option,
  height,
  className,
  theme,
  onClick,
}: {
  option: EChartsOption;
  height: number;
  className?: string;
  theme?: string;
  onClick?: (event: ChartClickEvent) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReactEChartsCore | null>(null);
  const isTest = typeof process !== "undefined" && process.env.NODE_ENV === "test";
  const [hasDimensions, setHasDimensions] = useState(isTest);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (container.clientWidth > 0) {
      setHasDimensions(true);
    }

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(([entry]) => {
        if (entry && entry.contentRect.width > 0) {
          setHasDimensions(true);
          chartRef.current?.getEchartsInstance()?.resize();
        }
      });
      ro.observe(container);
      return () => ro.disconnect();
    } else {
      setHasDimensions(true);
    }
  }, []);

  useEffect(() => {
    if (hasDimensions) {
      const raf = requestAnimationFrame(() => {
        chartRef.current?.getEchartsInstance()?.resize();
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [hasDimensions]);

  return (
    <div
      ref={containerRef}
      className={cn("w-full relative min-w-0 overflow-hidden", className)}
      style={{ height, width: "100%" }}
    >
      {hasDimensions && (
        <ReactECharts
          ref={chartRef}
          echarts={echarts}
          option={option}
          style={{ height, width: "100%" }}
          className="w-full h-full"
          theme={theme}
          opts={{ renderer: "canvas" }}
          onEvents={onClick ? { click: onClick } : undefined}
        />
      )}
    </div>
  );
});

export interface EChartProps {
  /** ECharts option object (the `build*Option` builders return these). */
  option: object;
  height: number;
  className?: string;
  theme?: string;
  /**
   * Click handler for chart elements. Interaction needs the main-thread renderer (the off-main-thread
   * canvas has no event channel), so a chart that sets this always uses it.
   */
  onClick?: (event: ChartClickEvent) => void;
}

/** The resolved theme class currently applied to <html> ("light" | "dark"). */
function readThemeClass(): string {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

export const EChart = memo(function EChart({
  option,
  height,
  className,
  theme,
  onClick,
}: EChartProps) {
  // `themeClass` re-renders this component whenever the active theme flips.
  const [themeClass, setThemeClass] = useState(readThemeClass);

  // Watch the <html> theme class. The provider toggles `light`/`dark` there
  // (see theme-provider.tsx); a class-only MutationObserver keeps us decoupled
  // from the provider context and works in every host (report grid, exports…).
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const next = readThemeClass();
      setThemeClass((current) => (current === next ? current : next));
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // Baseline palette the current `option` reference was built against. A builder
  // resolves colors at build time, so a fresh `option` is assumed to match the
  // theme active at that moment; we recapture the baseline whenever `option`
  // changes and re-tint from it to the active palette on a theme flip.
  const baselineRef = useRef<{ option: object; theme: ChartTheme } | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `themeClass` is the flip signal — it must stay a dep so the memo re-runs on a theme change, even though the comparison happens through `baselineRef` rather than reading `themeClass` directly.
  const themedOption = useMemo(() => {
    const active = chartTheme();
    const baseline = baselineRef.current;

    // New `option` reference (data-driven rebuild) → it already carries the
    // active theme's colors. Adopt it and its palette as the new baseline.
    if (!baseline || baseline.option !== option) {
      baselineRef.current = { option, theme: active };
      return option;
    }

    // Same `option`, but the theme class flipped → re-tint the stale option
    // from its baseline palette to the active one.
    const retinted = retintOption(option, baseline.theme, active) as object;
    baselineRef.current = { option, theme: active };
    return retinted;
  }, [option, themeClass]);

  const opt = themedOption as EChartsOption;
  if (onClick) {
    return (
      <FallbackChart
        key={themeClass}
        option={opt}
        height={height}
        className={cn("w-full", className)}
        theme={theme}
        onClick={onClick}
      />
    );
  }
  return (
    <OffscreenChart
      // Re-init the OffscreenCanvas on a theme flip so the worker picks up the
      // newly-resolved colors cleanly (mirrors the re-tinted option).
      key={themeClass}
      option={opt}
      height={height}
      className={cn("w-full", className)}
      theme={theme}
      fallback={
        <FallbackChart
          option={opt}
          height={height}
          className={cn("w-full", className)}
          theme={theme}
        />
      }
    />
  );
});
