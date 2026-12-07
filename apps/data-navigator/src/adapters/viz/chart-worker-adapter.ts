/**
 * Host Web Worker adapter for `@dn/visualization/ui`.
 *
 * Supplies the app-local `chart.worker.ts` entrypoint via the narrow
 * `ChartWorkerFactory` port so `@dn/visualization` never constructs relative
 * worker URLs into app source. Preserves the single lazy worker singleton and
 * monotonic `nextChartId()` counter owned by `@dn/visualization/ui`.
 */

import {
  getChartProxy,
  nextChartId,
  registerChartWorkerFactory,
  resetChartClientForTests,
  supportsOffscreenChart,
} from "@dn/visualization/ui";

/** Constructs the host ECharts OffscreenCanvas Web Worker. */
export function createHostChartWorker(): Worker {
  return new Worker(new URL("../../workers/chart.worker.ts", import.meta.url), {
    type: "module",
    name: "echarts",
  });
}

registerChartWorkerFactory({ createWorker: createHostChartWorker });

export { getChartProxy, nextChartId, resetChartClientForTests, supportsOffscreenChart };
