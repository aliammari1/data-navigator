/**
 * Shared viz + worker-boundary platform surface.
 *
 * Feature code calls workers as `await proxy.method(...)` via these clients:
 *   - getChartProxy()     → chart.worker     (ECharts OffscreenCanvas render/export)
 *   - getExportProxy()    → export.worker    (pdf/xlsx/docx/pptx, web build)
 *
 * Plus main-thread viz helpers (uPlot config/hook, ECharts core registry, option
 * builders, seeded RNG) and the shared save-bytes util.
 */

// Worker API types (for callers that want typed results without importing the
// worker module directly).

// Worker clients (Comlink proxies).

export type { EChartsOption } from "./echarts-core";
// ECharts (tree-shaken) + option builders.
export { echarts } from "./echarts-core";

export { OffscreenChart } from "./OffscreenChart";

// Save util.
export { saveBytes } from "./save-bytes";
// Deterministic primitives.

// uPlot config + mount hook.
