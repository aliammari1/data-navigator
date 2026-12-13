/**
 * Tree-shaken ECharts core — the single source of truth for the `echarts`
 * instance across the workspace. Importing from here (instead of the full `"echarts"`
 * build) cuts ~1 MB to ~150-400 KB and guarantees ONE registry so charts never
 * render blank from a split registry.
 *
 * Register ONLY what features actually use. An unregistered series renders blank
 * with a console warning — add modules here as new chart types appear.
 *
 * Offline: pure JS, no runtime assets. Do NOT enable any URL-loaded map GeoJSON
 * or web-font symbol — bundle GeoJSON locally and `echarts.registerMap(...)`.
 */

import {
  BarChart,
  CustomChart,
  FunnelChart,
  HeatmapChart,
  LineChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreemapChart,
} from "echarts/charts";
import {
  CalendarComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer, SVGRenderer } from "echarts/renderers";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  HeatmapChart,
  FunnelChart,
  RadarChart,
  TreemapChart,
  SankeyChart,
  SunburstChart,
  CustomChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  RadarComponent,
  TitleComponent,
  VisualMapComponent,
  DataZoomComponent,
  CalendarComponent,
  MarkLineComponent,
  CanvasRenderer,
  SVGRenderer,
]);

// Type-only import of the full package is erased at build time — safe.
export type { EChartsOption } from "echarts";
export type { ECharts } from "echarts/core";
export { echarts };
