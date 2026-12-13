import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/model/index.ts",
    "src/plugin/index.ts",
    "src/csv/index.ts",
    "src/session/index.ts",
    "src/parsers/index.ts",
    "src/pipeline/index.ts",
    "src/screens/index.ts",
  ],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: [
    "react",
    "react-dom",
    "zustand",
    "papaparse",
    "exceljs",
    "simple-statistics",
    "@dn/core",
    "@dn/ui",
    "@dn/plugin-sdk",
  ],
});
