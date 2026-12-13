import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/model/index.ts", "src/plugin/index.ts", "src/ui/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: [
    "react",
    "react-dom",
    "react/jsx-runtime",
    "@dn/core",
    "@dn/ui",
    "@dn/plugin-sdk",
    "@tanstack/react-virtual",
    "fuse.js",
    "lucide-react",
    "motion",
    "motion/react",
    "@dn/ui/dialog",
    "@dn/ui/button",
    "@dn/ui/empty",
    "zod",
  ],
});
