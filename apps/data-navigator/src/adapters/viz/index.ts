/** Registers every host adapter for `@dn/visualization/ui` (chart worker, document saver). */
import "./chart-worker-adapter";
import "./save-bytes-adapter";

export type { EChartsOption } from "@dn/visualization";
export { echarts } from "@dn/visualization";
export { OffscreenChart, saveBytes } from "@dn/visualization/ui";
