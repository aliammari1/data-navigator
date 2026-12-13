import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "ui/index": "src/ui/index.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: [
    "@dn/analytics",
    "@dn/ui",
    "comlink",
    "echarts",
    "echarts/charts",
    "echarts/components",
    "echarts/core",
    "echarts/renderers",
    "echarts-for-react/lib/core",
    "lucide-react",
    "sonner",
    "papaparse",
    "react",
    "react-dom",
    "react/jsx-runtime",
    "simple-statistics",
    "uplot",
    "uplot/dist/uPlot.min.css",
    "zustand",
    "zustand/middleware",
  ],
});
