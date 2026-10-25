import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: ["react", "react-dom", "@dn/core", "@dn/ui", "zod"],
});
