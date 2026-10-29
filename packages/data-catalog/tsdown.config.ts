import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/model/index.ts", "src/plugin/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  platform: "neutral",
  external: ["react", "react-dom", "@dn/core", "@dn/ui", "@dn/plugin-sdk"],
});
