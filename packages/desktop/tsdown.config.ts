import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/model/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
});
