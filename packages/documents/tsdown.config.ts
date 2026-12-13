import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/plugin/index.ts", "src/ui.ts", "src/data-exporter.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: [
    "react",
    "react-dom",
    "react/jsx-runtime",
    /^@dn\//,
    "docx",
    "exceljs",
    "lucide-react",
    "papaparse",
    "pptxgenjs",
    "sonner",
  ],
});
