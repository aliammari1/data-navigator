import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/domain/*.{ts,tsx}", "src/ui/**/*.{ts,tsx}"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  // Every UI module is an entry, so its top-level "use client" directive is preserved.
  // The MODULE_LEVEL_DIRECTIVE warning fires regardless; silence the noise.
  checks: { moduleLevelDirective: false },
  external: [
    /^@dn\//,
    /^@dnd-kit\//,
    /^@tanstack\//,
    /^@xyflow\//,
    /^react/,
    /^zustand/,
    /^motion/,
    "date-fns",
    "docx",
    "echarts-for-react",
    "exceljs",
    "jspdf",
    "jspdf-autotable",
    "lucide-react",
    "papaparse",
    "pptxgenjs",
    "simple-statistics",
    "sonner",
    "zod",
  ],
});
